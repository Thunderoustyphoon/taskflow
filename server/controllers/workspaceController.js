import mongoose from "mongoose";
import Workspace from "../models/Workspace.js";
import Board from "../models/Board.js";
import Column from "../models/Column.js";
import Card from "../models/Card.js";
import Comment from "../models/Comment.js";
import Attachment from "../models/Attachment.js";
import Activity from "../models/Activity.js";
import User from "../models/User.js";
import cloudinary from "../config/cloudinary.js";
import env from "../config/env.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const getWorkspaces = asyncHandler(async (req, res) => {
  // Boards are populated inline here — limit to the 20 most recently updated
  // per workspace so the sidebar payload stays bounded. The full board list
  // for a workspace is loaded on demand via the workspace detail route.
  const workspaces = await Workspace.find({ $or: [{ owner: req.user._id }, { members: req.user._id }] })
    .populate("members", "name initials color online")
    .populate({
      path: "boards",
      match: { archivedAt: null },
      select: "title background starred updatedAt",
      options: { sort: { updatedAt: -1 }, limit: 20 },
    })
    .sort({ updatedAt: -1 }).lean();
  return res.json(new ApiResponse(200, { workspaces }, "Workspaces fetched"));
});

export const createWorkspace = asyncHandler(async (req, res) => {
  const { name, icon } = req.body;

  // FIX MED: Enforce per-user workspace limit to prevent resource exhaustion.
  const MAX_WORKSPACES = env.MAX_WORKSPACES_PER_USER || 20;
  const existing = await Workspace.countDocuments({
    $or: [{ owner: req.user._id }, { members: req.user._id }],
  });
  if (existing >= MAX_WORKSPACES) {
    throw new ApiError(400, `Maximum of ${MAX_WORKSPACES} workspaces allowed per user`);
  }

  const workspace = await Workspace.create({ name, icon: icon || "", owner: req.user._id, members: [req.user._id] });
  logger.info({ workspaceId: workspace._id }, "Workspace created");
  return res.status(201).json(new ApiResponse(201, { workspace }, "Workspace created"));
});

export const getWorkspace = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.params.workspaceId)
    .populate("members", "name initials color online").populate("boards", "title background starred archivedAt");
  if (!workspace) throw new ApiError(404, "Workspace not found");
  const isMember = workspace.owner.toString() === req.user._id.toString() ||
    workspace.members.some((m) => m._id.toString() === req.user._id.toString());
  if (!isMember) throw new ApiError(403, "Access denied");
  return res.json(new ApiResponse(200, { workspace }, "Workspace fetched"));
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await Workspace.findById(req.params.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found");
  if (workspace.owner.toString() !== req.user._id.toString()) throw new ApiError(403, "Only workspace owner can edit");
  const { name, icon } = req.body;
  if (name !== undefined) workspace.name = name;
  if (icon !== undefined) workspace.icon = icon;
  await workspace.save();
  return res.json(new ApiResponse(200, { workspace }, "Workspace updated"));
});

export const deleteWorkspace = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  let cloudinaryIds = [];
  try {
    const workspace = await Workspace.findById(req.params.workspaceId).session(session);
    if (!workspace) throw new ApiError(404, "Workspace not found");
    if (workspace.owner.toString() !== req.user._id.toString()) throw new ApiError(403, "Only workspace owner can delete");

    const boards = await Board.find({ workspace: workspace._id }).session(session);
    const boardIds = boards.map((b) => b._id);
    const cardIds = await Card.find({ board: { $in: boardIds } }).distinct("_id");

    // FIX: Collect Cloudinary IDs before commit; delete only AFTER transaction succeeds
    const attachments = await Attachment.find({ board: { $in: boardIds } }).select("cloudinaryId").lean();
    cloudinaryIds = attachments.map((a) => a.cloudinaryId).filter(Boolean);

    await Comment.deleteMany({ card: { $in: cardIds } }, { session });
    await Attachment.deleteMany({ board: { $in: boardIds } }, { session });
    await Activity.deleteMany({ board: { $in: boardIds } }, { session });
    await Card.deleteMany({ board: { $in: boardIds } }, { session });
    await Column.deleteMany({ board: { $in: boardIds } }, { session });
    await Board.deleteMany({ _id: { $in: boardIds } }, { session });
    await workspace.deleteOne({ session });
    await session.commitTransaction();

    // Safe to delete from Cloudinary now — DB is committed
    if (cloudinaryIds.length) {
      cloudinary.api.delete_resources(cloudinaryIds).catch((e) => logger.error({ e }, "Cloudinary delete failed"));
    }

    return res.json(new ApiResponse(200, null, "Workspace deleted"));
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
});

export const addWorkspaceMember = asyncHandler(async (req, res) => {
  const { userId } = req.body;
  const workspace = await Workspace.findById(req.params.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found");
  if (workspace.owner.toString() !== req.user._id.toString()) throw new ApiError(403, "Only owner can add members");
  const targetUser = await User.findById(userId).select("_id");
  if (!targetUser) throw new ApiError(404, "User not found");
  const updated = await Workspace.findByIdAndUpdate(req.params.workspaceId, { $addToSet: { members: userId } }, { new: true })
    .populate("members", "name initials color online");
  return res.json(new ApiResponse(200, { workspace: updated }, "Member added"));
});

export const removeWorkspaceMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const workspace = await Workspace.findById(req.params.workspaceId);
  if (!workspace) throw new ApiError(404, "Workspace not found");
  if (workspace.owner.toString() !== req.user._id.toString()) throw new ApiError(403, "Only owner can remove members");
  if (workspace.owner.toString() === userId) throw new ApiError(400, "Cannot remove workspace owner");
  const updated = await Workspace.findByIdAndUpdate(req.params.workspaceId, { $pull: { members: userId } }, { new: true })
    .populate("members", "name initials color online");
  return res.json(new ApiResponse(200, { workspace: updated }, "Member removed"));
});
