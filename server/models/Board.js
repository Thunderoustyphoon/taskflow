// ------------------------------------------------------------------
// Board Model
// ------------------------------------------------------------------
import mongoose from "mongoose";

const boardSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    background: { type: String, default: "" },
    starred: { type: Boolean, default: false },
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Workspace",
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    // Production: role-based permissions per member
    roles: {
      type: Map,
      of: { type: String, enum: ["viewer", "editor", "admin"], default: "editor" },
      default: {},
    },
    columns: [{ type: mongoose.Schema.Types.ObjectId, ref: "Column" }],
    labels: [
      {
        name: { type: String, required: true },
        color: { type: String, required: true },
      },
    ],
    // Soft delete
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Full-text index for search
boardSchema.index({ title: "text" });
// Efficient member-lookup for getBoards
boardSchema.index({ members: 1, updatedAt: -1 });

// ---- Authorization helpers ----
boardSchema.methods.isMember = function (userId) {
  const id = userId.toString();
  return (
    this.owner.toString() === id ||
    this.members.some((m) => m.toString() === id)
  );
};

boardSchema.methods.getRole = function (userId) {
  const id = userId.toString();
  if (this.owner.toString() === id) return "admin";
  return this.roles?.get(id) || "editor";
};

boardSchema.methods.canEdit = function (userId) {
  return ["editor", "admin"].includes(this.getRole(userId));
};

boardSchema.methods.isAdmin = function (userId) {
  return this.getRole(userId) === "admin";
};

const Board = mongoose.model("Board", boardSchema);
export default Board;
