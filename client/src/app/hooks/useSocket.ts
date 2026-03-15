// ------------------------------------------------------------------
// useSocket — centralised Socket.io event hub
// Handles all server-emitted events in one place.
//
// FIX C-04: Board-join race condition — if socket is not yet connected
//           when activeBoardId changes, we queue the join via a
//           one-time 'connect' listener so it fires as soon as the
//           socket establishes. Previously the effect silently no-oped
//           with `if (!socket.connected) return`, meaning users who
//           mounted the board view before the socket connected never
//           received any real-time events for that session.
//
// FIX H-07: socket.off(ev) now passes the exact handler reference
//           so we only remove our own listeners, not every listener
//           registered by any other code for that event name.
// ------------------------------------------------------------------
import { useEffect, useRef } from "react";
import { getSocket, connectSocket } from "../services/socket";
import type { CardResponse, CommentResponse, AttachmentResponse, ColumnResponse } from "../services/api";
import { toast } from "sonner";

export interface SocketHandlers {
  setSocketConnected: (v: boolean) => void;
  loadBoard: (id: string) => Promise<void>;
  activeBoardId: string | null;

  onCardCreated:          (p: { card: CardResponse; columnId: string; createdBy: string }) => void;
  onCardUpdated:          (p: { cardId: string; updates: Record<string, unknown>; updatedBy: string }) => void;
  onCardMoved:            (p: { cardId: string; sourceColumnId: string; destColumnId: string; destIndex: number; newVersion: number; newFractionalIndex: number; movedBy: string }) => void;
  onCardMoveConflict:     (p: { cardId: string; currentVersion: number; message: string }) => void;
  onCardDeleted:          (p: { cardId: string; columnId: string }) => void;
  onCardArchived:         (p: { cardId: string; columnId: string }) => void;
  onCardRestored:         (p: { cardId: string; columnId: string; card: CardResponse }) => void;

  onColumnCreated:        (p: { column: ColumnResponse; boardId: string }) => void;
  onColumnUpdated:        (p: { column: ColumnResponse; boardId: string }) => void;
  onColumnDeleted:        (p: { columnId: string; boardId: string }) => void;
  onColumnsReordered:     (p: { columnOrder: { id: string; position: number }[]; boardId: string }) => void;

  onCommentAdded:         (p: { cardId: string; comment: CommentResponse }) => void;
  onCommentUpdated:       (p: { cardId: string; comment: CommentResponse }) => void;
  onCommentDeleted:       (p: { cardId: string; commentId: string }) => void;

  onAttachmentAdded:      (p: { cardId: string; attachment: AttachmentResponse }) => void;
  onAttachmentDeleted:    (p: { cardId: string; attachmentId: string }) => void;

  onUserJoined:           (p: { userId: string; name: string; initials?: string; color?: string }) => void;
  onUserLeft:             (p: { userId: string }) => void;
}

export function useSocket(token: string | null, handlers: SocketHandlers) {
  // Stable ref so all effect closures always read the latest handlers
  const ref = useRef<SocketHandlers>(handlers);
  useEffect(() => { ref.current = handlers; });

  const { activeBoardId } = handlers;
  const prevBoardId = useRef<string | null>(null);

  // ── Connection lifecycle ───────────────────────────────────────────
  useEffect(() => {
    if (!token) return;

    const socket = connectSocket(token);

    // FIX H-07: Name every handler so socket.off() removes only ours
    const onConnect = () => {
      ref.current.setSocketConnected(true);
      // Re-join board room on reconnect
      if (prevBoardId.current) socket.emit("board:join", prevBoardId.current);
    };
    const onDisconnect = (reason: string) => {
      console.warn("[Socket] disconnected:", reason);
      ref.current.setSocketConnected(false);
    };
    const onReconnect = () => {
      ref.current.setSocketConnected(true);
      if (prevBoardId.current) socket.emit("board:join", prevBoardId.current);
    };

    // FIX H-07: Named handlers for every event so off() is precise
    const onCardCreated          = (p: Parameters<SocketHandlers["onCardCreated"]>[0]) => ref.current.onCardCreated(p);
    const onCardUpdated          = (p: Parameters<SocketHandlers["onCardUpdated"]>[0]) => ref.current.onCardUpdated(p);
    const onCardMoved            = (p: Parameters<SocketHandlers["onCardMoved"]>[0]) => ref.current.onCardMoved(p);
    const onCardMoveConflict     = (p: Parameters<SocketHandlers["onCardMoveConflict"]>[0]) => {
      console.warn("[Socket] card:move:conflict:", p.message);
      toast.error("Move conflict — board resynced");
      ref.current.onCardMoveConflict(p);
    };
    const onCardDeleted          = (p: Parameters<SocketHandlers["onCardDeleted"]>[0]) => ref.current.onCardDeleted(p);
    const onCardArchived         = (p: Parameters<SocketHandlers["onCardArchived"]>[0]) => ref.current.onCardArchived(p);
    const onCardRestored         = (p: Parameters<SocketHandlers["onCardRestored"]>[0]) => ref.current.onCardRestored(p);
    const onColumnCreated        = (p: Parameters<SocketHandlers["onColumnCreated"]>[0]) => ref.current.onColumnCreated(p);
    const onColumnUpdated        = (p: Parameters<SocketHandlers["onColumnUpdated"]>[0]) => ref.current.onColumnUpdated(p);
    const onColumnDeleted        = (p: Parameters<SocketHandlers["onColumnDeleted"]>[0]) => ref.current.onColumnDeleted(p);
    const onColumnsReordered     = (p: Parameters<SocketHandlers["onColumnsReordered"]>[0]) => ref.current.onColumnsReordered(p);
    const onCommentAdded         = (p: Parameters<SocketHandlers["onCommentAdded"]>[0]) => ref.current.onCommentAdded(p);
    const onCommentUpdated       = (p: Parameters<SocketHandlers["onCommentUpdated"]>[0]) => ref.current.onCommentUpdated(p);
    const onCommentDeleted       = (p: Parameters<SocketHandlers["onCommentDeleted"]>[0]) => ref.current.onCommentDeleted(p);
    const onAttachmentAdded      = (p: Parameters<SocketHandlers["onAttachmentAdded"]>[0]) => ref.current.onAttachmentAdded(p);
    const onAttachmentDeleted    = (p: Parameters<SocketHandlers["onAttachmentDeleted"]>[0]) => ref.current.onAttachmentDeleted(p);
    const onUserJoined           = (p: Parameters<SocketHandlers["onUserJoined"]>[0]) => ref.current.onUserJoined(p);
    const onUserLeft             = (p: Parameters<SocketHandlers["onUserLeft"]>[0]) => ref.current.onUserLeft(p);

    socket.on("connect",    onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("error",      (err: { message?: string }) => {
      // Server emits socket.emit('error', { message }) for auth failures,
      // rate limit hits, and invalid payloads — surface them as toasts.
      toast.error(err?.message || "Socket error");
    });
    socket.io.on("reconnect", onReconnect);

    socket.on("card:created",           onCardCreated);
    socket.on("card:updated",           onCardUpdated);
    socket.on("card:moved",             onCardMoved);
    socket.on("card:move:conflict",     onCardMoveConflict);
    socket.on("card:deleted",           onCardDeleted);
    socket.on("card:archived",          onCardArchived);
    socket.on("card:restored",          onCardRestored);
    socket.on("column:created",         onColumnCreated);
    socket.on("column:updated",         onColumnUpdated);
    socket.on("column:deleted",         onColumnDeleted);
    socket.on("columns:reordered",      onColumnsReordered);
    socket.on("card:commented",         onCommentAdded);
    socket.on("card:commentUpdated",    onCommentUpdated);
    socket.on("card:commentDeleted",    onCommentDeleted);
    socket.on("card:attachment",        onAttachmentAdded);
    socket.on("card:attachmentDeleted", onAttachmentDeleted);
    socket.on("user:joined",            onUserJoined);
    socket.on("user:left",              onUserLeft);

    // FIX H-07: Pass exact handler references so we only remove our listeners
    return () => {
      socket.off("connect",    onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("error");
      socket.io.off("reconnect", onReconnect);
      socket.off("card:created",           onCardCreated);
      socket.off("card:updated",           onCardUpdated);
      socket.off("card:moved",             onCardMoved);
      socket.off("card:move:conflict",     onCardMoveConflict);
      socket.off("card:deleted",           onCardDeleted);
      socket.off("card:archived",          onCardArchived);
      socket.off("card:restored",          onCardRestored);
      socket.off("column:created",         onColumnCreated);
      socket.off("column:updated",         onColumnUpdated);
      socket.off("column:deleted",         onColumnDeleted);
      socket.off("columns:reordered",      onColumnsReordered);
      socket.off("card:commented",         onCommentAdded);
      socket.off("card:commentUpdated",    onCommentUpdated);
      socket.off("card:commentDeleted",    onCommentDeleted);
      socket.off("card:attachment",        onAttachmentAdded);
      socket.off("card:attachmentDeleted", onAttachmentDeleted);
      socket.off("user:joined",            onUserJoined);
      socket.off("user:left",              onUserLeft);
      // Note: We do NOT disconnect the socket here — BoardContext owns lifetime.
      // disconnectSocket() is called by AuthContext on logout only.
    };
  }, [token]);

  // ── Board room join / leave ────────────────────────────────────────
  // FIX C-04: If the socket is not yet connected when activeBoardId changes,
  // queue the join via a one-time 'connect' listener instead of silently
  // dropping it. This covers the case where the user navigates to a board
  // before the WebSocket handshake has completed (slow network / cold load).
  useEffect(() => {
    const socket = getSocket();
    const joined = activeBoardId;

    // Leave previous board room if switching boards
    if (prevBoardId.current && prevBoardId.current !== joined) {
      socket.emit("board:leave", prevBoardId.current);
    }

    if (joined) {
      if (socket.connected) {
        socket.emit("board:join", joined);
        prevBoardId.current = joined;
      } else {
        // FIX C-04: Queue the join for when the socket connects
        const onConnectOnce = () => {
          socket.emit("board:join", joined);
          prevBoardId.current = joined;
        };
        socket.once("connect", onConnectOnce);
        // Clean up the queued listener if the board changes before connecting
        return () => {
          socket.off("connect", onConnectOnce);
          if (joined) {
            socket.emit("board:leave", joined);
            prevBoardId.current = null;
          }
        };
      }
    } else {
      prevBoardId.current = joined;
    }

    return () => {
      if (joined) {
        socket.emit("board:leave", joined);
        prevBoardId.current = null;
      }
    };
  }, [activeBoardId]);
}
