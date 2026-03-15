// __tests__/board.members.test.js
// Integration-style tests for the addMember / removeMember admin guard fix.
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import mongoose from "mongoose";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import Board from "../models/Board.js";
import User from "../models/User.js";
import { addMember, removeMember } from "../controllers/boardController.js";

process.env.JWT_ACCESS_SECRET = "test-access-secret-that-is-long-enough-32chars";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-that-is-long-enough-32ch";
process.env.NODE_ENV = "test";

// Suppress logger noise in tests
jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), fatal: jest.fn() },
}));

function makeMockRes() {
  const res = {
    _status: 200,
    _body: null,
    status(code) { this._status = code; return this; },
    json(body) { this._body = body; return this; },
  };
  return res;
}

let owner, editor, viewer, stranger, board;

beforeAll(connectTestDB);

afterEach(clearTestDB);

afterAll(disconnectTestDB);

async function setupBoard() {
  [owner, editor, viewer, stranger] = await User.insertMany([
    { name: "Owner",   email: "owner@x.com",   password: "Password1" },
    { name: "Editor",  email: "editor@x.com",  password: "Password1" },
    { name: "Viewer",  email: "viewer@x.com",  password: "Password1" },
    { name: "Stranger",email: "stranger@x.com",password: "Password1" },
  ]);

  board = await Board.create({
    title: "Test Board",
    workspace: new mongoose.Types.ObjectId(),
    owner: owner._id,
    members: [owner._id, editor._id, viewer._id],
    roles: new Map([
      [owner._id.toString(),  "admin"],
      [editor._id.toString(), "editor"],
      [viewer._id.toString(), "viewer"],
    ]),
  });
}

describe("addMember — admin guard (CRITICAL FIX)", () => {
  it("allows a board admin to add a new member", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString() },
      body: { userId: stranger._id.toString(), role: "editor" },
      user: { _id: owner._id },
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await addMember(req, res, next);
    expect(res._status).toBe(200);
    expect(res._body.board.members.some((m) => m._id.toString() === stranger._id.toString())).toBe(true);
  });

  it("rejects an editor trying to add a member (was missing before fix)", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString() },
      body: { userId: stranger._id.toString(), role: "editor" },
      user: { _id: editor._id }, // editor, not admin
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await addMember(req, res, next);
    // Should propagate an ApiError via next() — not call res.json with 200
    expect(next).toHaveBeenCalled();
    const err = next.mock.calls[0][0];
    expect(err.statusCode).toBe(403);
  });

  it("rejects a viewer trying to add a member", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString() },
      body: { userId: stranger._id.toString(), role: "viewer" },
      user: { _id: viewer._id },
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await addMember(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });

  it("returns 409 when trying to add an existing member", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString() },
      body: { userId: editor._id.toString(), role: "editor" },
      user: { _id: owner._id },
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await addMember(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(409);
  });
});

describe("removeMember — admin guard (CRITICAL FIX)", () => {
  it("allows a board admin to remove a member", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString(), userId: viewer._id.toString() },
      user: { _id: owner._id },
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await removeMember(req, res, next);
    expect(res._status).toBe(200);
    expect(res._body.board.members.some((m) => m._id.toString() === viewer._id.toString())).toBe(false);
  });

  it("allows a member to remove themselves", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString(), userId: editor._id.toString() },
      user: { _id: editor._id }, // self-removal
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await removeMember(req, res, next);
    expect(res._status).toBe(200);
  });

  it("rejects an editor removing a different member (was missing before fix)", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString(), userId: viewer._id.toString() },
      user: { _id: editor._id }, // editor trying to remove viewer
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await removeMember(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });

  it("prevents removing the board owner", async () => {
    await setupBoard();
    const req = {
      params: { boardId: board._id.toString(), userId: owner._id.toString() },
      user: { _id: owner._id }, // even the owner can't remove themselves via this route
      io: null,
    };
    const res = makeMockRes();
    const next = jest.fn();
    await removeMember(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });
});
