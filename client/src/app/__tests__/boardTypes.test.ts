// src/app/__tests__/boardTypes.test.ts
// Tests for type converters and the applyBoardMutation helper.
// Pure functions — no React, no DOM, no mocks needed.
import { describe, it, expect } from 'vitest';
import { toCard, toColumn, toBoard, applyBoardMutation } from '../context/boardTypes';
import type { CardResponse, ColumnResponse, BoardResponse } from '../services/api';

// ── Fixtures ──────────────────────────────────────────────────────
const cardResponse: CardResponse = {
  _id: 'card1', title: 'Do thing', description: 'details',
  column: 'col1', board: 'board1',
  labels: [{ name: 'Bug', color: '#ef4444' }],
  assignees: [{ _id: 'u1', name: 'Alice', initials: 'A', color: '#6366f1', online: true }],
  dueDate: '2025-12-31',
  checklist: [{ _id: 'ci1', text: 'step 1', completed: false }],
  attachments: 2, comments: 3, cover: 'https://img.example.com/c.jpg',
  priority: 'high', fractionalIndex: 1000, version: 4,
  createdAt: '2024-01-01', updatedAt: '2024-01-02',
};

const columnResponse: ColumnResponse = {
  _id: 'col1', title: 'Todo', board: 'board1',
  cards: [cardResponse], color: '#6b7280', position: 0,
  createdAt: '2024-01-01', updatedAt: '2024-01-02',
};

const boardResponse: BoardResponse = {
  _id: 'board1', title: 'Sprint 1', background: 'https://bg.example.com/1.jpg',
  starred: false, workspace: 'ws1', owner: 'u1',
  members: [{ _id: 'u1', name: 'Alice', initials: 'A', color: '#6366f1', online: true }],
  columns: [columnResponse],
  labels: [{ name: 'Bug', color: '#ef4444' }],
  roles: { u1: 'admin' },
  createdAt: '2024-01-01', updatedAt: '2024-01-02',
};

// ── toCard ────────────────────────────────────────────────────────
describe('toCard', () => {
  it('maps _id to id', () => {
    expect(toCard(cardResponse).id).toBe('card1');
  });

  it('preserves all scalar fields', () => {
    const card = toCard(cardResponse);
    expect(card.title).toBe('Do thing');
    expect(card.description).toBe('details');
    expect(card.priority).toBe('high');
    expect(card.fractionalIndex).toBe(1000);
    expect(card.version).toBe(4);
    expect(card.cover).toBe('https://img.example.com/c.jpg');
    expect(card.attachments).toBe(2);
    expect(card.comments).toBe(3);
  });

  it('maps checklist items with _id, text, completed', () => {
    const card = toCard(cardResponse);
    expect(card.checklist).toHaveLength(1);
    expect(card.checklist![0]).toEqual({ _id: 'ci1', text: 'step 1', completed: false });
  });

  it('defaults labels and assignees to empty arrays when absent', () => {
    const minimal = { ...cardResponse, labels: undefined as any, assignees: undefined as any };
    const card = toCard(minimal);
    expect(card.labels).toEqual([]);
    expect(card.assignees).toEqual([]);
  });
});

// ── toColumn ──────────────────────────────────────────────────────
describe('toColumn', () => {
  it('maps _id to id and converts nested cards', () => {
    const col = toColumn(columnResponse);
    expect(col.id).toBe('col1');
    expect(col.title).toBe('Todo');
    expect(col.cards).toHaveLength(1);
    expect(col.cards[0].id).toBe('card1');
  });

  it('defaults cards to empty array when absent', () => {
    const col = toColumn({ ...columnResponse, cards: undefined as any });
    expect(col.cards).toEqual([]);
  });
});

// ── toBoard ───────────────────────────────────────────────────────
describe('toBoard', () => {
  it('maps _id to id and converts nested columns', () => {
    const board = toBoard(boardResponse);
    expect(board.id).toBe('board1');
    expect(board.columns).toHaveLength(1);
    expect(board.columns[0].cards[0].id).toBe('card1');
  });

  it('defaults roles to empty object when absent', () => {
    const board = toBoard({ ...boardResponse, roles: undefined });
    expect(board.roles).toEqual({});
  });

  it('preserves roles when present', () => {
    const board = toBoard(boardResponse);
    expect(board.roles?.u1).toBe('admin');
  });
});

// ── applyBoardMutation ────────────────────────────────────────────
describe('applyBoardMutation', () => {
  function makeBoard(cards: { id: string; title: string }[]): import('../context/boardTypes').Board {
    return {
      id: 'board1', title: 'B', background: '', starred: false,
      workspace: 'ws1', owner: 'u1', members: [], labels: [],
      columns: [{
        id: 'col1', title: 'Col', cards: cards.map((c) => ({
          ...c, labels: [], assignees: [], priority: 'medium' as const,
          fractionalIndex: 1000, version: 1,
        })),
      }],
    };
  }

  it('mutates active board and syncs boards list', () => {
    const initial = makeBoard([{ id: 'c1', title: 'Card 1' }]);
    let active = initial as typeof initial | null;
    let boards = [initial];

    const setActive = (fn: any) => { active = typeof fn === 'function' ? fn(active) : fn; };
    const setBoards = (fn: any) => { boards = typeof fn === 'function' ? fn(boards) : fn; };

    applyBoardMutation(setActive as any, setBoards as any, (cols) =>
      cols.map((col) => ({
        ...col,
        cards: col.cards.map((c) => c.id === 'c1' ? { ...c, title: 'Updated' } : c),
      }))
    );

    expect(active!.columns[0].cards[0].title).toBe('Updated');
    expect(boards[0].columns[0].cards[0].title).toBe('Updated');
  });

  it('is a no-op when active board is null', () => {
    let active: import('../context/boardTypes').Board | null = null;
    let boards: import('../context/boardTypes').Board[] = [];
    const setActive = (fn: any) => { active = typeof fn === 'function' ? fn(active) : fn; };
    const setBoards = (fn: any) => { boards = typeof fn === 'function' ? fn(boards) : fn; };

    applyBoardMutation(setActive as any, setBoards as any, (cols) => cols);
    expect(active).toBeNull();
    expect(boards).toEqual([]);
  });
});
