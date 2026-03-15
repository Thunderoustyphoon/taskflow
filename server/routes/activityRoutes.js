// ------------------------------------------------------------------
// Activity Routes
// FIX #3: Added requireBoardAccess / requireCardBoardAccess.
// ------------------------------------------------------------------
import express from "express";
import { protect } from "../middleware/auth.js";
import { requireBoardAccess, requireCardBoardAccess } from "../middleware/boardAccess.js";
import { getBoardActivities, getCardActivities } from "../controllers/activityController.js";

const router = express.Router();
router.use(protect);

// FIX #3: Any authenticated user could read any board/card activity log.
router.get("/boards/:boardId/activities", requireBoardAccess, getBoardActivities);
router.get("/cards/:cardId/activities", requireCardBoardAccess, getCardActivities);

export default router;
