// ------------------------------------------------------------------
// Environment configuration — validated with Joi, fail-fast on startup
// ------------------------------------------------------------------
import Joi from "joi";
import dotenv from "dotenv";
dotenv.config();

const schema = Joi.object({
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),
  PORT: Joi.number().default(5000),

  // MongoDB
  MONGO_URI: Joi.string().required().description("MongoDB connection string"),
  MONGO_POOL_SIZE: Joi.number().default(10),

  // JWT
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRY: Joi.string().default("15m"),
  JWT_REFRESH_EXPIRY: Joi.string().default("7d"),

  // Email (nodemailer — use SMTP or a transactional provider)
  // Set EMAIL_FROM and either SMTP_* vars or RESEND_API_KEY
  EMAIL_FROM:       Joi.string().default("TaskFlow <noreply@taskflow.app>"),
  SMTP_HOST:        Joi.string().optional(),
  SMTP_PORT:        Joi.number().default(587),
  SMTP_USER:        Joi.string().optional(),
  SMTP_PASS:        Joi.string().optional(),
  // App base URL used to build verification / reset links
  APP_URL:          Joi.string().default("http://localhost:5173"),

  // Cloudinary
  CLOUDINARY_CLOUD_NAME: Joi.string().required(),
  CLOUDINARY_API_KEY: Joi.string().required(),
  CLOUDINARY_API_SECRET: Joi.string().required(),
  CLOUDINARY_UPLOAD_PRESET: Joi.string().default("taskflow_unsigned"),

  // CORS
  CLIENT_URL: Joi.string().default("http://localhost:5173"),

  // Logging
  LOG_LEVEL: Joi.string()
    .valid("fatal", "error", "warn", "info", "debug", "trace")
    .default("info"),

  // Rate limiting (per window)
  RATE_LIMIT_WINDOW_MS: Joi.number().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_API: Joi.number().default(200),
  RATE_LIMIT_MAX_AUTH: Joi.number().default(20),
  RATE_LIMIT_MAX_UPLOAD: Joi.number().default(30),

  // Business limits
  MAX_COLUMNS_PER_BOARD: Joi.number().default(20),
  MAX_CARDS_PER_COLUMN: Joi.number().default(500),
  MAX_REFRESH_TOKENS: Joi.number().default(5),
  MAX_FILE_SIZE_MB: Joi.number().default(10),
  MAX_ACTIVITY_LIMIT: Joi.number().default(200),
  MAX_WORKSPACES_PER_USER: Joi.number().default(20),
}).unknown(true);

const { error, value: env } = schema.validate(process.env, {
  abortEarly: false,
});

if (error) {
  console.error(
    "❌ Environment validation error:\n",
    error.details.map((d) => `  - ${d.message}`).join("\n")
  );
  process.exit(1);
}

export default env;
