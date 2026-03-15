// ------------------------------------------------------------------
// Card Routes
// ------------------------------------------------------------------
import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { requireBoardAccess, requireCardBoardAccess } from "../middleware/boardAccess.js";
import { validate, cardSchemas } from "../middleware/validate.js";
import {
  createCard, getCard, updateCard, moveCard,
  deleteCard, archiveCard, restoreCard, duplicateCard, getArchivedCards,
} from "../controllers/cardController.js";

const router = Router();
router.use(protect);

// boardId comes in request body
router.post("/", requireBoardAccess, validate({ body: cardSchemas.create }), createCard);
router.post("/move", requireBoardAccess, validate({ body: cardSchemas.move }), moveCard);

// Card-scoped (board access verified via card lookup)
router.get("/:cardId", requireCardBoardAccess, getCard);
router.patch("/:cardId", requireCardBoardAccess, validate({ body: cardSchemas.update }), updateCard);
router.delete("/:cardId", requireCardBoardAccess, deleteCard);
router.patch("/:cardId/archive", requireCardBoardAccess, archiveCard);
router.patch("/:cardId/restore", requireCardBoardAccess, restoreCard);
router.post("/:cardId/duplicate", requireCardBoardAccess, duplicateCard);
router.get("/board/:boardId/archived", requireBoardAccess, getArchivedCards);

export default router;
