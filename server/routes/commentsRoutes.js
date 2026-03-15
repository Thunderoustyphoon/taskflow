// ------------------------------------------------------------------
// Comments Routes
// ------------------------------------------------------------------
import express from "express";
import { protect } from "../middleware/auth.js";
import { requireCardBoardAccess } from "../middleware/boardAccess.js";
import { validate, commentSchemas } from "../middleware/validate.js";
import { addComment, getComments, deleteComment, updateComment } from "../controllers/commentsController.js";

const router = express.Router();
router.use(protect);

router.get("/cards/:cardId/comments", requireCardBoardAccess, getComments);
router.post("/cards/:cardId/comments", requireCardBoardAccess, validate({ body: commentSchemas.create }), addComment);

// PATCH updateComment — verify ownership inside controller, but also need board access
// We use requireCardBoardAccess via :cardId to get board context for socket emit
router.patch("/cards/:cardId/comments/:commentId", requireCardBoardAccess, validate({ body: commentSchemas.update }), updateComment);
router.delete("/cards/:cardId/comments/:commentId", requireCardBoardAccess, deleteComment);

export default router;
