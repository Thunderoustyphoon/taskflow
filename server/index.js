// ------------------------------------------------------------------
// Express + Socket.io Server Entry Point
// ------------------------------------------------------------------
import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import env from "./config/env.js";
import logger from "./config/logger.js";
import { connectDB } from "./config/db.js";
import { apiLimiter, initRateLimiters } from "./middleware/rateLimiter.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { attachRequestId } from "./middleware/requestId.js";
import { initSocket } from "./socket/index.js";
import mongoose from "mongoose";

// Routes
import authRoutes from "./routes/authRoutes.js";
import workspaceRoutes from "./routes/workspaceRoutes.js";
import boardRoutes from "./routes/boardRoutes.js";
import columnRoutes from "./routes/columnRoutes.js";
import cardRoutes from "./routes/cardRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import commentsRoutes from "./routes/commentsRoutes.js";
import attachmentsRoutes from "./routes/attachmentsRoutes.js";
import activityRoutes from "./routes/activityRoutes.js";
import searchRoutes from "./routes/searchRoutes.js";

const app = express();
const server = http.createServer(app);

// ---- Security headers ----
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com", "https://images.unsplash.com"],
        connectSrc: ["'self'", env.CLIENT_URL],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// ---- CORS ----
const corsOptions = {
  origin: env.CLIENT_URL,
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
};
app.use(cors(corsOptions));

// ---- Socket.io ----
const io = initSocket(server, corsOptions);
app.use((req, _res, next) => { req.io = io; next(); });

// ---- Core middleware ----
app.use(attachRequestId);
app.use(express.json({ limit: "2mb" }));    // reduced from 10mb — attachments go via multipart
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());
app.use(apiLimiter);

// ---- HTTP request logging ----
if (env.NODE_ENV !== "test") {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      logger.info({
        method: req.method,
        url: req.url,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
        requestId: req.requestId,
        userId: req.user?._id?.toString(),
      });
    });
    next();
  });
}

// ---- Routes ----
app.use("/api/auth", authRoutes);
app.use("/api/workspaces", workspaceRoutes);
app.use("/api/boards", boardRoutes);
app.use("/api/columns", columnRoutes);
app.use("/api/cards", cardRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/users", userRoutes);
app.use("/api", commentsRoutes);
app.use("/api", attachmentsRoutes);
app.use("/api", activityRoutes);
app.use("/api", searchRoutes);

// ---- Health check ----
app.get("/api/health", async (_req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbLabel = ["disconnected", "connected", "connecting", "disconnecting"][dbState] ?? "unknown";
  const ok = dbState === 1;

  res.status(ok ? 200 : 503).json({
    status: ok ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    uptimeSecs: Math.floor(process.uptime()),
    db: dbLabel,
    memory: {
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
    },
    version: process.env.npm_package_version || "1.0.0",
  });
});

// ---- 404 catch-all ----
app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// ---- Error handler ----
app.use(errorHandler);

// ---- Start ----
async function start() {
  await connectDB();
  await initRateLimiters(); // upgrade to Redis store if REDIS_URL is set
  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "🚀 Server started");
  });
}

// ---- Graceful shutdown (Socket.io → HTTP → MongoDB) ----
function gracefulShutdown(signal) {
  return () => {
    logger.info({ signal }, "Graceful shutdown initiated");
    io.close(() => {
      server.close(async () => {
        try {
          await mongoose.connection.close();
          logger.info("Shutdown complete");
        } catch (err) {
          logger.error({ err }, "Error closing DB connection");
        }
        process.exit(0);
      });
    });
    // Force exit after 10 seconds if graceful shutdown stalls
    setTimeout(() => {
      logger.error("Graceful shutdown timed out — forcing exit");
      process.exit(1);
    }, 10_000);
  };
}

process.on("SIGTERM", gracefulShutdown("SIGTERM"));
process.on("SIGINT", gracefulShutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  logger.error({ reason }, "Unhandled promise rejection");
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught exception — shutting down");
  process.exit(1);
});

start();
