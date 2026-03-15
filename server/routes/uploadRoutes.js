// ------------------------------------------------------------------
// Upload Routes
// ------------------------------------------------------------------
import { Router } from "express";
import multer from "multer";
import { protect } from "../middleware/auth.js";
import { uploadLimiter } from "../middleware/rateLimiter.js";
import { getUploadSignature, uploadImage, deleteImage } from "../controllers/uploadController.js";
import env from "../config/env.js";

const MAX_FILE_SIZE = (env.MAX_FILE_SIZE_MB || 10) * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

const router = Router();
router.use(protect);

// Signed params for client-side direct upload
router.get("/signature", getUploadSignature);

// Server-side image upload + delete — both rate limited
router.post("/", uploadLimiter, upload.single("image"), uploadImage);
router.delete("/", uploadLimiter, deleteImage);

export default router;
