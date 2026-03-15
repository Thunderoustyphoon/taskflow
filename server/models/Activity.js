// ------------------------------------------------------------------
// Activity Model (server/models/Activity.js)
// ------------------------------------------------------------------
import mongoose from "mongoose";

const activitySchema = new mongoose.Schema(
  {
    board: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
      required: true,
      index: true,
    },
    card: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["create", "update", "delete", "move", "comment"],
      required: true,
    },
    action: {
      type: String,
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

// Auto expire activities after 90 days
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 7776000 });

// FIX: Compound indexes for efficient cursor-based pagination.
// _id is k-sorted (time-embedded ObjectId) so sorting by _id desc is
// equivalent to createdAt desc without an extra index field.
activitySchema.index({ board: 1, _id: -1 });
activitySchema.index({ card: 1, _id: -1 });

export default mongoose.model("Activity", activitySchema);
