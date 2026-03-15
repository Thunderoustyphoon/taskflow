// __tests__/auth.middleware.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import jwt from "jsonwebtoken";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import User from "../models/User.js";
import { protect, generateAccessToken, generateRefreshToken } from "../middleware/auth.js";

// Minimal env shim so auth.js doesn't blow up on import
process.env.JWT_ACCESS_SECRET = "test-access-secret-that-is-long-enough-32chars";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-that-is-long-enough-32ch";
process.env.JWT_ACCESS_EXPIRY = "15m";
process.env.JWT_REFRESH_EXPIRY = "7d";
process.env.NODE_ENV = "test";

// Helper: build a minimal Express-like req/res/next triple
function makeReqRes(overrides = {}) {
  const req = {
    headers: {},
    cookies: {},
    ...overrides,
  };
  const res = {
    _status: null,
    _body: null,
    status(code) { this._status = code; return this; },
    json(body) { this._body = body; return this; },
  };
  const next = jest.fn();
  return { req, res, next };
}

let testUser;

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

async function createUser() {
  return User.create({
    name: "Test User",
    email: "test@example.com",
    password: "Password1",
  });
}

describe("protect middleware", () => {
  it("rejects requests with no token", async () => {
    const { req, res, next } = makeReqRes();
    await protect(req, res, next);
    expect(res._status).toBe(401);
    expect(res._body.message).toBe("Not authenticated");
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects requests with a malformed Bearer token", async () => {
    const { req, res, next } = makeReqRes({
      headers: { authorization: "Bearer not.a.real.token" },
    });
    await protect(req, res, next);
    expect(res._status).toBe(401);
    expect(res._body.message).toBe("Invalid token");
  });

  it("rejects expired tokens with TOKEN_EXPIRED code", async () => {
    const user = await createUser();
    const expired = jwt.sign(
      { sub: user._id.toString() },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: -1 } // already expired
    );
    const { req, res, next } = makeReqRes({
      headers: { authorization: `Bearer ${expired}` },
    });
    await protect(req, res, next);
    expect(res._status).toBe(401);
    expect(res._body.code).toBe("TOKEN_EXPIRED");
  });

  it("attaches user to req and calls next for a valid token", async () => {
    const user = await createUser();
    const token = generateAccessToken(user._id.toString());
    const { req, res, next } = makeReqRes({
      headers: { authorization: `Bearer ${token}` },
    });
    await protect(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toBeDefined();
    expect(req.user._id.toString()).toBe(user._id.toString());
    expect(req.user.email).toBe("test@example.com");
  });

  it("reads token from cookie when no Authorization header present", async () => {
    const user = await createUser();
    const token = generateAccessToken(user._id.toString());
    const { req, res, next } = makeReqRes({
      cookies: { accessToken: token },
    });
    await protect(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user._id.toString()).toBe(user._id.toString());
  });

  it("returns 401 when token is valid but user no longer exists", async () => {
    const fakeId = "60f1b2b3c4d5e6f7a8b9c0d1"; // valid ObjectId, no user
    const token = generateAccessToken(fakeId);
    const { req, res, next } = makeReqRes({
      headers: { authorization: `Bearer ${token}` },
    });
    await protect(req, res, next);
    expect(res._status).toBe(401);
    expect(res._body.message).toBe("User no longer exists");
  });

  it("does not expose sensitive fields on req.user", async () => {
    const user = await createUser();
    const token = generateAccessToken(user._id.toString());
    const { req, res, next } = makeReqRes({
      headers: { authorization: `Bearer ${token}` },
    });
    await protect(req, res, next);
    expect(req.user.password).toBeUndefined();
    expect(req.user.refreshTokens).toBeUndefined();
    expect(req.user.loginAttempts).toBeUndefined();
    expect(req.user.lockUntil).toBeUndefined();
  });
});

describe("generateAccessToken / generateRefreshToken", () => {
  it("access token payload has correct sub", () => {
    const id = new (await import("mongoose")).default.Types.ObjectId().toString();
    const token = generateAccessToken(id);
    const decoded = jwt.decode(token);
    expect(decoded.sub).toBe(id);
  });

  it("access and refresh tokens use different secrets", () => {
    const id = "507f1f77bcf86cd799439011";
    const access = generateAccessToken(id);
    const refresh = generateRefreshToken(id);
    // Verifying the access token with the refresh secret should throw
    expect(() => jwt.verify(access, process.env.JWT_REFRESH_SECRET)).toThrow();
    expect(() => jwt.verify(refresh, process.env.JWT_ACCESS_SECRET)).toThrow();
  });
});
