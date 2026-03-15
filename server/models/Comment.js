// ------------------------------------------------------------------
// Comment Model
// ------------------------------------------------------------------
import mongoose from "mongoose";

const commentSchema = new mongoose.Schema(
  {
    card: { type: mongoose.Schema.Types.ObjectId, ref: "Card", required: true, index: true },
    board: { type: mongoose.Schema.Types.ObjectId, ref: "Board", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    editedAt: { type: Date, default: null },      // track when last edited
  },
  { timestamps: true }
);

// Efficient card comment listing
commentSchema.index({ card: 1, createdAt: 1 });

export default mongoose.model("Comment", commentSchema);
