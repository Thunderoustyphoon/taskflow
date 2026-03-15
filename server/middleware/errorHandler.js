// ------------------------------------------------------------------
// Global Error Handler — Chai aur Code pattern
// Handles ApiError instances + Mongoose/JWT errors uniformly.
// Must be registered LAST in Express (after all routes).
// ------------------------------------------------------------------
import { ApiError } from "../utils/ApiError.js";
import logger from "../config/logger.js";

export function errorHandler(err, req, res, _next) {
  const requestId = req.requestId;

  // ── 1. Already a structured ApiError ──────────────────────────────
  if (err instanceof ApiError) {
    if (err.statusCode >= 500) {
      logger.error({ err, requestId, url: req.url }, "ApiError 5xx");
    } else {
      logger.warn({ message: err.message, statusCode: err.statusCode, requestId, url: req.url }, "ApiError 4xx");
    }
    return res.status(err.statusCode).json({
      ...err.toJSON(),
      requestId,
    });
  }

  // ── 2. Mongoose ValidationError ──────────────────────────────────
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    logger.warn({ messages, requestId }, "Mongoose validation failed");
    return res.status(400).json({
      success: false,
      statusCode: 400,
      message: "Validation failed",
      errors: messages,
      requestId,
    });
  }

  // ── 3. Mongoose duplicate key (E11000) ───────────────────────────
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] ?? "field";
    return res.status(409).json({
      success: false,
      statusCode: 409,
      message: `Duplicate value for "${field}"`,
      requestId,
    });
  }

  // ── 4. Mongoose CastError (invalid ObjectId) ─────────────────────
  if (err.name === "CastError") {
    return res.status(400).json({
      success: false,
      statusCode: 400,
      message: `Invalid ${err.path}: "${err.value}"`,
      requestId,
    });
  }

  // ── 5. JWT errors ─────────────────────────────────────────────────
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({ success: false, statusCode: 401, message: "Invalid token", requestId });
  }
  if (err.name === "TokenExpiredError") {
    return res.status(401).json({ success: false, statusCode: 401, message: "Token expired", code: "TOKEN_EXPIRED", requestId });
  }

  // ── 6. Multer / file errors ──────────────────────────────────────
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ success: false, statusCode: 413, message: "File too large", requestId });
  }
  if (err.statusCode === 415) {
    return res.status(415).json({ success: false, statusCode: 415, message: err.message, requestId });
  }

  // ── 7. Version conflict ───────────────────────────────────────────
  if (err.code === "VERSION_CONFLICT") {
    return res.status(409).json({
      success: false,
      statusCode: 409,
      message: "Version conflict — please refresh and try again.",
      code: "VERSION_CONFLICT",
      requestId,
    });
  }

  // ── 8. Generic 500 ───────────────────────────────────────────────
  logger.error({ err, requestId, url: req.url, method: req.method }, "Unhandled server error");
  res.status(500).json({
    success: false,
    statusCode: 500,
    message: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
    requestId,
    ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
  });
}
