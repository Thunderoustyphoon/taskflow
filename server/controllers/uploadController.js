import cloudinary from "../config/cloudinary.js";
import env from "../config/env.js";
import Board from "../models/Board.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg","image/png","image/gif","image/webp"]);

export const getUploadSignature = asyncHandler(async (req, res) => {
  const timestamp = Math.round(Date.now() / 1000);
  const boardId = req.query.boardId;

  // If a boardId is provided, verify the requesting user is a board member
  // before issuing a signature scoped to that board's folder.
  if (boardId) {
    const board = await Board.findById(boardId).select("owner members");
    if (!board) throw new ApiError(404, "Board not found");
    if (!board.isMember(req.user._id)) throw new ApiError(403, "Access denied");
  }

  const folder = boardId ? `taskflow/boards/${boardId}` : "taskflow/boards";
  const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, cloudinary.config().api_secret);
  // Do NOT return api_key or api_secret — cloudName and uploadPreset are public config
  return res.json(new ApiResponse(200, {
    signature, timestamp, folder,
    cloudName: cloudinary.config().cloud_name,
    uploadPreset: env.CLOUDINARY_UPLOAD_PRESET || "taskflow_unsigned",
  }, "Signature generated"));
});

export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, "No file provided");
  if (!ALLOWED_IMAGE_TYPES.has(req.file.mimetype)) throw new ApiError(415, `Only images accepted (jpeg/png/gif/webp). Got: ${req.file.mimetype}`);

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: req.body?.folder || "taskflow/boards", resource_type: "image", transformation: [{ width: 1920, height: 1080, crop: "limit", quality: "auto:good" }], use_filename: true, unique_filename: true },
      (err, r) => err ? reject(err) : resolve(r)
    );
    stream.end(req.file.buffer);
  });

  return res.json(new ApiResponse(200, { url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height }, "Image uploaded"));
});

export const deleteImage = asyncHandler(async (req, res) => {
  const { publicId, boardId } = req.body;
  if (!publicId?.trim()) throw new ApiError(400, "publicId is required");

  // FIX HIGH: Ownership check — require boardId and verify the user is a board admin.
  // Without this, any authenticated user can destroy any Cloudinary asset by guessing publicId.
  if (!boardId) throw new ApiError(400, "boardId is required");
  const board = await Board.findById(boardId);
  if (!board) throw new ApiError(404, "Board not found");
  if (!board.isAdmin(req.user._id)) throw new ApiError(403, "Only board admins can delete board images");

  // Scope check: publicId must be within the taskflow namespace to prevent deleting arbitrary assets
  if (!publicId.trim().startsWith("taskflow/")) {
    throw new ApiError(403, "Can only delete assets within the taskflow namespace");
  }

  await cloudinary.uploader.destroy(publicId.trim());
  return res.json(new ApiResponse(200, null, "Image deleted"));
});
