// ------------------------------------------------------------------
// Attachment Model
// ------------------------------------------------------------------
import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    card: { type: mongoose.Schema.Types.ObjectId, ref: "Card", required: true, index: true },
    board: { type: mongoose.Schema.Types.ObjectId, ref: "Board", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    url: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 255 },
    size: { type: Number, required: true, min: 0 },
    type: { type: String, required: true, maxlength: 100 },
    cloudinaryId: { type: String, index: true },   // for fast delete-by-publicId
  },
  { timestamps: true }
);

export default mongoose.model("Attachment", attachmentSchema);
