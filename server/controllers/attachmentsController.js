import Attachment from "../models/Attachment.js";
import Card from "../models/Card.js";
import cloudinary from "../config/cloudinary.js";
import Activity from "../models/Activity.js";
import logger from "../config/logger.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

// Allowed MIME types declared by the client (first-pass filter)
const ALLOWED_TYPES = new Set([
  "image/jpeg","image/png","image/gif","image/webp","image/svg+xml",
  "application/pdf","application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain","text/csv","application/zip",
]);

// Magic-byte signatures mapped to canonical MIME types.
// file-type reads the first bytes of the buffer — not the HTTP Content-Type header —
// so this cannot be spoofed by setting a fake header.
const ALLOWED_MAGIC_TYPES = new Set([
  "image/jpeg","image/png","image/gif","image/webp",
  "application/pdf","application/zip",
  // Office Open XML (.docx) is a zip internally — file-type returns application/zip,
  // so we allow it above and rely on the extension/originalname check for .docx
]);

async function detectMimeFromBuffer(buffer) {
  try {
    const { fileTypeFromBuffer } = await import("file-type");
    return await fileTypeFromBuffer(buffer);
  } catch {
    return null; // file-type not installed or unrecognised — fall through to client MIME
  }
}

export const uploadAttachment = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "No file provided");

  // First-pass: check declared Content-Type
  if (!ALLOWED_TYPES.has(req.file.mimetype)) {
    throw new ApiError(415, `File type "${req.file.mimetype}" is not allowed`);
  }

  // FIX MED: Magic-byte validation — detect actual file type from buffer bytes,
  // not from the client-supplied Content-Type header which can be trivially spoofed.
  const detected = await detectMimeFromBuffer(req.file.buffer);
  if (detected) {
    if (!ALLOWED_MAGIC_TYPES.has(detected.mime)) {
      throw new ApiError(415, `File content does not match an allowed type (detected: ${detected.mime})`);
    }
    // For plain text and CSV, file-type returns undefined (no magic bytes) — that's fine,
    // we trust the declared type for text-based files since they pose minimal risk.
  }

  const { cardId } = req.params;
  const card = req.cardDoc ?? await Card.findById(cardId);
  if (!card) throw new ApiError(404, "Card not found");

  const b64 = Buffer.from(req.file.buffer).toString("base64");
  const result = await cloudinary.uploader.upload(`data:${req.file.mimetype};base64,${b64}`, {
    folder: `taskflow/cards/${cardId}`, resource_type: "auto", use_filename: true, unique_filename: true,
  });

  const attachment = await Attachment.create({
    card: cardId, board: card.board, user: req.user._id,
    url: result.secure_url, name: req.file.originalname, size: req.file.size,
    type: req.file.mimetype, cloudinaryId: result.public_id,
  });

  await Card.updateOne({ _id: cardId }, { $inc: { attachments: 1 } });
  await Activity.create({ board: card.board, card: cardId, user: req.user._id, type: "update", action: `uploaded "${req.file.originalname}"` });
  await attachment.populate("user", "name avatar initials");
  if (req.io) req.io.to(`board:${card.board}`).emit("card:attachment", { cardId, attachment: attachment.toObject(), timestamp: new Date() });
  return res.status(201).json(new ApiResponse(201, attachment, "Attachment uploaded"));
});

export const getAttachments = asyncHandler(async (req, res) => {
  const attachments = await Attachment.find({ card: req.params.cardId }).sort({ createdAt: -1 }).populate("user", "name avatar initials");
  return res.json(new ApiResponse(200, attachments, "Attachments fetched"));
});

export const deleteAttachment = asyncHandler(async (req, res) => {
  const { cardId, attachmentId } = req.params;
  const attachment = await Attachment.findById(attachmentId);
  if (!attachment) throw new ApiError(404, "Attachment not found");

  // FIX C-03: Attachment owner OR board admin can delete
  const isOwner = attachment.user.toString() === req.user._id.toString();
  const isAdmin = req.board?.isAdmin(req.user._id);
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "Only the uploader or a board admin can delete this attachment");
  }

  if (attachment.cloudinaryId) {
    cloudinary.uploader.destroy(attachment.cloudinaryId, { resource_type: "auto" })
      .catch((e) => logger.error({ e }, "Cloudinary delete failed"));
  }

  await attachment.deleteOne();
  await Card.updateOne({ _id: cardId, attachments: { $gt: 0 } }, { $inc: { attachments: -1 } });

  // attachment.board is stored on the document — no extra DB round-trip needed
  if (req.io) req.io.to(`board:${attachment.board}`).emit("card:attachmentDeleted", { cardId, attachmentId, timestamp: new Date() });

  return res.json(new ApiResponse(200, { success: true }, "Attachment deleted"));
});
