// ------------------------------------------------------------------
// MongoDB connection — retry logic, pool config, structured logging
// ------------------------------------------------------------------
import mongoose from "mongoose";
import env from "./env.js";
import logger from "./logger.js";

const RETRY_DELAY_MS = 5000;
const MAX_RETRIES = 5;
let retries = 0;

export async function connectDB() {
  try {
    await mongoose.connect(env.MONGO_URI, {
      maxPoolSize: env.MONGO_POOL_SIZE || 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    logger.info({ host: mongoose.connection.host }, "MongoDB connected");
    retries = 0;
  } catch (err) {
    retries++;
    logger.error({ err: err.message, attempt: retries, max: MAX_RETRIES }, "MongoDB connection failed");
    if (retries < MAX_RETRIES) {
      logger.info({ retryInSecs: RETRY_DELAY_MS / 1000 }, "Retrying DB connection…");
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      return connectDB();
    }
    logger.fatal("Max DB retries reached — exiting");
    process.exit(1);
  }
}

mongoose.connection.on("disconnected", () =>
  logger.warn("MongoDB disconnected")
);
mongoose.connection.on("reconnected", () =>
  logger.info("MongoDB reconnected")
);
