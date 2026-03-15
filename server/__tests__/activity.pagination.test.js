// __tests__/activity.pagination.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Activity from "../models/Activity.js";
import { getBoardActivities, getCardActivities } from "../controllers/activityController.js";

process.env.NODE_ENV = "test";
process.env.MAX_ACTIVITY_LIMIT = "200";

jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), fatal: jest.fn() },
}));

function makeReq(params = {}, query = {}) {
  return { params, query, user: { _id: new mongoose.Types.ObjectId() } };
}

function makeRes() {
  const res = { _body: null, json(b) { this._body = b; return this; } };
  return res;
}

let boardId, cardId, userId;

async function seedActivities(count, overrides = {}) {
  const docs = Array.from({ length: count }, (_, i) => ({
    board: boardId,
    card: cardId,
    user: userId,
    type: "update",
    action: `action ${i + 1}`,
    ...overrides,
  }));
  await Activity.insertMany(docs);
}

beforeAll(async () => {
  await connectTestDB();
  boardId = new mongoose.Types.ObjectId();
  cardId = new mongoose.Types.ObjectId();
  userId = new mongoose.Types.ObjectId();
});

afterEach(clearTestDB);
afterAll(disconnectTestDB);

describe("getBoardActivities — cursor pagination", () => {
  it("returns first page with hasMore=false when total ≤ limit", async () => {
    await seedActivities(5);
    const req = makeReq({ boardId: boardId.toString() }, { limit: "10" });
    const res = makeRes();
    await getBoardActivities(req, res, jest.fn());

    expect(res._body.data.activities).toHaveLength(5);
    expect(res._body.data.hasMore).toBe(false);
    expect(res._body.data.nextCursor).toBeNull();
  });

  it("returns first page with hasMore=true when total > limit", async () => {
    await seedActivities(15);
    const req = makeReq({ boardId: boardId.toString() }, { limit: "10" });
    const res = makeRes();
    await getBoardActivities(req, res, jest.fn());

    expect(res._body.data.activities).toHaveLength(10);
    expect(res._body.data.hasMore).toBe(true);
    expect(res._body.data.nextCursor).toBeTruthy();
  });

  it("returns correct second page using cursor", async () => {
    await seedActivities(15);

    // Page 1
    const req1 = makeReq({ boardId: boardId.toString() }, { limit: "10" });
    const res1 = makeRes();
    await getBoardActivities(req1, res1, jest.fn());
    const { nextCursor, activities: page1 } = res1._body.data;

    // Page 2
    const req2 = makeReq({ boardId: boardId.toString() }, { limit: "10", cursor: nextCursor });
    const res2 = makeRes();
    await getBoardActivities(req2, res2, jest.fn());
    const { activities: page2, hasMore } = res2._body.data;

    expect(page2).toHaveLength(5);
    expect(hasMore).toBe(false);

    // No overlap between pages
    const ids1 = new Set(page1.map((a) => a._id.toString()));
    page2.forEach((a) => expect(ids1.has(a._id.toString())).toBe(false));
  });

  it("across two pages, all 15 activities are returned exactly once", async () => {
    await seedActivities(15);

    const req1 = makeReq({ boardId: boardId.toString() }, { limit: "10" });
    const res1 = makeRes();
    await getBoardActivities(req1, res1, jest.fn());

    const req2 = makeReq(
      { boardId: boardId.toString() },
      { limit: "10", cursor: res1._body.data.nextCursor }
    );
    const res2 = makeRes();
    await getBoardActivities(req2, res2, jest.fn());

    const all = [...res1._body.data.activities, ...res2._body.data.activities];
    const uniqueIds = new Set(all.map((a) => a._id.toString()));
    expect(uniqueIds.size).toBe(15);
  });

  it("returns empty array for board with no activities", async () => {
    const req = makeReq({ boardId: new mongoose.Types.ObjectId().toString() }, {});
    const res = makeRes();
    await getBoardActivities(req, res, jest.fn());

    expect(res._body.data.activities).toHaveLength(0);
    expect(res._body.data.hasMore).toBe(false);
    expect(res._body.data.nextCursor).toBeNull();
  });

  it("ignores an invalid cursor and returns first page", async () => {
    await seedActivities(5);
    const req = makeReq({ boardId: boardId.toString() }, { limit: "10", cursor: "not-an-objectid" });
    const res = makeRes();
    await getBoardActivities(req, res, jest.fn());

    // Invalid cursor is silently ignored — treated as first page
    expect(res._body.data.activities).toHaveLength(5);
  });
});

describe("getCardActivities — cursor pagination", () => {
  it("returns paginated card activities", async () => {
    await seedActivities(12);

    const req = makeReq({ cardId: cardId.toString() }, { limit: "5" });
    const res = makeRes();
    await getCardActivities(req, res, jest.fn());

    expect(res._body.data.activities).toHaveLength(5);
    expect(res._body.data.hasMore).toBe(true);
  });
});
