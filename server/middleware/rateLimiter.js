// ------------------------------------------------------------------
// Rate Limiters — driven by env vars so ops can tune without redeploy.
// Uses Redis store when REDIS_URL is set (required for multi-instance/
// cluster deployments). Falls back to in-memory with a warning so a
// single-instance dev setup still works without Redis.
//
// IMPORTANT: No top-level await here. Limiters are created synchronously
// with in-memory stores. Call initRateLimiters() from server startup
// (after connectDB) to upgrade to Redis stores when REDIS_URL is set.
// This pattern is Jest-compatible and works in all Node versions.
// ------------------------------------------------------------------
import rateLimit from "express-rate-limit";
import logger from "../config/logger.js";

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;

// Create limiters synchronously with in-memory stores (safe for import/Jest)
export const apiLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_API) || 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later." },
  skip: (req) => req.path === "/api/health",
});

export const authLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_AUTH) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Try again later." },
});

export const uploadLimiter = rateLimit({
  windowMs,
  max: Number(process.env.RATE_LIMIT_MAX_UPLOAD) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Upload rate limit exceeded. Try again later." },
});

export const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Search rate limit exceeded." },
});

// ------------------------------------------------------------------
// initRateLimiters() — called once at server startup after connectDB().
// Upgrades limiters to a shared Redis store when REDIS_URL is set.
// Safe to call with no REDIS_URL — logs a notice and returns early.
// ------------------------------------------------------------------
export async function initRateLimiters() {
  if (!process.env.REDIS_URL) {
    logger.info("Rate limiters using in-memory store (set REDIS_URL for multi-instance support)");
    return;
  }
  try {
    const { default: RedisStore } = await import("rate-limit-redis");
    const { createClient } = await import("redis");
    const client = createClient({ url: process.env.REDIS_URL });
    client.on("error", (err) => logger.error({ err }, "Redis rate-limit client error"));
    await client.connect();

    const makeStore = (prefix) =>
      new RedisStore({ sendCommand: (...args) => client.sendCommand(args), prefix });

    // Swap in Redis stores on the already-registered middleware instances
    apiLimiter.resetKey   = undefined; // clear any in-memory state
    apiLimiter.store      = makeStore("rl:api:");
    authLimiter.store     = makeStore("rl:auth:");
    uploadLimiter.store   = makeStore("rl:upload:");
    searchLimiter.store   = makeStore("rl:search:");

    logger.info({ url: process.env.REDIS_URL }, "Rate limiters upgraded to Redis store");
  } catch (err) {
    logger.warn({ err }, "Redis unavailable — rate limiters staying on in-memory store (single-instance only)");
  }
}
