// ------------------------------------------------------------------
// Attachments Routes
// ------------------------------------------------------------------
import express from "express";
import multer from "multer";
import { protect } from "../middleware/auth.js";
import { requireCardBoardAccess } from "../middleware/boardAccess.js";
import { uploadLimiter } from "../middleware/rateLimiter.js";
import { uploadAttachment, getAttachments, deleteAttachment } from "../controllers/attachmentsController.js";
import env from "../config/env.js";

const MAX_FILE_SIZE = (env.MAX_FILE_SIZE_MB || 10) * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

const router = express.Router();
router.use(protect);

router.get("/cards/:cardId/attachments", requireCardBoardAccess, getAttachments);
router.post(
  "/cards/:cardId/attachments",
  requireCardBoardAccess,
  uploadLimiter,
  upload.single("file"),
  uploadAttachment
);
router.delete("/cards/:cardId/attachments/:attachmentId", requireCardBoardAccess, deleteAttachment);

export default router;
