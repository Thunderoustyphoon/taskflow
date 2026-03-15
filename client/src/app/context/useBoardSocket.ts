// ------------------------------------------------------------------
// useBoardSocket.ts — Socket event handlers for real-time board sync.
// Extracted from BoardContext to keep the orchestrator thin.
// ------------------------------------------------------------------
import type { Dispatch, SetStateAction } from "react";
import { useCallback } from "react";
import { cardApi, apiClient, type ColumnResponse } from "../services/api";
import { useSocket } from "../hooks/useSocket";
import {
  toCard, toColumn, applyBoardMutation,
  type Board, type BoardSetter, type BoardsSetter,
} from "./boardTypes";

interface UseBoardSocketOptions {
  user: { _id: string } | null;
  activeBoard: Board | null;
  loadBoard: (id: string) => Promise<void>;
  setActiveBoard: BoardSetter;
  setBoards: BoardsSetter;
  setSocketConnected: (v: boolean) => void;
  setActiveMemberIds: Dispatch<SetStateAction<Set<string>>>;
}

export function useBoardSocket({
  user,
  activeBoard,
  loadBoard,
  setActiveBoard,
  setBoards,
  setSocketConnected,
  setActiveMemberIds,
}: UseBoardSocketOptions) {
  const token = user ? (apiClient.getToken() ?? null) : null;

  const mutate = useCallback(
    (fn: Parameters<typeof applyBoardMutation>[2]) =>
      applyBoardMutation(setActiveBoard, setBoards, fn),
    [setActiveBoard, setBoards]
  );

  useSocket(token, {
    setSocketConnected,
    loadBoard,
    activeBoardId: activeBoard?.id ?? null,

    onCardCreated: ({ card, columnId }) => {
      mutate((cols) =>
        cols.map((col) => {
          if (col.id !== columnId) return col;
          if (col.cards.some((c) => c.id === card._id)) return col;
          return { ...col, cards: [...col.cards, toCard(card)] };
        })
      );
    },

    onCardUpdated: ({ cardId, updates }) => {
      mutate((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) => (c.id === cardId ? { ...c, ...updates } : c)),
        }))
      );
    },

    onCardMoved: ({ cardId, sourceColumnId, destColumnId, destIndex, newVersion, newFractionalIndex }) => {
      mutate((cols) => {
        const src = cols.find((c) => c.id === sourceColumnId);
        const dst = cols.find((c) => c.id === destColumnId);
        if (!src || !dst) return cols;

        const idxInSrc = src.cards.findIndex((c) => c.id === cardId);

        if (idxInSrc === -1) {
          // Our optimistic move already ran — just sync server values
          return cols.map((col) =>
            col.id !== destColumnId ? col : {
              ...col,
              cards: col.cards.map((c) =>
                c.id === cardId
                  ? { ...c, version: newVersion, fractionalIndex: newFractionalIndex }
                  : c
              ),
            }
          );
        }

        // Another user moved the card
        const newSrcCards = [...src.cards];
        const [moved] = newSrcCards.splice(idxInSrc, 1);
        moved.version = newVersion;
        moved.fractionalIndex = newFractionalIndex;
        const newDstCards = [...dst.cards];
        newDstCards.splice(destIndex, 0, moved);
        return cols.map((c) =>
          c.id === sourceColumnId ? { ...c, cards: newSrcCards }
          : c.id === destColumnId  ? { ...c, cards: newDstCards }
          : c
        );
      });
    },

    // FIX: Fetch only the conflicted card instead of reloading the entire board.
    onCardMoveConflict: ({ cardId }) => {
      cardApi.getById(cardId)
        .then(({ card }) => {
          mutate((cols) =>
            cols.map((col) => ({
              ...col,
              cards: col.cards.map((c) => (c.id === cardId ? toCard(card) : c)),
            }))
          );
        })
        .catch(() => {
          if (activeBoard) loadBoard(activeBoard.id).catch(console.error);
        });
    },

    onCardDeleted: ({ cardId, columnId }) => {
      mutate((cols) =>
        cols.map((col) =>
          col.id !== columnId ? col : { ...col, cards: col.cards.filter((c) => c.id !== cardId) }
        )
      );
    },

    onCardArchived: ({ cardId, columnId }) => {
      mutate((cols) =>
        cols.map((col) =>
          col.id !== columnId ? col : { ...col, cards: col.cards.filter((c) => c.id !== cardId) }
        )
      );
    },

    onCardRestored: ({ cardId, columnId, card }) => {
      mutate((cols) =>
        cols.map((col) => {
          if (col.id !== columnId) return col;
          if (col.cards.some((c) => c.id === cardId)) return col;
          return { ...col, cards: [...col.cards, toCard(card)] };
        })
      );
    },

    onColumnCreated: ({ column }) => {
      mutate((cols) => {
        const newCol = toColumn(column as unknown as ColumnResponse);
        if (cols.some((c) => c.id === newCol.id)) return cols;
        return [...cols, newCol];
      });
    },

    onColumnUpdated: ({ column }) => {
      const col = column as unknown as ColumnResponse;
      mutate((cols) =>
        cols.map((c) =>
          c.id === col._id
            ? { ...c, title: col.title, color: col.color, position: col.position }
            : c
        )
      );
    },

    onColumnDeleted: ({ columnId }) => {
      mutate((cols) => cols.filter((c) => c.id !== columnId));
    },

    onColumnsReordered: ({ columnOrder }) => {
      mutate((cols) => {
        const posMap = new Map(columnOrder.map(({ id, position }) => [id, position]));
        return [...cols]
          .map((c) => ({ ...c, position: posMap.get(c.id) ?? c.position ?? 0 }))
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      });
    },

    onCommentAdded: ({ cardId }) => {
      mutate((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) =>
            c.id === cardId ? { ...c, comments: (c.comments ?? 0) + 1 } : c
          ),
        }))
      );
    },
    onCommentUpdated: () => {},
    onCommentDeleted: ({ cardId }) => {
      mutate((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) =>
            c.id === cardId ? { ...c, comments: Math.max(0, (c.comments ?? 1) - 1) } : c
          ),
        }))
      );
    },

    onAttachmentAdded: ({ cardId }) => {
      mutate((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) =>
            c.id === cardId ? { ...c, attachments: (c.attachments ?? 0) + 1 } : c
          ),
        }))
      );
    },
    onAttachmentDeleted: ({ cardId }) => {
      mutate((cols) =>
        cols.map((col) => ({
          ...col,
          cards: col.cards.map((c) =>
            c.id === cardId ? { ...c, attachments: Math.max(0, (c.attachments ?? 1) - 1) } : c
          ),
        }))
      );
    },

    onUserJoined: ({ userId }) => {
      setActiveMemberIds((prev) => new Set([...prev, userId]));
    },
    onUserLeft: ({ userId }) => {
      setActiveMemberIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    },
  });
}
