// ------------------------------------------------------------------
// JWT Authentication Middleware
// ------------------------------------------------------------------
import jwt from "jsonwebtoken";
import env from "../config/env.js";
import User from "../models/User.js";

// ---- Token helpers ----
export function generateAccessToken(userId) {
  return jwt.sign({ sub: userId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY,
  });
}

export function generateRefreshToken(userId) {
  return jwt.sign({ sub: userId }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY,
  });
}

export function setTokenCookies(res, accessToken, refreshToken) {
  res.cookie("accessToken", accessToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "lax" : "strict",
    maxAge: 15 * 60 * 1000,
  });
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: env.NODE_ENV === "production" ? "lax" : "strict",
    path: "/api/auth/refresh",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

// ------------------------------------------------------------------
// protect — FIX #6: Verify JWT first (sync, zero DB cost). Only hit
// MongoDB to confirm the user still exists. Attach minimal fields.
// FIX #15: Explicit select("-refreshTokens -loginAttempts -lockUntil")
// ------------------------------------------------------------------
export async function protect(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    // Verify signature/expiry before touching the DB
    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({ message: "Token expired", code: "TOKEN_EXPIRED" });
      }
      return res.status(401).json({ message: "Invalid token" });
    }

    // FIX #15: Only select what controllers need. Exclude all sensitive fields.
    const user = await User.findById(decoded.sub).select(
      "name email avatar initials color online emailVerified"
    );
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// ---- Socket.io auth ----
export async function socketAuth(socket, next) {
  try {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.split(" ")[1];

    if (!token) return next(new Error("Authentication required"));

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      return next(new Error("Invalid or expired token"));
    }

    const user = await User.findById(decoded.sub).select(
      "name email initials color online"
    );
    if (!user) return next(new Error("User not found"));

    socket.user = user;
    next();
  // eslint-disable-next-line no-unused-vars
  } catch (err) {
    next(new Error("Authentication error"));
  }
}
