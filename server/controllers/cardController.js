import mongoose from "mongoose";
import Card from "../models/Card.js";
import Column from "../models/Column.js";
import Comment from "../models/Comment.js";
import Attachment from "../models/Attachment.js";
import Activity from "../models/Activity.js";
import cloudinary from "../config/cloudinary.js";
import env from "../config/env.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_CARDS = env.MAX_CARDS_PER_COLUMN || 500;

export const createCard = asyncHandler(async (req, res) => {
  const { title, columnId, description, priority } = req.body;
  const board = req.board;
  if (!board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");

  const column = await Column.findById(columnId);
  if (!column) throw new ApiError(404, "Column not found");
  if (column.board.toString() !== board._id.toString()) throw new ApiError(403, "Column does not belong to this board");

  const cardCount = await Card.countDocuments({ column: columnId, archivedAt: null });
  if (cardCount >= MAX_CARDS) throw new ApiError(400, `Maximum of ${MAX_CARDS} cards allowed per column`);

  const lastCard = await Card.findOne({ column: columnId, archivedAt: null }).sort({ fractionalIndex: -1 }).select("fractionalIndex");
  const card = await Card.create({
    title, column: columnId, board: board._id,
    fractionalIndex: lastCard ? lastCard.fractionalIndex + 1000 : 1000,
    description: description || "", priority: priority || "medium",
  });

  column.cards.push(card._id);
  await column.save();

  await Activity.create({ board: board._id, card: card._id, user: req.user._id, type: "create", action: `created card "${title}"` });
  if (req.io) req.io.to(`board:${board._id}`).emit("card:created", { card: card.toObject(), columnId, boardId: board._id.toString(), createdBy: req.user._id.toString() });

  return res.status(201).json(new ApiResponse(201, { card }, "Card created"));
});

export const getCard = asyncHandler(async (req, res) => {
  const card = await Card.findById(req.params.cardId).populate("assignees", "name initials color online");
  if (!card) throw new ApiError(404, "Card not found");
  return res.json(new ApiResponse(200, { card }, "Card fetched"));
});

export const updateCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const allowed = ["title", "description", "labels", "assignees", "dueDate", "checklist", "cover", "priority"];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

  if (updates.assignees?.length) {
    // FIX HIGH: Validate assignees are board members, not just that they exist as users.
    // Assigning a non-member leaks their identity and gives them card visibility via populate.
    const boardMemberIds = new Set([
      req.board.owner.toString(),
      ...req.board.members.map((m) => m.toString()),
    ]);
    const nonMembers = updates.assignees.filter((id) => !boardMemberIds.has(id.toString()));
    if (nonMembers.length) {
      throw new ApiError(422, "One or more assignees are not members of this board");
    }
  }

  const card = await Card.findByIdAndUpdate(req.params.cardId, { ...updates, $inc: { version: 1 } }, { new: true, runValidators: true })
    .populate("assignees", "name initials color online");
  if (!card) throw new ApiError(404, "Card not found");

  await Activity.create({ board: card.board, card: card._id, user: req.user._id, type: "update", action: "updated the card" });

  if (req.io) {
    const safeUpdates = {
      title:       card.title,
      description: card.description,
      labels:      card.labels,
      assignees:   card.assignees,
      dueDate:     card.dueDate,
      checklist:   card.checklist,
      cover:       card.cover,
      priority:    card.priority,
      version:     card.version,
    };
    req.io.to(`board:${card.board}`).emit("card:updated", {
      cardId:    card._id.toString(),
      updates:   safeUpdates,
      updatedBy: req.user._id.toString(),
    });
  }

  return res.json(new ApiResponse(200, { card }, "Card updated"));
});

export const moveCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const { cardId, sourceColumnId, destColumnId, destIndex, expectedVersion } = req.body;
  const card = await Card.moveCard({ cardId, sourceColumnId, destColumnId, destIndex: Number(destIndex), expectedVersion: Number(expectedVersion) });

  await Activity.create({ board: req.board._id, card: card._id, user: req.user._id, type: "move", action: "moved the card" });
  if (req.io) {
    req.io.to(`board:${req.board._id}`).emit("card:moved", {
      cardId, sourceColumnId, destColumnId, destIndex,
      newVersion: card.version, newFractionalIndex: card.fractionalIndex,
      movedBy: req.user._id.toString(),
    });
  }
  return res.json(new ApiResponse(200, { card }, "Card moved"));
});

export const deleteCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const session = await mongoose.startSession();
  session.startTransaction();
  let cloudinaryIds = [];
  try {
    const card = req.cardDoc ?? await Card.findById(req.params.cardId).session(session);
    if (!card) throw new ApiError(404, "Card not found");

    // FIX MED: Collect Cloudinary IDs now but delete AFTER commit so a
    // transaction rollback does not permanently orphan storage files.
    const attachments = await Attachment.find({ card: card._id }).select("cloudinaryId").lean();
    cloudinaryIds = attachments.map((a) => a.cloudinaryId).filter(Boolean);

    await Comment.deleteMany({ card: card._id }, { session });
    await Attachment.deleteMany({ card: card._id }, { session });
    await Activity.deleteMany({ card: card._id }, { session });
    await Column.findByIdAndUpdate(card.column, { $pull: { cards: card._id } }, { session });
    await card.deleteOne({ session });
    await session.commitTransaction();

    // Only delete from Cloudinary after the DB transaction succeeded
    if (cloudinaryIds.length) {
      cloudinary.api.delete_resources(cloudinaryIds).catch((e) => logger.error({ e }, "Cloudinary delete failed"));
    }

    if (req.io) req.io.to(`board:${card.board}`).emit("card:deleted", { cardId: card._id.toString(), columnId: card.column.toString() });
    return res.json(new ApiResponse(200, null, "Card deleted"));
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
});

export const archiveCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const card = req.cardDoc ?? await Card.findById(req.params.cardId);
  if (!card) throw new ApiError(404, "Card not found");
  card.archivedAt = new Date();
  await card.save();
  await Column.findByIdAndUpdate(card.column, { $pull: { cards: card._id } });
  await Activity.create({ board: card.board, card: card._id, user: req.user._id, type: "update", action: `archived card "${card.title}"` });
  if (req.io) req.io.to(`board:${card.board}`).emit("card:archived", { cardId: card._id.toString(), columnId: card.column.toString() });
  return res.json(new ApiResponse(200, { card }, "Card archived"));
});

// FIX C-01: Added canEdit() permission check — was completely missing
export const restoreCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const card = await Card.findById(req.params.cardId);
  if (!card) throw new ApiError(404, "Card not found");
  if (!card.archivedAt) throw new ApiError(400, "Card is not archived");
  card.archivedAt = null;
  await card.save();
  await Column.findByIdAndUpdate(card.column, { $push: { cards: card._id } });
  await Activity.create({ board: card.board, card: card._id, user: req.user._id, type: "update", action: `restored card "${card.title}"` });
  if (req.io) req.io.to(`board:${card.board}`).emit("card:restored", { cardId: card._id.toString(), columnId: card.column.toString(), card: card.toObject() });
  return res.json(new ApiResponse(200, { card }, "Card restored"));
});

// FIX H-01: Now checks MAX_CARDS before duplicating
export const duplicateCard = asyncHandler(async (req, res) => {
  if (!req.board.canEdit(req.user._id)) throw new ApiError(403, "You have view-only access to this board");
  const source = req.cardDoc ?? await Card.findById(req.params.cardId);
  if (!source) throw new ApiError(404, "Card not found");

  // FIX H-01: Enforce column card limit on duplicate
  const cardCount = await Card.countDocuments({ column: source.column, archivedAt: null });
  if (cardCount >= MAX_CARDS) throw new ApiError(400, `Maximum of ${MAX_CARDS} cards allowed per column`);

  const lastCard = await Card.findOne({ column: source.column, archivedAt: null }).sort({ fractionalIndex: -1 }).select("fractionalIndex");
  const newCard = await Card.create({
    title: `${source.title} (copy)`,
    description: source.description,
    column: source.column, board: source.board,
    labels: source.labels, assignees: source.assignees,
    dueDate: source.dueDate,
    checklist: source.checklist.map((i) => ({ text: i.text, completed: false })),
    cover: source.cover, priority: source.priority,
    fractionalIndex: lastCard ? lastCard.fractionalIndex + 1000 : 1000,
  });

  await Column.findByIdAndUpdate(source.column, { $push: { cards: newCard._id } });
  await Activity.create({ board: source.board, card: newCard._id, user: req.user._id, type: "create", action: `duplicated card "${source.title}"` });
  if (req.io) req.io.to(`board:${source.board}`).emit("card:created", { card: newCard.toObject(), columnId: source.column.toString(), boardId: source.board.toString(), createdBy: req.user._id.toString() });

  return res.status(201).json(new ApiResponse(201, { card: newCard }, "Card duplicated"));
});

// Get archived cards for a board
export const getArchivedCards = asyncHandler(async (req, res) => {
  const { boardId } = req.params;
  const cards = await Card.find({ board: boardId, archivedAt: { $ne: null } })
    .populate("assignees", "name initials color")
    .sort({ archivedAt: -1 })
    .lean();
  return res.json(new ApiResponse(200, { cards }, "Archived cards fetched"));
});
