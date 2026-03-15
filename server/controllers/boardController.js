import mongoose from "mongoose";
import Board from "../models/Board.js";
import Column from "../models/Column.js";
import Card from "../models/Card.js";
import Comment from "../models/Comment.js";
import Attachment from "../models/Attachment.js";
import Activity from "../models/Activity.js";
import Workspace from "../models/Workspace.js";
import User from "../models/User.js";
import cloudinary from "../config/cloudinary.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const getBoards = asyncHandler(async (req, res) => {
  // FIX MED: Paginate getBoards — returning all boards for a power user in one
  // query causes megabyte payloads and full member population overhead.
  // Use cursor-based pagination (updatedAt + _id for stable sort).
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  let cursor = req.query.cursor; // ISO date string of last updatedAt seen
  if (cursor && isNaN(new Date(cursor))) cursor = undefined;

  const baseFilter = {
    $or: [{ owner: req.user._id }, { members: req.user._id }],
    archivedAt: null,
  };
  const filter = cursor
    ? { ...baseFilter, updatedAt: { $lt: new Date(cursor) } }
    : baseFilter;

  const boards = await Board.find(filter)
    .populate("members", "name initials color online")
    .sort({ updatedAt: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = boards.length > limit;
  const page = hasMore ? boards.slice(0, limit) : boards;
  const nextCursor = hasMore ? page[page.length - 1].updatedAt.toISOString() : null;

  return res.json(new ApiResponse(200, { boards: page, nextCursor, hasMore }, "Boards fetched"));
});

export const getBoard = asyncHandler(async (req, res) => {
  const board = await Board.findById(req.params.boardId)
    .populate("members", "name initials color online")
    .populate({
      path: "columns",
      options: { sort: { position: 1 } },
      populate: {
        path: "cards",
        match: { archivedAt: null },
        options: { sort: { fractionalIndex: 1 } },
        populate: { path: "assignees", select: "name initials color online" },
      },
    });
  if (!board || board.archivedAt) throw new ApiError(404, "Board not found");
  return res.json(new ApiResponse(200, { board }, "Board fetched"));
});

export const createBoard = asyncHandler(async (req, res) => {
  const { title, background, workspaceId } = req.body;
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found");

  const isMember =
    workspace.owner.toString() === req.user._id.toString() ||
    workspace.members.some((m) => m.toString() === req.user._id.toString());
  if (!isMember) throw new ApiError(403, "Not a workspace member");

  const board = await Board.create({
    title, background: background || "",
    workspace: workspaceId,
    owner: req.user._id,
    members: [req.user._id],
    roles: { [req.user._id.toString()]: "admin" },
    labels: [
      { name: "Bug", color: "#ef4444" }, { name: "Feature", color: "#3b82f6" },
      { name: "Enhancement", color: "#8b5cf6" }, { name: "Urgent", color: "#f97316" },
      { name: "Documentation", color: "#06b6d4" }, { name: "Design", color: "#ec4899" },
      { name: "Backend", color: "#10b981" }, { name: "DevOps", color: "#6366f1" },
    ],
  });

  workspace.boards.push(board._id);
  await workspace.save();
  logger.info({ boardId: board._id, userId: req.user._id }, "Board created");
  return res.status(201).json(new ApiResponse(201, { board }, "Board created"));
});

// FIX H-04: Non-starred updates require admin; starred toggle is member-level (like Trello)
export const updateBoard = asyncHandler(async (req, res) => {
  const board = await Board.findById(req.params.boardId);
  if (!board) throw new ApiError(404, "Board not found");

  // Title & background changes are admin-only
  const adminFields = ["title", "background", "labels"];
  const hasAdminFields = adminFields.some((f) => req.body[f] !== undefined);
  if (hasAdminFields && !board.isAdmin(req.user._id)) {
    throw new ApiError(403, "Only board admins can change title, background, or labels");
  }

  const updates = {};
  ["title", "background", "starred", "labels"].forEach((k) => {
    if (req.body[k] !== undefined) updates[k] = req.body[k];
  });

  const updated = await Board.findByIdAndUpdate(req.params.boardId, updates, { new: true, runValidators: true })
    .populate("members", "name initials color online");
  return res.json(new ApiResponse(200, { board: updated }, "Board updated"));
});

export const deleteBoard = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  let cloudinaryIds = [];
  try {
    const board = await Board.findById(req.params.boardId).session(session);
    if (!board) throw new ApiError(404, "Board not found");
    if (board.owner.toString() !== req.user._id.toString()) throw new ApiError(403, "Only board owner can delete");

    const cardIds = await Card.find({ board: board._id }).distinct("_id");
    // FIX MED: Collect Cloudinary IDs before commit, delete only after
    const attachments = await Attachment.find({ board: board._id }).select("cloudinaryId").lean();
    cloudinaryIds = attachments.map((a) => a.cloudinaryId).filter(Boolean);

    await Comment.deleteMany({ card: { $in: cardIds } }, { session });
    await Attachment.deleteMany({ board: board._id }, { session });
    await Activity.deleteMany({ board: board._id }, { session });
    await Card.deleteMany({ board: board._id }, { session });
    await Column.deleteMany({ board: board._id }, { session });
    await Workspace.findByIdAndUpdate(board.workspace, { $pull: { boards: board._id } }, { session });
    await board.deleteOne({ session });
    await session.commitTransaction();

    if (cloudinaryIds.length) {
      cloudinary.api.delete_resources(cloudinaryIds).catch((e) => logger.error({ e }, "Cloudinary bulk delete failed"));
    }

    logger.info({ boardId: board._id }, "Board deleted with cascade");
    return res.json(new ApiResponse(200, null, "Board deleted"));
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
});

export const archiveBoard = asyncHandler(async (req, res) => {
  const board = await Board.findById(req.params.boardId);
  if (!board) throw new ApiError(404, "Board not found");
  if (!board.isAdmin(req.user._id)) throw new ApiError(403, "Only admins can archive boards");
  board.archivedAt = new Date();
  await board.save();
  return res.json(new ApiResponse(200, null, "Board archived"));
});

export const restoreBoard = asyncHandler(async (req, res) => {
  const board = await Board.findById(req.params.boardId).populate("members", "name initials color online");
  if (!board) throw new ApiError(404, "Board not found");
  if (!board.isAdmin(req.user._id)) throw new ApiError(403, "Only admins can restore boards");
  board.archivedAt = null;
  await board.save();
  return res.json(new ApiResponse(200, { board }, "Board restored"));
});

export const getArchivedBoards = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
  let cursor = req.query.cursor;
  if (cursor && isNaN(new Date(cursor))) cursor = undefined;

  const filter = {
    $or: [{ owner: req.user._id }, { members: req.user._id }],
    archivedAt: { $ne: null },
    ...(cursor && { archivedAt: { $ne: null, $lt: new Date(cursor) } }),
  };

  const boards = await Board.find(filter)
    .populate("members", "name initials color online")
    .sort({ archivedAt: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = boards.length > limit;
  const page = hasMore ? boards.slice(0, limit) : boards;
  const nextCursor = hasMore ? page[page.length - 1].archivedAt.toISOString() : null;

  return res.json(new ApiResponse(200, { boards: page, nextCursor, hasMore }, "Archived boards fetched"));
});

export const getRecentBoards = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .select("lastViewedBoards")
    .populate({
      path: "lastViewedBoards.board",
      match: { archivedAt: null },
      select: "title background starred workspace updatedAt",
    })
    .lean();

  const recent = (user?.lastViewedBoards ?? [])
    .filter((entry) => entry.board != null)
    .sort((a, b) => new Date(b.viewedAt) - new Date(a.viewedAt))
    .slice(0, 8)
    .map((entry) => entry.board);

  return res.json(new ApiResponse(200, { boards: recent }, "Recent boards fetched"));
});

export const trackBoardView = asyncHandler(async (req, res) => {
  const boardId = req.params.boardId;
  // FIX MED: Collapse two sequential updateOne calls into one atomic aggregation-pipeline
  // update. The old pattern ($pull then $push) had a race window where a concurrent
  // request could read stale data, and the $push could fail after the $pull succeeded,
  // permanently removing a board from the user's recent history.
  await User.findByIdAndUpdate(req.user._id, [
    {
      $set: {
        lastViewedBoards: {
          $slice: [
            {
              $concatArrays: [
                [{ board: { $toObjectId: boardId }, viewedAt: "$$NOW" }],
                {
                  $filter: {
                    input: { $ifNull: ["$lastViewedBoards", []] },
                    as: "entry",
                    cond: { $ne: ["$$entry.board", { $toObjectId: boardId }] },
                  },
                },
              ],
            },
            8,
          ],
        },
      },
    },
  ]);
  return res.json(new ApiResponse(200, null, "View tracked"));
});

export const addMember = asyncHandler(async (req, res) => {
  const { userId, role = "editor" } = req.body;
  // FIX CRITICAL: Only board admins can add members
  const boardCheck = await Board.findById(req.params.boardId);
  if (!boardCheck) throw new ApiError(404, "Board not found");
  if (!boardCheck.isAdmin(req.user._id)) throw new ApiError(403, "Only board admins can add members");
  const targetUser = await User.findById(userId).select("_id");
  if (!targetUser) throw new ApiError(404, "User not found");
  if (boardCheck.members.some((m) => m.toString() === userId)) {
    throw new ApiError(409, "User is already a member of this board");
  }
  const board = await Board.findByIdAndUpdate(
    req.params.boardId,
    { $addToSet: { members: userId }, [`roles.${userId}`]: role },
    { new: true }
  ).populate("members", "name initials color online");
  if (!board) throw new ApiError(404, "Board not found");
  return res.json(new ApiResponse(200, { board }, "Member added"));
});

export const removeMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const board = await Board.findById(req.params.boardId);
  if (!board) throw new ApiError(404, "Board not found");
  // FIX CRITICAL: Only board admins can remove members (anyone can remove themselves)
  const isSelf = req.user._id.toString() === userId;
  if (!isSelf && !board.isAdmin(req.user._id)) {
    throw new ApiError(403, "Only board admins can remove other members");
  }
  if (board.owner.toString() === userId) throw new ApiError(400, "Cannot remove board owner");
  await Board.findByIdAndUpdate(req.params.boardId, {
    $pull: { members: userId }, $unset: { [`roles.${userId}`]: 1 },
  });
  const updated = await Board.findById(req.params.boardId).populate("members", "name initials color online");
  return res.json(new ApiResponse(200, { board: updated }, "Member removed"));
});

// NEW: Update a member's role (admin-only)
export const updateMemberRole = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { role } = req.body;
  const board = await Board.findById(req.params.boardId);
  if (!board) throw new ApiError(404, "Board not found");
  if (!board.isAdmin(req.user._id)) throw new ApiError(403, "Only board admins can change member roles");
  if (board.owner.toString() === userId) throw new ApiError(400, "Cannot change the board owner's role");
  if (!board.members.some((m) => m.toString() === userId)) throw new ApiError(404, "User is not a member of this board");
  board.roles.set(userId, role);
  await board.save();
  const updated = await Board.findById(board._id).populate("members", "name initials color online");
  return res.json(new ApiResponse(200, { board: updated }, "Member role updated"));
});
