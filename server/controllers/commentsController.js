import Comment from "../models/Comment.js";
import Card from "../models/Card.js";
import Activity from "../models/Activity.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const addComment = asyncHandler(async (req, res) => {
  const { cardId } = req.params;
  const { content } = req.body;
  const card = req.cardDoc ?? await Card.findById(cardId);
  if (!card) throw new ApiError(404, "Card not found");

  const comment = await Comment.create({ card: cardId, user: req.user._id, content: content.trim(), board: card.board });

  // Increment counter only after the comment document exists — use $gt:0 guard
  // on the reverse ($inc: -1) side to prevent the counter going below zero.
  // The comment document itself is the source of truth; the counter is a denorm cache.
  await Card.findByIdAndUpdate(cardId, { $inc: { comments: 1 } });
  await Activity.create({ board: card.board, card: cardId, user: req.user._id, type: "comment", action: "commented on the card" });
  await comment.populate("user", "name avatar color initials");
  if (req.io) req.io.to(`board:${card.board}`).emit("card:commented", { cardId, comment: comment.toObject(), timestamp: new Date() });
  return res.status(201).json(new ApiResponse(201, comment, "Comment added"));
});

export const getComments = asyncHandler(async (req, res) => {
  const { cardId } = req.params;
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  // cursor = createdAt ISO of the OLDEST comment the client already has.
  // We fetch comments strictly before it (older) so the UI can prepend them.
  let cursor = req.query.cursor;
  if (cursor && isNaN(new Date(cursor))) cursor = undefined; // reject invalid ISO strings

  const filter = { card: cardId };
  if (cursor) filter.createdAt = { $lt: new Date(cursor) };

  // Sort DESC to get the most-recent-before-cursor batch, then reverse for display order.
  const raw = await Comment.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit + 1)
    .populate("user", "name avatar color initials");

  const hasMore = raw.length > limit;
  const batch = hasMore ? raw.slice(0, limit) : raw;
  // Reverse to chronological order (oldest first) before sending
  const comments = batch.reverse();
  const nextCursor = hasMore ? comments[0].createdAt.toISOString() : null;

  return res.json(new ApiResponse(200, { comments, nextCursor, hasMore }, "Comments fetched"));
});

export const updateComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;
  const { content } = req.body;
  const comment = await Comment.findById(commentId);
  if (!comment) throw new ApiError(404, "Comment not found");

  // FIX NB-02: Comment owner OR board admin can edit (was owner-only — incomplete C-03 fix)
  const isOwner = comment.user.toString() === req.user._id.toString();
  const isAdmin = req.board?.isAdmin(req.user._id);
  if (!isOwner && !isAdmin) throw new ApiError(403, "Only the comment owner or a board admin can edit this comment");

  comment.content = content.trim();
  comment.editedAt = new Date();
  await comment.save();
  await comment.populate("user", "name avatar color initials");
  if (req.io) req.io.to(`board:${comment.board}`).emit("card:commentUpdated", { cardId: comment.card.toString(), comment: comment.toObject() });
  return res.json(new ApiResponse(200, comment, "Comment updated"));
});

export const deleteComment = asyncHandler(async (req, res) => {
  const { cardId, commentId } = req.params;
  const comment = await Comment.findById(commentId);
  if (!comment) throw new ApiError(404, "Comment not found");

  // FIX C-03: Comment owner OR board admin can delete
  const isOwner = comment.user.toString() === req.user._id.toString();
  const isAdmin = req.board?.isAdmin(req.user._id);
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "Only the comment owner or a board admin can delete this comment");
  }

  await comment.deleteOne();
  await Card.updateOne({ _id: cardId, comments: { $gt: 0 } }, { $inc: { comments: -1 } });

  // comment.board is already stored on the document — no need to re-fetch the card
  if (req.io) req.io.to(`board:${comment.board}`).emit("card:commentDeleted", { cardId, commentId, timestamp: new Date() });
  return res.json(new ApiResponse(200, { success: true }, "Comment deleted"));
});
