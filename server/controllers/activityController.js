// ------------------------------------------------------------------
// Activity Controller
// FIX HIGH: Cursor-based pagination replaces the hard limit-only approach.
// Previously there was no way to page beyond the first N results, making
// boards with high activity permanently stuck at the same stale window.
//
// Cursor: the _id of the last activity returned by the previous page.
// MongoDB ObjectIds are k-sorted (time-embedded), so sorting by _id
// gives consistent ordering without an extra createdAt index scan.
// ------------------------------------------------------------------
import mongoose from "mongoose";
import Activity from "../models/Activity.js";
import env from "../config/env.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_LIMIT = env.MAX_ACTIVITY_LIMIT || 200;
const parseLimit = (raw) => {
  const n = parseInt(raw, 10);
  return isNaN(n) || n < 1 ? 50 : Math.min(n, MAX_LIMIT);
};

function buildCursorFilter(baseFilter, cursor) {
  if (!cursor || !mongoose.Types.ObjectId.isValid(cursor)) return baseFilter;
  return { ...baseFilter, _id: { $lt: new mongoose.Types.ObjectId(cursor) } };
}

export const getBoardActivities = asyncHandler(async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const filter = buildCursorFilter(
    { board: req.params.boardId },
    req.query.cursor
  );

  const activities = await Activity.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)               // fetch one extra to know if there's a next page
    .populate("user", "name avatar initials color")
    .populate("card", "title")
    .lean();

  const hasMore = activities.length > limit;
  const page = hasMore ? activities.slice(0, limit) : activities;
  const nextCursor = hasMore ? page[page.length - 1]._id.toString() : null;

  return res.json(new ApiResponse(200, { activities: page, nextCursor, hasMore }, "Board activities fetched"));
});

export const getCardActivities = asyncHandler(async (req, res) => {
  const limit = parseLimit(req.query.limit);
  const filter = buildCursorFilter(
    { card: req.params.cardId },
    req.query.cursor
  );

  const activities = await Activity.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate("user", "name avatar initials color")
    .lean();

  const hasMore = activities.length > limit;
  const page = hasMore ? activities.slice(0, limit) : activities;
  const nextCursor = hasMore ? page[page.length - 1]._id.toString() : null;

  return res.json(new ApiResponse(200, { activities: page, nextCursor, hasMore }, "Card activities fetched"));
});
