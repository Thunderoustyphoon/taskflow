// ------------------------------------------------------------------
// Column Model
// ------------------------------------------------------------------
import mongoose from "mongoose";

const columnSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    board: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
      required: true,
      index: true,               // efficient Column.find({ board }) queries
    },
    cards: [{ type: mongoose.Schema.Types.ObjectId, ref: "Card" }],
    color: { type: String, default: "#6b7280" },
    position: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// Compound index for ordered board display
columnSchema.index({ board: 1, position: 1 });

export default mongoose.model("Column", columnSchema);
