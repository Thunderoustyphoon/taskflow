// ------------------------------------------------------------------
// Board Access Middleware
// Guards every board-scoped endpoint. Validates ObjectIDs first so
// Mongoose never sees a malformed ID and throws an unhandled CastError.
// ------------------------------------------------------------------
import mongoose from "mongoose";
import Board from "../models/Board.js";
import Column from "../models/Column.js";
import Card from "../models/Card.js";

/** Return false when id is not a valid 24-hex Mongo ObjectId */
function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// ---- Via boardId in params or body ----
export async function requireBoardAccess(req, res, next) {
  try {
    const boardId = req.params.boardId || req.body.boardId;
    if (!boardId || !isValidId(boardId)) {
      return res.status(400).json({ message: "Invalid or missing boardId" });
    }

    const board = await Board.findById(boardId);
    if (!board || board.archivedAt) {
      return res.status(404).json({ message: "Board not found" });
    }
    if (!board.isMember(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }

    req.board = board;
    next();
  } catch (err) {
    next(err);
  }
}

// ---- Via columnId in params ----
export async function requireColumnBoardAccess(req, res, next) {
  try {
    const { columnId } = req.params;
    if (!isValidId(columnId)) {
      return res.status(400).json({ message: "Invalid columnId" });
    }

    const column = await Column.findById(columnId);
    if (!column) return res.status(404).json({ message: "Column not found" });

    if (!isValidId(column.board)) {
      return res.status(500).json({ message: "Column has invalid board reference" });
    }

    const board = await Board.findById(column.board);
    if (!board || board.archivedAt) {
      return res.status(404).json({ message: "Board not found" });
    }
    if (!board.isMember(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }

    req.board = board;
    req.columnDoc = column;
    next();
  } catch (err) {
    next(err);
  }
}

// ---- Via cardId in params ----
export async function requireCardBoardAccess(req, res, next) {
  try {
    const { cardId } = req.params;
    if (!isValidId(cardId)) {
      return res.status(400).json({ message: "Invalid cardId" });
    }

    const card = await Card.findById(cardId);
    if (!card) return res.status(404).json({ message: "Card not found" });

    const board = await Board.findById(card.board);
    if (!board || board.archivedAt) {
      return res.status(404).json({ message: "Board not found" });
    }
    // FIX HIGH: Explicitly verify the requesting user is a board member.
    // Without this, any authenticated user who guesses a cardId gets full card access.
    if (!board.isMember(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }

    req.board = board;
    req.cardDoc = card;
    next();
  } catch (err) {
    next(err);
  }
}
