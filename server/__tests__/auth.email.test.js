// __tests__/auth.email.test.js
// Tests for: register sends verification token, verifyEmail, resendVerification,
//            forgotPassword, resetPassword — the complete email auth flows.
import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from "@jest/globals";
import crypto from "crypto";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import User from "../models/User.js";
import {
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
} from "../controllers/authController.js";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET  = "test-access-secret-that-is-long-enough-32chars";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-that-is-long-enough-32ch";
process.env.JWT_ACCESS_EXPIRY  = "15m";
process.env.JWT_REFRESH_EXPIRY = "7d";
process.env.APP_URL            = "http://localhost:5173";

// Silence email sends in tests
jest.mock("../config/email.js", () => ({
  sendEmail:           jest.fn().mockResolvedValue(undefined),
  verificationEmail:   jest.fn().mockReturnValue({ subject: "verify", text: "link", html: "<a>" }),
  passwordResetEmail:  jest.fn().mockReturnValue({ subject: "reset",  text: "link", html: "<a>" }),
}));

jest.mock("../config/logger.js", () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn(), fatal: jest.fn() },
}));

function makeRes() {
  const res = { _status: 200, _body: null };
  res.status = (c) => { res._status = c; return res; };
  res.json   = (b) => { res._body   = b; return res; };
  return res;
}

// ── Helpers ───────────────────────────────────────────────────────
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createUnverifiedUser(email = "test@example.com") {
  const token = crypto.randomBytes(32).toString("hex");
  const user = await User.create({ name: "Test User", email, password: "Password1" });
  user.emailVerified        = false;
  user.verificationToken    = hashToken(token);
  user.verificationTokenExp = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save({ validateBeforeSave: false });
  return { user, token };
}

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

// ── verifyEmail ───────────────────────────────────────────────────
describe("verifyEmail", () => {
  it("marks emailVerified=true and clears the token on valid token", async () => {
    const { user, token } = await createUnverifiedUser();

    const req = { body: { token }, user: { _id: user._id } };
    const res = makeRes();
    await verifyEmail(req, res, jest.fn());

    expect(res._status).toBe(200);

    const updated = await User.findById(user._id).select("+verificationToken +verificationTokenExp");
    expect(updated.emailVerified).toBe(true);
    expect(updated.verificationToken).toBeUndefined();
    expect(updated.verificationTokenExp).toBeUndefined();
  });

  it("rejects a missing token", async () => {
    const req  = { body: {} };
    const res  = makeRes();
    const next = jest.fn();
    await verifyEmail(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });

  it("rejects a token that does not match any user", async () => {
    const req  = { body: { token: "a".repeat(64) } };
    const res  = makeRes();
    const next = jest.fn();
    await verifyEmail(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });

  it("rejects an expired token", async () => {
    const token = crypto.randomBytes(32).toString("hex");
    const user  = await User.create({ name: "Exp User", email: "exp@x.com", password: "Password1" });
    user.emailVerified        = false;
    user.verificationToken    = hashToken(token);
    user.verificationTokenExp = new Date(Date.now() - 1000); // already expired
    await user.save({ validateBeforeSave: false });

    const req  = { body: { token } };
    const res  = makeRes();
    const next = jest.fn();
    await verifyEmail(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);

    // User should still be unverified
    const unchanged = await User.findById(user._id);
    expect(unchanged.emailVerified).toBe(false);
  });
});

// ── resendVerification ────────────────────────────────────────────
describe("resendVerification", () => {
  it("generates a new token and returns 200 for unverified user", async () => {
    const { user, token: oldToken } = await createUnverifiedUser("resend@x.com");
    const oldHash = hashToken(oldToken);

    const req = { user: { _id: user._id } };
    const res = makeRes();
    await resendVerification(req, res, jest.fn());

    expect(res._status).toBe(200);

    const updated = await User.findById(user._id).select("+verificationToken +verificationTokenExp");
    // New token hash should be different from the old one
    expect(updated.verificationToken).not.toBe(oldHash);
    expect(updated.verificationTokenExp > new Date()).toBe(true);
  });

  it("rejects if email is already verified", async () => {
    const user = await User.create({ name: "Verified", email: "v@x.com", password: "Password1" });
    user.emailVerified = true;
    await user.save({ validateBeforeSave: false });

    const req  = { user: { _id: user._id } };
    const res  = makeRes();
    const next = jest.fn();
    await resendVerification(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });
});

// ── forgotPassword ────────────────────────────────────────────────
describe("forgotPassword", () => {
  it("sets a reset token and returns 200 for a registered email", async () => {
    await User.create({ name: "Alice", email: "alice@x.com", password: "Password1" });

    const req = { body: { email: "alice@x.com" } };
    const res = makeRes();
    await forgotPassword(req, res, jest.fn());

    expect(res._status).toBe(200);

    const user = await User.findOne({ email: "alice@x.com" }).select("+passwordResetToken +passwordResetTokenExp");
    expect(user.passwordResetToken).toBeTruthy();
    expect(user.passwordResetTokenExp > new Date()).toBe(true);
  });

  it("returns 200 even for an unregistered email (no user enumeration)", async () => {
    const req = { body: { email: "nobody@x.com" } };
    const res = makeRes();
    await forgotPassword(req, res, jest.fn());
    // Must not throw, must return 200
    expect(res._status).toBe(200);
  });

  it("response message does not differ between registered and unregistered", async () => {
    await User.create({ name: "Bob", email: "bob@x.com", password: "Password1" });

    const res1 = makeRes();
    await forgotPassword({ body: { email: "bob@x.com" } }, res1, jest.fn());

    const res2 = makeRes();
    await forgotPassword({ body: { email: "nobody@x.com" } }, res2, jest.fn());

    expect(res1._body.message).toBe(res2._body.message);
  });
});

// ── resetPassword ─────────────────────────────────────────────────
describe("resetPassword", () => {
  async function createUserWithResetToken() {
    const token = crypto.randomBytes(32).toString("hex");
    const user  = await User.create({ name: "Carol", email: "carol@x.com", password: "OldPass1" });
    user.passwordResetToken    = hashToken(token);
    user.passwordResetTokenExp = new Date(Date.now() + 60 * 60 * 1000);
    user.refreshTokens         = ["session1", "session2"]; // simulate active sessions
    await user.save({ validateBeforeSave: false });
    return { user, token };
  }

  it("updates the password and clears all refresh tokens on valid token", async () => {
    const { user, token } = await createUserWithResetToken();

    const req  = { body: { token, password: "NewPass1" } };
    const res  = makeRes();
    await resetPassword(req, res, jest.fn());

    expect(res._status).toBe(200);

    const updated = await User.findById(user._id)
      .select("+password +refreshTokens +passwordResetToken +passwordResetTokenExp");

    // Password must have changed (and be hashed)
    expect(updated.password).not.toBe("OldPass1");
    expect(updated.password).toMatch(/^\$2[ab]\$/);

    // All sessions invalidated
    expect(updated.refreshTokens).toHaveLength(0);

    // Reset token cleared
    expect(updated.passwordResetToken).toBeUndefined();
    expect(updated.passwordResetTokenExp).toBeUndefined();
  });

  it("rejects a missing token", async () => {
    const req  = { body: { password: "NewPass1" } };
    const res  = makeRes();
    const next = jest.fn();
    await resetPassword(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });

  it("rejects an expired reset token", async () => {
    const token = crypto.randomBytes(32).toString("hex");
    const user  = await User.create({ name: "Dave", email: "dave@x.com", password: "Password1" });
    user.passwordResetToken    = hashToken(token);
    user.passwordResetTokenExp = new Date(Date.now() - 1000); // expired
    await user.save({ validateBeforeSave: false });

    const req  = { body: { token, password: "NewPass99" } };
    const res  = makeRes();
    const next = jest.fn();
    await resetPassword(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);

    // Password should be unchanged
    const unchanged = await User.findById(user._id).select("+password");
    const bcrypt     = await import("bcryptjs");
    expect(await bcrypt.compare("Password1", unchanged.password)).toBe(true);
  });

  it("rejects when token and password are both missing", async () => {
    const req  = { body: {} };
    const res  = makeRes();
    const next = jest.fn();
    await resetPassword(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(next.mock.calls[0][0].statusCode).toBe(400);
  });
});
