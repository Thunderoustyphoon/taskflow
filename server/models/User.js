// ------------------------------------------------------------------
// User Model
// FIX: Added sparse index on lastViewedBoards.board for efficient
//      populate queries in getRecentBoards (was doing a full scan).
// ------------------------------------------------------------------
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: { type: String, required: true, minlength: 8, select: false },
    avatar: { type: String, default: "" },
    initials: { type: String, maxlength: 2 },
    color: { type: String, default: "#6366f1" },
    online: { type: Boolean, default: false },
    refreshTokens: [{ type: String, select: false }],

    // Account lockout
    loginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },

    // Profile
    bio: { type: String, default: "", maxlength: 300 },

    // Email verification
    emailVerified:          { type: Boolean, default: false },
    verificationToken:      { type: String, select: false },
    verificationTokenExp:   { type: Date,   select: false },

    // Password reset
    passwordResetToken:     { type: String, select: false },
    passwordResetTokenExp:  { type: Date,   select: false },

    // Sidebar: track up to 8 recently viewed boards (most-recent first)
    lastViewedBoards: [
      {
        board:    { type: mongoose.Schema.Types.ObjectId, ref: "Board" },
        viewedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// ---- Indexes ----
// FIX: Sparse index on the embedded board refs so getRecentBoards
//      populate is backed by an index rather than a collection scan.
userSchema.index({ "lastViewedBoards.board": 1 }, { sparse: true });

// FIX: Text index for searchUsers — replaces full-collection regex scan.
// Covers name and email with weights so name matches rank higher.
userSchema.index(
  { name: "text", email: "text" },
  { weights: { name: 10, email: 5 }, name: "user_text_search" }
);

// ---- Virtuals ----
userSchema.virtual("isLocked").get(function () {
  return this.lockUntil && this.lockUntil > Date.now();
});

// ---- Pre-validate: derive initials ----
userSchema.pre("validate", function (next) {
  if (this.isModified("name") && !this.initials) {
    const parts = this.name.trim().split(/\s+/);
    this.initials = parts
      .map((p) => p[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  next();
});

// ---- Pre-save: hash password ----
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ---- Instance: compare password with lockout ----
userSchema.methods.comparePassword = async function (candidate) {
  if (this.isLocked) {
    const err = new Error("Account temporarily locked. Try again later.");
    err.statusCode = 423;
    throw err;
  }
  const match = await bcrypt.compare(candidate, this.password);
  if (!match) {
    this.loginAttempts = (this.loginAttempts || 0) + 1;
    if (this.loginAttempts >= 10) {
      this.lockUntil = new Date(Date.now() + 30 * 60 * 1000); // 30 min
      this.loginAttempts = 0;
    }
    await this.save({ validateBeforeSave: false });
  } else {
    if (this.loginAttempts > 0 || this.lockUntil) {
      this.loginAttempts = 0;
      this.lockUntil = undefined;
      await this.save({ validateBeforeSave: false });
    }
  }
  return match;
};

// ---- Static: hash a refresh token for storage ----
userSchema.statics.hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

// ---- toJSON: strip all sensitive fields ----
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.refreshTokens;
  delete obj.loginAttempts;
  delete obj.lockUntil;
  return obj;
};

const User = mongoose.model("User", userSchema);
export default User;
