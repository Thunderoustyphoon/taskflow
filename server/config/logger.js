// ------------------------------------------------------------------
// Structured logger (Pino)
// Production: JSON to stdout  |  Development: pino-pretty (colour)
// ------------------------------------------------------------------
import pino from "pino";

const isDev = process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";

const logger = pino({
  level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
  ...(isDev && {
    transport: {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:HH:MM:ss", ignore: "pid,hostname" },
    },
  }),
  base: { service: "taskflow-server", env: process.env.NODE_ENV },
  serializers: {
    err: pino.stdSerializers.err,
    req(req) {
      return {
        method: req.method,
        url: req.url,
        requestId: req.id,
        userId: req.user?._id?.toString(),
      };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
});

export default logger;
