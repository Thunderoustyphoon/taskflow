// ------------------------------------------------------------------
// Search Routes
// ------------------------------------------------------------------
import express from "express";
import { protect } from "../middleware/auth.js";
import { searchLimiter } from "../middleware/rateLimiter.js";
import { search } from "../controllers/searchController.js";

const router = express.Router();
router.use(protect);

// Dedicated search rate limiter (separate from global API limiter)
router.get("/search", searchLimiter, search);

export default router;
