// ------------------------------------------------------------------
// Board Routes
// ------------------------------------------------------------------
import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { requireBoardAccess } from "../middleware/boardAccess.js";
import { validate, boardSchemas } from "../middleware/validate.js";
import {
  getBoards, getBoard, createBoard, updateBoard, deleteBoard,
  archiveBoard, restoreBoard, addMember, removeMember, updateMemberRole,
  getArchivedBoards, getRecentBoards, trackBoardView,
} from "../controllers/boardController.js";

const router = Router();
router.use(protect);

router.get("/", getBoards);
router.get("/archived", getArchivedBoards);
router.get("/recent", getRecentBoards);
router.post("/", validate({ body: boardSchemas.create }), createBoard);
router.get("/:boardId", requireBoardAccess, getBoard);
router.post("/:boardId/view", requireBoardAccess, trackBoardView);
router.patch("/:boardId", requireBoardAccess, validate({ body: boardSchemas.update }), updateBoard);
router.delete("/:boardId", requireBoardAccess, deleteBoard);
router.patch("/:boardId/archive", requireBoardAccess, archiveBoard);
router.patch("/:boardId/restore", requireBoardAccess, restoreBoard);
router.post("/:boardId/members", requireBoardAccess, validate({ body: boardSchemas.addMember }), addMember);
router.delete("/:boardId/members/:userId", requireBoardAccess, removeMember);
router.patch("/:boardId/members/:userId/role", requireBoardAccess, validate({ body: boardSchemas.updateMemberRole }), updateMemberRole);

export default router;
