import mongoose from "mongoose";
import Column from "../models/Column.js";
import Board from "../models/Board.js";
import Card from "../models/Card.js";
import Comment from "../models/Comment.js";
import Attachment from "../models/Attachment.js";
import Activity from "../models/Activity.js";
import cloudinary from "../config/cloudinary.js";
import env from "../config/env.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_COLUMNS = env.MAX_COLUMNS_PER_BOARD || 20;

// FIX H-03: createColumn now assigns position atomically within a transaction
export const createColumn = asyncHandler(async (req, res) => {
  const { title, color } = req.body;
  const board = req.board;
  if (!board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");

  if (board.columns.length >= MAX_COLUMNS) {
    throw new ApiError(400, `Maximum of ${MAX_COLUMNS} columns allowed per board`);
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // Create column with a placeholder position; update atomically with board push
    const column = await Column.create([{ title, board: board._id, color: color || "#6b7280", position: 0 }], { session });
    const col = column[0];

    // Push to board.columns and read the new length in one atomic op
    const updatedBoard = await Board.findByIdAndUpdate(
      board._id,
      { $push: { columns: col._id } },
      { new: true, session }
    );
    // Position = index of the newly appended column
    col.position = updatedBoard.columns.length - 1;
    await col.save({ session });

    await session.commitTransaction();

    if (req.io) req.io.to(`board:${board._id}`).emit("column:created", { column: col.toObject(), boardId: board._id.toString() });
    return res.status(201).json(new ApiResponse(201, { column: col }, "Column created"));
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
});

export const updateColumn = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const updates = {};
  ["title", "color", "position"].forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  const column = await Column.findByIdAndUpdate(req.params.columnId, updates, { new: true, runValidators: true });
  if (!column) throw new ApiError(404, "Column not found");
  if (req.io) req.io.to(`board:${req.board._id}`).emit("column:updated", { column: column.toObject(), boardId: req.board._id.toString() });
  return res.json(new ApiResponse(200, { column }, "Column updated"));
});

export const deleteColumn = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const column = req.columnDoc ?? await Column.findById(req.params.columnId).session(session);
    if (!column) throw new ApiError(404, "Column not found");

    // FIX NB-04: column.cards only holds active card IDs — archived cards
    // were $pull'd out when archived and would be orphaned by the old query.
    // Query by column ref to catch every card regardless of archive state.
    const allColumnCards = await Card.find({ column: column._id }).select("_id").lean();
    const cardIds = allColumnCards.map((c) => c._id);

    // FIX MED: Collect Cloudinary IDs before commit, delete only after
    const attachments = await Attachment.find({ card: { $in: cardIds } }).select("cloudinaryId").lean();
    const cIds = attachments.map((a) => a.cloudinaryId).filter(Boolean);

    await Comment.deleteMany({ card: { $in: cardIds } }, { session });
    await Attachment.deleteMany({ card: { $in: cardIds } }, { session });
    await Activity.deleteMany({ card: { $in: cardIds } }, { session });
    await Card.deleteMany({ column: column._id }, { session });
    await Board.findByIdAndUpdate(column.board, { $pull: { columns: column._id } }, { session });
    await column.deleteOne({ session });
    await session.commitTransaction();

    if (cIds.length) cloudinary.api.delete_resources(cIds).catch((e) => logger.error({ e }, "Cloudinary delete failed"));
    if (req.io) req.io.to(`board:${column.board}`).emit("column:deleted", { columnId: column._id.toString(), boardId: column.board.toString() });
    return res.json(new ApiResponse(200, null, "Column deleted"));
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
});

export const reorderColumns = asyncHandler(async (req, res) => {
  const { columnOrder } = req.body;
  const board = req.board;
  if (!board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  if (!Array.isArray(columnOrder) || columnOrder.length === 0) throw new ApiError(400, "columnOrder must be a non-empty array");

  // Validate all submitted columns actually belong to this board and count matches
  const boardColumnSet = new Set(board.columns.map((id) => id.toString()));
  if (columnOrder.length !== boardColumnSet.size) throw new ApiError(400, "columnOrder must include all board columns");
  const invalid = columnOrder.filter((c) => !boardColumnSet.has(c.id?.toString()));
  if (invalid.length) throw new ApiError(400, "columnOrder contains columns not in this board");

  // FIX HIGH: Wrap bulkWrite + board.save in a session so they're atomic.
  // Without this, a crash between the two writes leaves positions desynchronised.
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    await Column.bulkWrite(
      columnOrder.map(({ id, position }) => ({
        updateOne: { filter: { _id: id }, update: { position } },
      })),
      { session }
    );
    board.columns = columnOrder.map((c) => c.id);
    await board.save({ session });
    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }

  if (req.io) req.io.to(`board:${board._id}`).emit("columns:reordered", { columnOrder, boardId: board._id.toString() });
  return res.json(new ApiResponse(200, null, "Columns reordered"));
});
