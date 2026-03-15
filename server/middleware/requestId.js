// ------------------------------------------------------------------
// Request ID Middleware
// Attaches a unique X-Request-ID to every request for log tracing.
// ------------------------------------------------------------------
import { randomUUID } from "crypto";

export function attachRequestId(req, res, next) {
  const requestId = req.headers["x-request-id"] || randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-ID", requestId);
  next();
}
