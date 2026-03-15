// ------------------------------------------------------------------
// Workspace Model
// ------------------------------------------------------------------
import mongoose from "mongoose";

const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    icon: { type: String, default: "" },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    boards: [{ type: mongoose.Schema.Types.ObjectId, ref: "Board" }],
  },
  { timestamps: true }
);

// Efficient getWorkspaces query
workspaceSchema.index({ owner: 1, updatedAt: -1 });
workspaceSchema.index({ members: 1 });

export default mongoose.model("Workspace", workspaceSchema);
