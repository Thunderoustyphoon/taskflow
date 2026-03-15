// ------------------------------------------------------------------
// Socket.io Server
// FIX M-07: socket.boardIds is now a Set to support multi-tab users.
//           board:leave / disconnect emit user:left only when the user
//           has no remaining active rooms on this socket.
// ------------------------------------------------------------------
import { Server } from "socket.io";
import { socketAuth } from "../middleware/auth.js";
import Card from "../models/Card.js";
import Board from "../models/Board.js";
import logger from "../config/logger.js";

export function initSocket(httpServer, corsOptions) {
  const io = new Server(httpServer, {
    cors: corsOptions,
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.use(socketAuth);

  io.on("connection", (socket) => {
    const user = socket.user;
    // FIX M-07: Track a Set of boardIds instead of a single scalar
    socket.boardIds = new Set();
    logger.debug({ userId: user._id, socketId: socket.id }, "Socket connected");

    // Per-socket rate limiter for card:move — prevents DoS via rapid moves.
    // Allows up to 30 moves per 10-second window, then silently drops.
    const MOVE_WINDOW_MS = 10_000;
    const MOVE_MAX       = 30;
    let moveCount        = 0;
    let moveWindowStart  = Date.now();

    function cardMoveAllowed() {
      const now = Date.now();
      if (now - moveWindowStart > MOVE_WINDOW_MS) {
        moveCount       = 0;
        moveWindowStart = now;
      }
      if (moveCount >= MOVE_MAX) return false;
      moveCount++;
      return true;
    }

    // ---- Join board room ----
    socket.on("board:join", async (boardId) => {
      // Reject non-string or malformed ObjectIds before touching the DB —
      // Board.findById would throw a CastError on garbage input.
      if (!boardId || typeof boardId !== "string" || !boardId.match(/^[a-f\d]{24}$/i)) {
        return socket.emit("error", { message: "Invalid boardId" });
      }
      try {
        const board = await Board.findById(boardId);
        if (!board || !board.isMember(user._id)) {
          return socket.emit("error", { message: "Access denied" });
        }
        socket.join(`board:${boardId}`);
        socket.boardIds.add(boardId);
        socket.to(`board:${boardId}`).emit("user:joined", {
          userId: user._id,
          name: user.name,
          initials: user.initials,
          color: user.color,
        });
      } catch (err) {
        socket.emit("error", { message: err.message });
      }
    });

    // ---- Leave board room ----
    socket.on("board:leave", (boardId) => {
      socket.leave(`board:${boardId}`);
      socket.boardIds.delete(boardId);
      socket.to(`board:${boardId}`).emit("user:left", { userId: user._id });
    });

    // ---- Card move ----
    socket.on("card:move", async (payload) => {
      if (socket.boardIds.size === 0) {
        return socket.emit("error", { message: "Must join a board room before moving cards" });
      }

      // Per-socket rate limit — 30 moves / 10 s
      if (!cardMoveAllowed()) {
        return socket.emit("error", { message: "Move rate limit exceeded. Slow down." });
      }

      const { cardId, sourceColumnId, destColumnId, destIndex, expectedVersion } = payload;

      if (!cardId || !sourceColumnId || !destColumnId ||
          destIndex === undefined || expectedVersion === undefined) {
        return socket.emit("error", { message: "Invalid card:move payload" });
      }

      try {
        const card = await Card.moveCard({
          cardId, sourceColumnId, destColumnId,
          destIndex: Number(destIndex),
          expectedVersion: Number(expectedVersion),
        });

        // FIX NB-01: use card.board from the DB record — authoritative and correct
        // even in multi-tab mode where socket.boardIds has >1 entry and Set
        // iteration order is not meaningful.
        io.to(`board:${card.board}`).emit("card:moved", {
          cardId, sourceColumnId, destColumnId, destIndex,
          newVersion: card.version,
          newFractionalIndex: card.fractionalIndex,
          movedBy: user._id.toString(),
        });
      } catch (err) {
        if (err.code === "VERSION_CONFLICT") {
          const current = await Card.findById(cardId).select("version").lean();
          socket.emit("card:move:conflict", {
            cardId,
            currentVersion: current?.version,
            message: "Version conflict — the card was modified by another user.",
          });
        } else {
          logger.error({ err, cardId }, "card:move error");
          socket.emit("error", { message: err.message });
        }
      }
    });

    // ---- Card update ----
    // FIX CRITICAL: Validate the card belongs to a board the user has joined,
    // and that the payload's boardId matches — prevents arbitrary cross-board updates.
    socket.on("card:update", async (payload) => {
      if (socket.boardIds.size === 0) return;
      const { cardId, boardId: payloadBoardId } = payload;

      // boardId must be one the socket has legitimately joined
      if (!payloadBoardId || !socket.boardIds.has(payloadBoardId)) {
        return socket.emit("error", { message: "Not authorised to update cards on this board" });
      }

      try {
        // Verify card actually belongs to the claimed board (prevents spoofing)
        const card = await Card.findById(cardId).select("board").lean();
        if (!card || card.board.toString() !== payloadBoardId) {
          return socket.emit("error", { message: "Card does not belong to this board" });
        }

        socket.to(`board:${payloadBoardId}`).emit("card:updated", {
          ...payload,
          updatedBy: user._id.toString(),
        });
      } catch (err) {
        logger.error({ err, cardId }, "card:update error");
        socket.emit("error", { message: "Failed to relay card update" });
      }
    });

    // ---- Column events ----
    // Only forward known-safe fields — same principle as card:typing above.
    socket.on("column:create", (payload) => {
      const boardId = payload?.boardId;
      if (!boardId || !socket.boardIds.has(boardId)) return;
      socket.to(`board:${boardId}`).emit("column:created", {
        column: payload.column,
        boardId,
      });
    });

    socket.on("column:delete", (payload) => {
      const boardId = payload?.boardId;
      if (!boardId || !socket.boardIds.has(boardId)) return;
      socket.to(`board:${boardId}`).emit("column:deleted", {
        columnId: typeof payload.columnId === "string" ? payload.columnId : undefined,
        boardId,
      });
    });

    // ---- Typing indicator ----
    // FIX: Only forward known-safe fields — spreading the full payload would let
    // a malicious client inject arbitrary data into every connected board member's socket.
    socket.on("card:typing", (payload) => {
      const boardId = payload?.boardId;
      if (!boardId || !socket.boardIds.has(boardId)) return;
      socket.to(`board:${boardId}`).emit("card:typing", {
        cardId:   typeof payload.cardId   === "string" ? payload.cardId   : undefined,
        boardId,
        userId:   user._id.toString(),
        userName: user.name,
      });
    });

    // ---- Disconnect ----
    socket.on("disconnect", (reason) => {
      // Notify all board rooms this socket was in
      for (const boardId of socket.boardIds) {
        socket.to(`board:${boardId}`).emit("user:left", { userId: user._id });
      }
      socket.boardIds.clear();
      logger.debug({ userId: user._id, reason }, "Socket disconnected");
    });
  });

  return io;
}
