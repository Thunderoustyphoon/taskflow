import User from "../models/User.js";
import { generateAccessToken, generateRefreshToken, setTokenCookies } from "../middleware/auth.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import env from "../config/env.js";
import logger from "../config/logger.js";
import { sendEmail, verificationEmail, passwordResetEmail } from "../config/email.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const MAX_REFRESH_TOKENS = env.MAX_REFRESH_TOKENS || 5;

// ── Helpers ───────────────────────────────────────────────────────
/** Generate a cryptographically random hex token */
function randomToken() {
  return crypto.randomBytes(32).toString("hex");
}
// NOTE: Token hashing uses User.hashToken() exclusively — a single SHA-256
// implementation on the model. Never define a second hashToken here.

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, "Email already registered");

  const user = await User.create({ name, email, password });

  // Generate verification token — hash before storing, send plain to user
  const token = randomToken();
  user.verificationToken    = User.hashToken(token);
  user.verificationTokenExp = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 h
  const accessToken  = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);
  user.refreshTokens = [User.hashToken(refreshToken)];
  user.online        = true;
  await user.save({ validateBeforeSave: false });

  // Fire-and-forget — don't block registration if email fails
  sendEmail({ to: email, ...verificationEmail(name, token) })
    .catch((err) => logger.error({ err, userId: user._id }, "Verification email failed"));

  setTokenCookies(res, accessToken, refreshToken);
  logger.info({ userId: user._id }, "User registered");
  return res.status(201).json(
    new ApiResponse(201, { user: user.toJSON(), accessToken }, "Registration successful. Check your email to verify your address.")
  );
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.body;
  if (!token) throw new ApiError(400, "Verification token is required");

  const hashed = User.hashToken(token);
  const user = await User.findOne({
    verificationToken:    hashed,
    verificationTokenExp: { $gt: new Date() },
  }).select("+verificationToken +verificationTokenExp");

  if (!user) throw new ApiError(400, "Invalid or expired verification token");

  user.emailVerified        = true;
  user.verificationToken    = undefined;
  user.verificationTokenExp = undefined;
  await user.save({ validateBeforeSave: false });

  logger.info({ userId: user._id }, "Email verified");
  return res.json(new ApiResponse(200, null, "Email verified successfully"));
});

export const resendVerification = asyncHandler(async (req, res) => {
  const fullUser = await User.findById(req.user._id)
    .select("+verificationToken +verificationTokenExp");
  if (!fullUser) throw new ApiError(404, "User not found");
  if (fullUser.emailVerified) throw new ApiError(400, "Email already verified");

  const token = randomToken();
  fullUser.verificationToken    = User.hashToken(token);
  fullUser.verificationTokenExp = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await fullUser.save({ validateBeforeSave: false });

  sendEmail({ to: fullUser.email, ...verificationEmail(fullUser.name, token) })
    .catch((err) => logger.error({ err, userId: fullUser._id }, "Resend verification failed"));

  return res.json(new ApiResponse(200, null, "Verification email sent"));
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email?.toLowerCase().trim() })
    .select("+passwordResetToken +passwordResetTokenExp");

  // Always 200 — never reveal whether an email is registered
  if (!user) {
    return res.json(new ApiResponse(200, null, "If that email is registered you will receive a reset link"));
  }

  const token = randomToken();
  user.passwordResetToken    = User.hashToken(token);
  user.passwordResetTokenExp = new Date(Date.now() + 60 * 60 * 1000); // 1 h
  await user.save({ validateBeforeSave: false });

  sendEmail({ to: user.email, ...passwordResetEmail(user.name, token) })
    .catch((err) => logger.error({ err, userId: user._id }, "Password reset email failed"));

  logger.info({ userId: user._id }, "Password reset requested");
  return res.json(new ApiResponse(200, null, "If that email is registered you will receive a reset link"));
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) throw new ApiError(400, "Token and new password are required");

  const hashed = User.hashToken(token);
  const user = await User.findOne({
    passwordResetToken:    hashed,
    passwordResetTokenExp: { $gt: new Date() },
  }).select("+password +passwordResetToken +passwordResetTokenExp +refreshTokens");

  if (!user) throw new ApiError(400, "Invalid or expired reset token");

  user.password              = password; // pre-save hook hashes it
  user.passwordResetToken    = undefined;
  user.passwordResetTokenExp = undefined;
  user.refreshTokens         = []; // invalidate all sessions
  await user.save();

  logger.info({ userId: user._id }, "Password reset — all sessions invalidated");
  return res.json(new ApiResponse(200, null, "Password updated. Please log in again on all devices."));
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select("+password +refreshTokens +loginAttempts +lockUntil");
  if (!user) throw new ApiError(401, "Invalid email or password");

  let match;
  try {
    match = await user.comparePassword(password);
  } catch (err) {
    throw new ApiError(err.statusCode || 423, err.message);
  }
  if (!match) throw new ApiError(401, "Invalid email or password");

  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);
  const tokens = [...user.refreshTokens, User.hashToken(refreshToken)];
  user.refreshTokens = tokens.slice(-MAX_REFRESH_TOKENS);
  user.online = true;
  await user.save({ validateBeforeSave: false });

  setTokenCookies(res, accessToken, refreshToken);
  logger.info({ userId: user._id }, "User logged in");
  return res.json(new ApiResponse(200, { user: user.toJSON(), accessToken }, "Login successful"));
});

export const refreshAccessToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!token) throw new ApiError(401, "Refresh token missing");

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findById(decoded.sub).select("+refreshTokens");
  const tokenHash = User.hashToken(token);

  if (!user || !user.refreshTokens.includes(tokenHash)) {
    if (user) {
      user.refreshTokens = [];
      await user.save({ validateBeforeSave: false });
      logger.warn({ userId: user._id }, "Refresh token reuse — all sessions invalidated");
    }
    throw new ApiError(401, "Token reuse detected. Please log in again.", [], "TOKEN_REUSE");
  }

  const newAccess = generateAccessToken(user._id);
  const newRefresh = generateRefreshToken(user._id);
  const tokens = user.refreshTokens.filter((h) => h !== tokenHash);
  tokens.push(User.hashToken(newRefresh));
  user.refreshTokens = tokens.slice(-MAX_REFRESH_TOKENS);
  await user.save({ validateBeforeSave: false });

  setTokenCookies(res, newAccess, newRefresh);
  return res.json(new ApiResponse(200, { accessToken: newAccess }, "Token refreshed"));
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    const user = await User.findById(req.user._id).select("+refreshTokens");
    if (user) {
      user.refreshTokens = user.refreshTokens.filter((h) => h !== User.hashToken(token));
      user.online = false;
      await user.save({ validateBeforeSave: false });
    }
  }
  res.clearCookie("accessToken");
  res.clearCookie("refreshToken", { path: "/api/auth/refresh" });
  return res.json(new ApiResponse(200, null, "Logged out successfully"));
});

export const getMe = asyncHandler(async (req, res) => {
  const { _id, name, email, avatar, initials, color, online, emailVerified } = req.user;
  return res.json(new ApiResponse(200, { user: { _id, name, email, avatar, initials, color, online, emailVerified } }, "User fetched"));
});
