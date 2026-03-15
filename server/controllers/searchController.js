import Card from "../models/Card.js";
import Board from "../models/Board.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const search = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) return res.json(new ApiResponse(200, { cards: [], boards: [] }, "No query"));

  const userId = req.user._id;
  const userBoardIds = await Board.find(
    { $or: [{ owner: userId }, { members: userId }], archivedAt: null },
    "_id"
  ).lean();
  const boardIdList = userBoardIds.map((b) => b._id);

  // Strip MongoDB $text operators ($, ", -) to prevent unintended exclusions.
  // A query like "-admin" would otherwise exclude all results containing "admin".
  const term = q.trim().replace(/[$"-]/g, " ").replace(/\s+/g, " ").trim();
  if (term.length < 2) return res.json(new ApiResponse(200, { cards: [], boards: [] }, "No query"));

  const [cards, boards] = await Promise.all([
    Card.find(
      { $text: { $search: term }, board: { $in: boardIdList }, archivedAt: null },
      { score: { $meta: "textScore" }, title: 1, description: 1, board: 1, column: 1, priority: 1 }
    )
      .sort({ score: { $meta: "textScore" } })
      .limit(20)
      .lean(),
    Board.find(
      { $text: { $search: term }, _id: { $in: boardIdList }, archivedAt: null },
      { score: { $meta: "textScore" }, title: 1, background: 1, starred: 1 }
    )
      .sort({ score: { $meta: "textScore" } })
      .limit(10)
      .lean(),
  ]);

  return res.json(new ApiResponse(200, { cards, boards }, "Search results"));
});
