// ------------------------------------------------------------------
// useBoardMutations.ts — Card, column, and board mutation hooks.
// Extracted from BoardContext; each function owns its optimistic
// update + rollback pattern.
// ------------------------------------------------------------------
import { useCallback } from "react";
import type { Dispatch, SetStateAction } from "react";
import { boardApi, cardApi, columnApi } from "../services/api";
import { getSocket } from "../services/socket";
import { toast } from "sonner";
import {
  applyBoardMutation, toBoard, toCard, EMPTY_FILTERS,
  type Board, type Card, type BoardFilters,
  type BoardSetter, type BoardsSetter,
} from "./boardTypes";

interface MutationDeps {
  user: { _id: string } | null;
  activeBoard: Board | null;
  boards: Board[];
  setActiveBoard: BoardSetter;
  setBoards: BoardsSetter;
  loadBoard: (id: string) => Promise<void>;
}

export function useBoardMutations({
  user,
  activeBoard,
  boards,
  setActiveBoard,
  setBoards,
  loadBoard,
}: MutationDeps) {

  const mutate = useCallback(
    (fn: Parameters<typeof applyBoardMutation>[2]) =>
      applyBoardMutation(setActiveBoard, setBoards, fn),
    [setActiveBoard, setBoards]
  );

  // ── Card mutations ────────────────────────────────────────────────

  const moveCard = useCallback((cardId: string, srcCol: string, dstCol: string, dstIdx: number) => {
    if (!activeBoard) return;
    const role = (() => {
      if (!user) return null;
      if (activeBoard.owner === user._id) return "admin";
      return activeBoard.roles?.[user._id] ?? "editor";
    })();
    if (role === "viewer") { toast.error("You have view-only access to this board"); return; }

    // Capture version synchronously before any state mutation (H-06)
    let capturedVersion = 1;
    const srcColumn = activeBoard.columns.find((c) => c.id === srcCol);
    const cardToMove = srcColumn?.cards.find((c) => c.id === cardId);
    if (cardToMove) capturedVersion = cardToMove.version;

    mutate((cols) => {
      const src = cols.find((c) => c.id === srcCol);
      const dst = cols.find((c) => c.id === dstCol);
      if (!src || !dst) return cols;
      const ci = src.cards.findIndex((c) => c.id === cardId);
      if (ci === -1) return cols;
      const newSrc = [...src.cards];
      const [card] = newSrc.splice(ci, 1);
      const prevFi = dstIdx > 0 ? dst.cards[dstIdx - 1]?.fractionalIndex ?? 0 : 0;
      const nextFi = dstIdx < dst.cards.length ? dst.cards[dstIdx]?.fractionalIndex ?? prevFi + 2000 : prevFi + 2000;
      const moved = { ...card, version: card.version + 1, fractionalIndex: (prevFi + nextFi) / 2 };
      const newDst = [...dst.cards];
      newDst.splice(dstIdx, 0, moved);
      return cols.map((c) => c.id === srcCol ? { ...c, cards: newSrc } : c.id === dstCol ? { ...c, cards: newDst } : c);
    });

    const socket = getSocket();
    if (socket.connected) {
      socket.emit("card:move", { cardId, sourceColumnId: srcCol, destColumnId: dstCol, destIndex: dstIdx, expectedVersion: capturedVersion });
    } else {
      cardApi.move(cardId, srcCol, dstCol, dstIdx, capturedVersion, activeBoard.id)
        .catch(() => {
          toast.error("Failed to save card position — reloading…");
          loadBoard(activeBoard.id).catch(console.error);
        });
    }
  }, [activeBoard, mutate, loadBoard]);

  const addCard = useCallback(async (colId: string, title: string) => {
    if (!activeBoard) return;

    // Optimistic update — insert a temp card immediately so the UI responds
    // at click time, not after the server round-trip (~100–300 ms).
    const tempId = `temp-${Date.now()}`;
    mutate((cols) =>
      cols.map((col) =>
        col.id !== colId ? col : {
          ...col,
          cards: [...col.cards, {
            id: tempId, title, labels: [], assignees: [],
            priority: "medium" as const, fractionalIndex: 999999, version: 1,
          }],
        }
      )
    );

    try {
      const { card } = await cardApi.create({ title, columnId: colId, boardId: activeBoard.id });
      // Replace the temp card with the real server response immediately.
      // Do NOT just remove the temp and wait for the socket card:created event —
      // if the socket is slow or disconnected the card silently disappears from
      // the UI even though it was saved on the server.
      mutate((cols) =>
        cols.map((col) =>
          col.id !== colId ? col : {
            ...col,
            cards: col.cards.map((c) => c.id === tempId ? toCard(card) : c),
          }
        )
      );
    } catch (err) {
      // Rollback temp card on failure
      mutate((cols) =>
        cols.map((col) =>
          col.id !== colId ? col : {
            ...col,
            cards: col.cards.filter((c) => c.id !== tempId),
          }
        )
      );
      toast.error("Failed to add card.");
      throw err;
    }
  }, [activeBoard, mutate]);

  const updateCard = useCallback(async (cardId: string, updates: Partial<Card>) => {
    let snapshot: Board | null = null;
    setActiveBoard((prev) => { snapshot = prev; return prev; });
    mutate((cols) =>
      cols.map((col) => ({ ...col, cards: col.cards.map((c) => c.id === cardId ? { ...c, ...updates } : c) }))
    );
    try {
      await cardApi.update(cardId, {
        title: updates.title, description: updates.description, labels: updates.labels,
        assignees: updates.assignees?.map((a) => a._id), dueDate: updates.dueDate,
        checklist: updates.checklist, cover: updates.cover, priority: updates.priority,
      });
    } catch (err) {
      if (snapshot) {
        setActiveBoard(snapshot);
        setBoards((bs) => bs.map((b) => (b.id === (snapshot as Board).id ? (snapshot as Board) : b)));
      }
      toast.error("Failed to update card — changes reverted.");
      throw err;
    }
  }, [mutate, setActiveBoard, setBoards]);

  const deleteCard = useCallback(async (cardId: string, colId: string) => {
    let snapshot: Board | null = null;
    setActiveBoard((prev) => { snapshot = prev; return prev; });
    mutate((cols) =>
      cols.map((col) => col.id !== colId ? col : { ...col, cards: col.cards.filter((c) => c.id !== cardId) })
    );
    try {
      await cardApi.delete(cardId);
    } catch (err) {
      if (snapshot) {
        setActiveBoard(snapshot);
        setBoards((bs) => bs.map((b) => (b.id === (snapshot as Board).id ? (snapshot as Board) : b)));
      }
      toast.error("Failed to delete card — changes reverted.");
      throw err;
    }
  }, [mutate, setActiveBoard, setBoards]);

  const sortColumnCards = useCallback((columnId: string, orderedIds: string[]) => {
    mutate((cols) =>
      cols.map((col) => {
        if (col.id !== columnId) return col;
        const cardMap = new Map(col.cards.map((c) => [c.id, c]));
        const sorted = orderedIds.map((id) => cardMap.get(id)).filter(Boolean) as typeof col.cards;
        const inSet = new Set(orderedIds);
        const remainder = col.cards.filter((c) => !inSet.has(c.id));
        return { ...col, cards: [...sorted, ...remainder] };
      })
    );
  }, [mutate]);

  // ── Column mutations ──────────────────────────────────────────────

  const addColumn = useCallback(async (title: string, boardId: string) => {
    await columnApi.create({ title, boardId });
  }, []);

  const deleteColumn = useCallback(async (columnId: string) => {
    let snapshot: Board | null = null;
    setActiveBoard((prev) => { snapshot = prev; return prev; });
    mutate((cols) => cols.filter((c) => c.id !== columnId));
    try {
      await columnApi.delete(columnId);
    } catch (err) {
      if (snapshot) {
        setActiveBoard(snapshot);
        setBoards((bs) => bs.map((b) => (b.id === (snapshot as Board).id ? (snapshot as Board) : b)));
      }
      toast.error("Failed to delete list — changes reverted.");
      throw err;
    }
  }, [mutate, setActiveBoard, setBoards]);

  const renameColumn = useCallback(async (columnId: string, title: string) => {
    let snapshot: Board | null = null;
    setActiveBoard((prev) => { snapshot = prev; return prev; });
    mutate((cols) => cols.map((c) => c.id === columnId ? { ...c, title } : c));
    try {
      await columnApi.update(columnId, { title });
    } catch {
      if (snapshot) {
        setActiveBoard(snapshot);
        setBoards((bs) => bs.map((b) => (b.id === (snapshot as Board).id ? (snapshot as Board) : b)));
      }
      toast.error("Failed to rename list.");
    }
  }, [mutate, setActiveBoard, setBoards]);

  const moveColumn = useCallback(async (columnId: string, newIndex: number) => {
    if (!activeBoard) return;
    const role = (() => {
      if (!user) return null;
      if (activeBoard.owner === user._id) return "admin";
      return activeBoard.roles?.[user._id] ?? "editor";
    })();
    if (role === "viewer") { toast.error("You have view-only access to this board"); return; }

    let snapshot: Board | null = null;
    setActiveBoard((prev) => { snapshot = prev; return prev; });

    mutate((cols) => {
      const reordered = [...cols];
      const from = reordered.findIndex((c) => c.id === columnId);
      if (from === -1) return cols;
      const [moved] = reordered.splice(from, 1);
      reordered.splice(newIndex, 0, moved);
      return reordered.map((c, i) => ({ ...c, position: i }));
    });

    try {
      const currentCols = snapshot
        ? [...(snapshot as Board).columns].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        : [];
      const from = currentCols.findIndex((c) => c.id === columnId);
      const reordered = [...currentCols];
      const [moved] = reordered.splice(from, 1);
      reordered.splice(newIndex, 0, moved);
      await columnApi.reorder(activeBoard.id, reordered.map((c, i) => ({ id: c.id, position: i })));
    } catch {
      if (snapshot) {
        setActiveBoard(snapshot);
        setBoards((bs) => bs.map((b) => (b.id === (snapshot as Board).id ? (snapshot as Board) : b)));
      }
      toast.error("Failed to reorder columns — changes reverted.");
    }
  }, [activeBoard, user, mutate, setActiveBoard, setBoards]);

  // ── Board mutations ───────────────────────────────────────────────

  const toggleStar = useCallback(async (boardId: string) => {
    const target = boards.find((b) => b.id === boardId);
    if (!target) return;
    const newStarred = !target.starred;
    setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, starred: newStarred } : b)));
    setActiveBoard((prev) => prev?.id === boardId ? { ...prev, starred: newStarred } : prev);
    try {
      await boardApi.update(boardId, { starred: newStarred });
    } catch {
      setBoards((prev) => prev.map((b) => (b.id === boardId ? { ...b, starred: target.starred } : b)));
      setActiveBoard((prev) => prev?.id === boardId ? { ...prev, starred: target.starred } : prev);
      toast.error("Failed to update starred status.");
    }
  }, [boards, setBoards, setActiveBoard]);

  const addBoard = useCallback(async (title: string, bg: string, wsId: string): Promise<string> => {
    try {
      const { board } = await boardApi.create({ title, background: bg, workspaceId: wsId });
      const mapped = toBoard(board);
      setBoards((prev) => [...prev, mapped]);
      setActiveBoard(mapped);
      return mapped.id;
    } catch (err) {
      toast.error("Failed to create board.");
      throw err;
    }
  }, [setBoards, setActiveBoard]);

  return {
    moveCard, addCard, updateCard, deleteCard, sortColumnCards,
    addColumn, deleteColumn, renameColumn, moveColumn,
    toggleStar, addBoard,
  };
}

// ── Filter helpers ────────────────────────────────────────────────
export function useBoardFilters(
  filters: BoardFilters,
  setFilters: Dispatch<SetStateAction<BoardFilters>>
) {
  const clearFilters = useCallback(() => setFilters(EMPTY_FILTERS), [setFilters]);
  const hasActiveFilters = filters.labels.length > 0 || filters.members.length > 0;
  return { clearFilters, hasActiveFilters };
}
