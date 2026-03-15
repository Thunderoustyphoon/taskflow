// __tests__/column.reorder.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Board from "../models/Board.js";
import Column from "../models/Column.js";
import { reorderColumns } from "../controllers/columnController.js";

process.env.NODE_ENV = "test";
process.env.MAX_COLUMNS_PER_BOARD = "20";

jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), fatal: jest.fn() },
}));

function makeRes() {
  const res = { _status: 200, _body: null, status(c) { this._status = c; return this; }, json(b) { this._body = b; return this; } };
  return res;
}

let board, cols, owner;

async function setup() {
  owner = new mongoose.Types.ObjectId();
  board = await Board.create({
    title: "Test", workspace: new mongoose.Types.ObjectId(),
    owner, members: [owner],
    roles: new Map([[owner.toString(), "admin"]]),
  });

  const created = await Column.insertMany([
    { title: "Col A", board: board._id, position: 0 },
    { title: "Col B", board: board._id, position: 1 },
    { title: "Col C", board: board._id, position: 2 },
  ]);
  cols = created;
  board.columns = cols.map((c) => c._id);
  await board.save();
}

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

describe("reorderColumns", () => {
  it("reorders columns and updates both Column.position and Board.columns atomically", async () => {
    await setup();
    // Move Col A (index 0) to the end: new order = B, C, A
    const newOrder = [
      { id: cols[1]._id.toString(), position: 0 },
      { id: cols[2]._id.toString(), position: 1 },
      { id: cols[0]._id.toString(), position: 2 },
    ];

    const req = {
      params: { boardId: board._id.toString() },
      body: { columnOrder: newOrder },
      board: await Board.findById(board._id),
      user: { _id: owner },
      io: null,
    };
    const res = makeRes();
    await reorderColumns(req, res, jest.fn());

    expect(res._status).toBe(200);

    // Verify Column documents were updated
    const [colA, colB, colC] = await Promise.all(cols.map((c) => Column.findById(c._id)));
    expect(colB.position).toBe(0);
    expect(colC.position).toBe(1);
    expect(colA.position).toBe(2);

    // Verify Board.columns order was also updated (atomic with bulkWrite)
    const updatedBoard = await Board.findById(board._id);
    expect(updatedBoard.columns[0].toString()).toBe(cols[1]._id.toString());
    expect(updatedBoard.columns[1].toString()).toBe(cols[2]._id.toString());
    expect(updatedBoard.columns[2].toString()).toBe(cols[0]._id.toString());
  });

  it("rejects a columnOrder that does not include all board columns", async () => {
    await setup();
    const partialOrder = [
      { id: cols[0]._id.toString(), position: 0 },
      { id: cols[1]._id.toString(), position: 1 },
      // missing cols[2]
    ];

    const req = {
      params: { boardId: board._id.toString() },
      body: { columnOrder: partialOrder },
      board: await Board.findById(board._id),
      user: { _id: owner },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await reorderColumns(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);

    // Board and columns should be unchanged
    const unchanged = await Board.findById(board._id);
    expect(unchanged.columns[0].toString()).toBe(cols[0]._id.toString());
  });

  it("rejects a columnOrder containing a foreign column id", async () => {
    await setup();
    const fakeId = new mongoose.Types.ObjectId().toString();
    const bogusOrder = [
      { id: cols[0]._id.toString(), position: 0 },
      { id: cols[1]._id.toString(), position: 1 },
      { id: fakeId, position: 2 }, // not in this board
    ];

    const req = {
      params: { boardId: board._id.toString() },
      body: { columnOrder: bogusOrder },
      board: await Board.findById(board._id),
      user: { _id: owner },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await reorderColumns(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });

  it("rejects viewers from reordering columns", async () => {
    await setup();
    const viewerId = new mongoose.Types.ObjectId();
    // Add viewer to the board
    board.members.push(viewerId);
    board.roles.set(viewerId.toString(), "viewer");
    await board.save();

    const newOrder = cols.map((c, i) => ({ id: c._id.toString(), position: i }));
    const req = {
      params: { boardId: board._id.toString() },
      body: { columnOrder: newOrder },
      board: await Board.findById(board._id),
      user: { _id: viewerId },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await reorderColumns(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });
});
