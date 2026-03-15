// ------------------------------------------------------------------
// BoardContext.tsx — thin orchestrator.
// State lives here. Logic is delegated to:
//   boardTypes.ts        — types, converters, applyBoardMutation
//   useBoardSocket.ts    — all socket event handlers
//   useBoardMutations.ts — card / column / board mutations
// ------------------------------------------------------------------
import React, {
  createContext, useContext, useState, useCallback,
  useEffect, useMemo,
} from "react";
import { boardApi } from "../services/api";
import { useAuthContext } from "./AuthContext";
import {
  toBoard, EMPTY_FILTERS,
  type Board, type Card, type Column,
  type BoardFilters, type Member, type Label, type ChecklistItem,
} from "./boardTypes";
import { useBoardSocket } from "./useBoardSocket";
import { useBoardMutations, useBoardFilters } from "./useBoardMutations";

// Re-export domain types so existing imports still work
export type { Label, Member, ChecklistItem, Card, Column, Board, BoardFilters };

// ── Context interface ─────────────────────────────────────────────
interface BoardContextType {
  boards: Board[];
  isLoadingBoards: boolean;
  hasMoreBoards: boolean;
  loadMoreBoards: () => Promise<void>;
  activeBoard: Board | null;
  isLoadingBoard: boolean;
  setActiveBoard: (b: Board | null) => void;
  loadBoard: (id: string) => Promise<void>;
  moveCard: (cardId: string, srcCol: string, dstCol: string, dstIdx: number) => void;
  moveColumn: (columnId: string, newIndex: number) => Promise<void>;
  addCard: (colId: string, title: string) => Promise<void>;
  addColumn: (title: string, boardId: string) => Promise<void>;
  updateCard: (cardId: string, updates: Partial<Card>) => Promise<void>;
  deleteCard: (cardId: string, colId: string) => Promise<void>;
  deleteColumn: (columnId: string) => Promise<void>;
  renameColumn: (columnId: string, title: string) => Promise<void>;
  toggleStar: (boardId: string) => Promise<void>;
  addBoard: (title: string, bg: string, wsId: string) => Promise<string>;
  userRole: "admin" | "editor" | "viewer" | null;
  canEdit: boolean;
  sortColumnCards: (columnId: string, orderedIds: string[]) => void;
  filters: BoardFilters;
  setFilters: React.Dispatch<React.SetStateAction<BoardFilters>>;
  clearFilters: () => void;
  hasActiveFilters: boolean;
  socketConnected: boolean;
  activeMemberIds: Set<string>;
  pendingOpenCardId: string | null;
  setPendingOpenCardId: (id: string | null) => void;
}

const BoardContext = createContext<BoardContextType | null>(null);

export function useBoardContext() {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("useBoardContext must be used within BoardProvider");
  return ctx;
}

// ── Provider ──────────────────────────────────────────────────────
export function BoardProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuthContext();

  const [boards, setBoards]             = useState<Board[]>([]);
  const [isLoadingBoards, setIsLoading] = useState(false);
  const [boardsCursor, setBoardsCursor] = useState<string | null>(null);
  const [hasMoreBoards, setHasMore]     = useState(false);
  const [activeBoard, setActiveBoard]     = useState<Board | null>(null);
  const [isLoadingBoard, setIsLoadingBrd] = useState(false);
  const [filters, setFilters]                 = useState<BoardFilters>(EMPTY_FILTERS);
  const [socketConnected, setSocketConnected] = useState(false);
  const [activeMemberIds, setActiveMemberIds] = useState<Set<string>>(new Set());
  const [pendingOpenCardId, setPendingOpenCardId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setBoards([]); setActiveBoard(null);
      setBoardsCursor(null); setHasMore(false);
      return;
    }
    setIsLoading(true);
    boardApi.getAll()
      .then(({ boards: sb, nextCursor, hasMore }) => {
        setBoards(sb.map(toBoard));
        setBoardsCursor(nextCursor);
        setHasMore(hasMore);
      })
      .catch((e) => console.error("[BoardContext] boards load failed:", e))
      .finally(() => setIsLoading(false));
  }, [user]);

  const loadMoreBoards = useCallback(async () => {
    if (!boardsCursor || isLoadingBoards) return;
    setIsLoading(true);
    try {
      const { boards: sb, nextCursor, hasMore } = await boardApi.getAll(boardsCursor);
      setBoards((prev) => {
        const ids = new Set(prev.map((b) => b.id));
        return [...prev, ...sb.map(toBoard).filter((b) => !ids.has(b.id))];
      });
      setBoardsCursor(nextCursor);
      setHasMore(hasMore);
    } catch (e) {
      console.error("[BoardContext] loadMoreBoards failed:", e);
    } finally {
      setIsLoading(false);
    }
  }, [boardsCursor, isLoadingBoards]);

  const loadBoard = useCallback(async (boardId: string) => {
    setIsLoadingBrd(true);
    try {
      const { board } = await boardApi.getById(boardId);
      const mapped = toBoard(board);
      setActiveBoard(mapped);
      setBoards((prev) => {
        const exists = prev.find((b) => b.id === mapped.id);
        return exists ? prev.map((b) => (b.id === mapped.id ? mapped : b)) : [...prev, mapped];
      });
      boardApi.trackView(boardId).catch(() => {});
    } finally {
      setIsLoadingBrd(false);
    }
  }, []);

  useBoardSocket({
    user,
    activeBoard,
    loadBoard,
    setActiveBoard,
    setBoards,
    setSocketConnected,
    setActiveMemberIds,
  });

  useEffect(() => {
    if (!activeBoard) setActiveMemberIds(new Set());
  }, [activeBoard?.id]);

  const {
    moveCard, addCard, updateCard, deleteCard, sortColumnCards,
    addColumn, deleteColumn, renameColumn, moveColumn,
    toggleStar, addBoard,
  } = useBoardMutations({
    user, activeBoard, boards,
    setActiveBoard, setBoards, loadBoard,
  });

  const { clearFilters, hasActiveFilters } = useBoardFilters(filters, setFilters);

  const userRole = useMemo((): "admin" | "editor" | "viewer" | null => {
    if (!activeBoard || !user) return null;
    if (activeBoard.owner === user._id) return "admin";
    const role = activeBoard.roles?.[user._id];
    if (role === "viewer") return "viewer";
    if (role === "admin") return "admin";
    return "editor";
  }, [activeBoard, user]);

  const canEdit = userRole === "admin" || userRole === "editor";

  return (
    <BoardContext.Provider value={{
      boards, isLoadingBoards, hasMoreBoards, loadMoreBoards,
      activeBoard, isLoadingBoard, setActiveBoard, loadBoard,
      moveCard, moveColumn, addCard, addColumn,
      updateCard, deleteCard, deleteColumn, renameColumn,
      toggleStar, addBoard,
      userRole, canEdit,
      sortColumnCards,
      filters, setFilters, clearFilters, hasActiveFilters,
      socketConnected, activeMemberIds,
      pendingOpenCardId, setPendingOpenCardId,
    }}>
      {children}
    </BoardContext.Provider>
  );
}
