import User from "../models/User.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ["name","avatar","bio","color"];
  const updates = {};
  allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });
  if (updates.name) {
    const parts = updates.name.trim().split(/\s+/);
    updates.initials = parts.map((p) => p[0]).join("").toUpperCase().slice(0, 2);
  }
  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
  if (!user) throw new ApiError(404, "User not found");
  const { _id, name, email, avatar, initials, color, online, bio } = user;
  return res.json(new ApiResponse(200, { user: { _id, name, email, avatar, initials, color, online, bio } }, "Profile updated"));
});

export const searchUsers = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) return res.json(new ApiResponse(200, { users: [] }, "No query"));

  // Strip MongoDB $text search operators ($, ", -) before querying.
  // A bare "-admin" would exclude results containing "admin" which is unintended.
  const sanitized = q.trim().replace(/[$"-]/g, " ").replace(/\s+/g, " ").trim();
  if (sanitized.length < 2) return res.json(new ApiResponse(200, { users: [] }, "No query"));

  // FIX MED: Use MongoDB $text search (backed by the text index on name+email).
  // The old regex approach did a full collection scan — catastrophic at 100k+ users.
  // $text is index-backed, case-insensitive, and safe from ReDoS.
  const users = await User.find(
    { $text: { $search: sanitized }, _id: { $ne: req.user._id } },
    { score: { $meta: "textScore" }, name: 1, email: 1, initials: 1, color: 1, online: 1, avatar: 1 }
  )
    .sort({ score: { $meta: "textScore" } })
    .limit(10)
    .lean();

  return res.json(new ApiResponse(200, { users }, "Users found"));
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select("+password +loginAttempts +lockUntil");
  if (!user) throw new ApiError(404, "User not found");

  let match;
  try { match = await user.comparePassword(currentPassword); }
  catch (err) { throw new ApiError(err.statusCode || 423, err.message); }
  if (!match) throw new ApiError(401, "Current password is incorrect");
  if (currentPassword === newPassword) throw new ApiError(422, "New password must differ from current password");

  user.password = newPassword;
  user.refreshTokens = [];
  await user.save();
  logger.info({ userId: user._id }, "Password changed — all sessions invalidated");
  return res.json(new ApiResponse(200, null, "Password updated. Please log in again on all devices."));
});
