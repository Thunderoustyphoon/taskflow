// ------------------------------------------------------------------
// boardTypes.ts — Domain types, API response converters, and the
// shared applyBoardMutation helper used by socket and mutation hooks.
// ------------------------------------------------------------------
import React from "react";
import type { BoardResponse, CardResponse, ColumnResponse } from "../services/api";

// ── Domain types ──────────────────────────────────────────────────
export interface Label         { name: string; color: string }
export interface Member        { _id: string; name: string; initials?: string; color?: string; online?: boolean }
export interface ChecklistItem { _id: string; text: string; completed: boolean }

export interface Card {
  id: string; title: string; description?: string;
  labels: Label[]; assignees: Member[]; dueDate?: string;
  checklist?: ChecklistItem[]; attachments?: number; comments?: number;
  cover?: string; priority: "low" | "medium" | "high" | "urgent";
  fractionalIndex: number; version: number;
}

export interface Column {
  id: string; title: string; cards: Card[];
  color?: string; position?: number;
}

export interface Board {
  id: string; title: string; background: string; starred: boolean;
  workspace: string; owner: string; columns: Column[];
  members: Member[]; labels?: Label[];
  roles?: Record<string, "viewer" | "editor" | "admin">;
}

export interface BoardFilters { labels: string[]; members: string[] }

export const EMPTY_FILTERS: BoardFilters = { labels: [], members: [] };

// ── Converters ────────────────────────────────────────────────────
export function toCard(c: CardResponse): Card {
  return {
    id: c._id, title: c.title, description: c.description,
    labels: c.labels ?? [], assignees: c.assignees ?? [], dueDate: c.dueDate,
    checklist: (c.checklist ?? []).map((i) => ({ _id: i._id, text: i.text, completed: i.completed })),
    attachments: c.attachments, comments: c.comments, cover: c.cover,
    priority: c.priority, fractionalIndex: c.fractionalIndex, version: c.version,
  };
}

export function toColumn(col: ColumnResponse): Column {
  return {
    id: col._id, title: col.title, color: col.color,
    position: col.position, cards: (col.cards ?? []).map(toCard),
  };
}

export function toBoard(b: BoardResponse): Board {
  const roles = b.roles && typeof b.roles === "object"
    ? b.roles as Record<string, "viewer" | "editor" | "admin">
    : {};
  return {
    id: b._id, title: b.title, background: b.background, starred: b.starred,
    workspace: b.workspace, owner: b.owner, members: b.members ?? [],
    labels: b.labels ?? [], columns: (b.columns ?? []).map(toColumn), roles,
  };
}

// ── Shared mutation helper ────────────────────────────────────────
export type BoardSetter  = React.Dispatch<React.SetStateAction<Board | null>>;
export type BoardsSetter = React.Dispatch<React.SetStateAction<Board[]>>;

export function applyBoardMutation(
  setActive: BoardSetter,
  setBoards: BoardsSetter,
  mutate: (cols: Column[]) => Column[]
) {
  setActive((prev) => {
    if (!prev) return prev;
    const updated = { ...prev, columns: mutate([...prev.columns]) };
    setBoards((bs) => bs.map((b) => (b.id === updated.id ? updated : b)));
    return updated;
  });
}
