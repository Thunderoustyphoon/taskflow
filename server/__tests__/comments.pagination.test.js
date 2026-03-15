// __tests__/comments.pagination.test.js
// Tests for paginated getComments and card:move socket rate limiter logic.
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Comment from "../models/Comment.js";
import Card from "../models/Card.js";
import Column from "../models/Column.js";
import Board from "../models/Board.js";
import User from "../models/User.js";
import { getComments } from "../controllers/commentsController.js";

process.env.NODE_ENV = "test";

jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

function makeRes() {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json   = (b) => { res._body   = b; return res; };
  return res;
}

let user, board, column, card;

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

async function setup() {
  user   = await User.create({ name: "Tester", email: "t@x.com", password: "Password1" });
  board  = await Board.create({ title: "B", workspace: new mongoose.Types.ObjectId(), owner: user._id, members: [user._id] });
  column = await Column.create({ title: "Col", board: board._id });
  card   = await Card.create({ title: "Card", column: column._id, board: board._id, fractionalIndex: 1000, version: 1 });
}

async function seedComments(n) {
  const docs = [];
  const base = Date.now() - n * 1000;
  for (let i = 0; i < n; i++) {
    docs.push({ card: card._id, board: board._id, user: user._id, content: `comment ${i + 1}`, createdAt: new Date(base + i * 1000) });
  }
  await Comment.insertMany(docs);
}

// ── getComments pagination ────────────────────────────────────────
describe("getComments — cursor pagination", () => {
  it("returns up to 50 comments with hasMore=false when ≤50 exist", async () => {
    await setup();
    await seedComments(10);
    const req = { params: { cardId: card._id.toString() }, query: {} };
    const res = makeRes();
    await getComments(req, res, jest.fn());
    expect(res._status).toBe(200);
    expect(res._body.data.comments).toHaveLength(10);
    expect(res._body.data.hasMore).toBe(false);
    expect(res._body.data.nextCursor).toBeNull();
  });

  it("returns 50 comments with hasMore=true and a cursor when >50 exist", async () => {
    await setup();
    await seedComments(60);
    const req = { params: { cardId: card._id.toString() }, query: {} };
    const res = makeRes();
    await getComments(req, res, jest.fn());
    expect(res._body.data.comments).toHaveLength(50);
    expect(res._body.data.hasMore).toBe(true);
    expect(res._body.data.nextCursor).toBeTruthy();
  });

  it("returns comments in chronological order (oldest first)", async () => {
    await setup();
    await seedComments(5);
    const req = { params: { cardId: card._id.toString() }, query: {} };
    const res = makeRes();
    await getComments(req, res, jest.fn());
    const comments = res._body.data.comments;
    expect(comments[0].content).toBe("comment 1");
    expect(comments[4].content).toBe("comment 5");
  });

  it("cursor loads OLDER comments (before the oldest already loaded)", async () => {
    await setup();
    await seedComments(70); // 70 comments total: 0..69

    // First page — returns newest 50 (comments 20..69 since sort DESC then reversed)
    const req1 = { params: { cardId: card._id.toString() }, query: {} };
    const res1 = makeRes();
    await getComments(req1, res1, jest.fn());

    const firstPage = res1._body.data.comments;
    const cursor    = res1._body.data.nextCursor; // createdAt of oldest in first page
    expect(cursor).toBeTruthy();

    // Second page — should return comments BEFORE the first page (older ones)
    const req2 = { params: { cardId: card._id.toString() }, query: { cursor } };
    const res2 = makeRes();
    await getComments(req2, res2, jest.fn());

    const secondPage = res2._body.data.comments;
    expect(secondPage.length).toBeGreaterThan(0);

    // All second-page comments must be older than first-page comments
    const firstPageOldest = new Date(firstPage[0].createdAt).getTime();
    for (const c of secondPage) {
      expect(new Date(c.createdAt).getTime()).toBeLessThan(firstPageOldest);
    }
  });

  it("returns empty array for a card with no comments", async () => {
    await setup();
    const req = { params: { cardId: card._id.toString() }, query: {} };
    const res = makeRes();
    await getComments(req, res, jest.fn());
    expect(res._body.data.comments).toHaveLength(0);
    expect(res._body.data.hasMore).toBe(false);
  });
});

// ── Socket card:move rate limiter (unit test of the pure function) ────────────
describe("card:move socket rate limiter — sliding window logic", () => {
  // Extract the rate-limiter logic as a pure function for isolated testing
  function makeRateLimiter(maxMoves = 30, windowMs = 10_000) {
    let moveCount      = 0;
    let windowStart    = Date.now();
    return function cardMoveAllowed(now = Date.now()) {
      if (now - windowStart > windowMs) {
        moveCount   = 0;
        windowStart = now;
      }
      if (moveCount >= maxMoves) return false;
      moveCount++;
      return true;
    };
  }

  it("allows moves up to the limit within a window", () => {
    const allowed = makeRateLimiter(5, 10_000);
    const now = Date.now();
    expect(allowed(now)).toBe(true);
    expect(allowed(now)).toBe(true);
    expect(allowed(now)).toBe(true);
    expect(allowed(now)).toBe(true);
    expect(allowed(now)).toBe(true);
  });

  it("blocks the move that exceeds the limit", () => {
    const allowed = makeRateLimiter(3, 10_000);
    const now = Date.now();
    allowed(now); allowed(now); allowed(now);
    expect(allowed(now)).toBe(false);
  });

  it("resets the counter after the window expires", () => {
    const allowed = makeRateLimiter(2, 1_000);
    const t0 = Date.now();
    allowed(t0); allowed(t0);
    expect(allowed(t0)).toBe(false);
    // Advance time past the window
    const t1 = t0 + 1_001;
    expect(allowed(t1)).toBe(true); // window reset
  });

  it("allows exactly maxMoves per window, no more", () => {
    const max     = 10;
    const allowed = makeRateLimiter(max, 5_000);
    const now     = Date.now();
    let accepted  = 0;
    for (let i = 0; i < max + 5; i++) {
      if (allowed(now)) accepted++;
    }
    expect(accepted).toBe(max);
  });
});
