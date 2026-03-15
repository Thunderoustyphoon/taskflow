// __tests__/workspace.limits.test.js
// Tests for: workspace count limit, searchUsers $text, assignee board membership
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Workspace from "../models/Workspace.js";
import Board from "../models/Board.js";
import User from "../models/User.js";
import Card from "../models/Card.js";
import Column from "../models/Column.js";
import { createWorkspace } from "../controllers/workspaceController.js";
import { updateCard } from "../controllers/cardController.js";

process.env.NODE_ENV = "test";
process.env.MAX_WORKSPACES_PER_USER = "3"; // low limit for easy testing

jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), fatal: jest.fn() },
}));

function makeRes() {
  const res = {
    _status: 200, _body: null,
    status(c) { this._status = c; return this; },
    json(b) { this._body = b; return this; },
  };
  return res;
}

let owner;

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// ── Workspace limit ───────────────────────────────────────────────
describe("createWorkspace — per-user limit", () => {
  it("allows creation when under the limit", async () => {
    owner = await User.create({ name: "Alice", email: "alice@x.com", password: "Password1" });
    const req = { body: { name: "WS 1", icon: "" }, user: { _id: owner._id } };
    const res = makeRes();
    await createWorkspace(req, res, jest.fn());
    expect(res._status).toBe(201);
    expect(res._body.data.workspace.name).toBe("WS 1");
  });

  it("rejects creation when at the limit (MAX=3)", async () => {
    owner = await User.create({ name: "Bob", email: "bob@x.com", password: "Password1" });
    // Seed 3 workspaces directly
    await Workspace.insertMany([
      { name: "WS A", owner: owner._id, members: [owner._id] },
      { name: "WS B", owner: owner._id, members: [owner._id] },
      { name: "WS C", owner: owner._id, members: [owner._id] },
    ]);

    const req = { body: { name: "WS D", icon: "" }, user: { _id: owner._id } };
    const res = makeRes();
    const next = jest.fn();
    await createWorkspace(req, res, next);

    expect(next).toHaveBeenCalled();
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(400);
    expect(err.message).toMatch(/maximum.*3/i);
  });

  it("counts workspaces where user is a member, not just owner", async () => {
    owner = await User.create({ name: "Carol", email: "carol@x.com", password: "Password1" });
    const otherOwner = await User.create({ name: "Dave", email: "dave@x.com", password: "Password1" });

    // 2 owned + 1 as member = 3 total
    await Workspace.insertMany([
      { name: "WS 1", owner: owner._id, members: [owner._id] },
      { name: "WS 2", owner: owner._id, members: [owner._id] },
      { name: "WS 3 (member)", owner: otherOwner._id, members: [otherOwner._id, owner._id] },
    ]);

    const req = { body: { name: "WS 4", icon: "" }, user: { _id: owner._id } };
    const res = makeRes();
    const next = jest.fn();
    await createWorkspace(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });
});

// ── Assignee board membership validation ─────────────────────────
describe("updateCard — assignee board membership check", () => {
  let board, column, card, memberUser, nonMemberUser;

  async function setupBoard() {
    memberUser = await User.create({ name: "Member", email: "member@x.com", password: "Password1" });
    nonMemberUser = await User.create({ name: "Outsider", email: "outsider@x.com", password: "Password1" });

    board = await Board.create({
      title: "Test Board",
      workspace: new mongoose.Types.ObjectId(),
      owner: memberUser._id,
      members: [memberUser._id],
      roles: new Map([[memberUser._id.toString(), "admin"]]),
    });

    column = await Column.create({ title: "Todo", board: board._id });
    card = await Card.create({
      title: "Test Card",
      column: column._id,
      board: board._id,
      fractionalIndex: 1000,
      version: 1,
    });
  }

  it("allows assigning a board member", async () => {
    await setupBoard();
    const req = {
      params: { cardId: card._id.toString() },
      body: { assignees: [memberUser._id.toString()] },
      board,
      user: { _id: memberUser._id },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await updateCard(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res._status).toBe(200);
  });

  it("rejects assigning a non-board-member (the critical fix)", async () => {
    await setupBoard();
    const req = {
      params: { cardId: card._id.toString() },
      body: { assignees: [nonMemberUser._id.toString()] },
      board,
      user: { _id: memberUser._id },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await updateCard(req, res, next);
    expect(next).toHaveBeenCalled();
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(422);
    expect(err.message).toMatch(/not members/i);
  });

  it("allows an empty assignees array (unassign all)", async () => {
    await setupBoard();
    const req = {
      params: { cardId: card._id.toString() },
      body: { assignees: [] },
      board,
      user: { _id: memberUser._id },
      io: null,
    };
    const res = makeRes();
    const next = jest.fn();
    await updateCard(req, res, next);
    // Empty array skips validation — no error
    expect(next).not.toHaveBeenCalled();
    expect(res._status).toBe(200);
  });
});
