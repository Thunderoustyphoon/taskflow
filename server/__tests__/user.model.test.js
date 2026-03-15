// __tests__/user.model.test.js
import { describe, it, expect, beforeAll, afterAll, afterEach } from "@jest/globals";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./helpers/db.js";
import User from "../models/User.js";

beforeAll(connectTestDB);
afterEach(clearTestDB);
afterAll(disconnectTestDB);

describe("User model", () => {
  describe("password hashing", () => {
    it("hashes password before saving", async () => {
      const user = await User.create({ name: "Alice", email: "alice@x.com", password: "Password1" });
      const raw = await User.findById(user._id).select("+password");
      expect(raw.password).not.toBe("Password1");
      expect(raw.password).toMatch(/^\$2[ab]\$/); // bcrypt hash prefix
    });

    it("does not re-hash when saving without modifying password", async () => {
      const user = await User.create({ name: "Bob", email: "bob@x.com", password: "Password1" });
      const raw1 = await User.findById(user._id).select("+password");
      const hash1 = raw1.password;

      raw1.name = "Bobby";
      await raw1.save();

      const raw2 = await User.findById(user._id).select("+password");
      expect(raw2.password).toBe(hash1);
    });
  });

  describe("comparePassword", () => {
    it("returns true for correct password", async () => {
      const user = await User.findOne({ email: "alice@x.com" });
      if (!user) {
        await User.create({ name: "Alice", email: "alice@x.com", password: "Password1" });
      }
      const u = await User.findOne({ email: "alice@x.com" }).select("+password +loginAttempts +lockUntil");
      expect(await u.comparePassword("Password1")).toBe(true);
    });

    it("returns false and increments loginAttempts for wrong password", async () => {
      await User.create({ name: "Carol", email: "carol@x.com", password: "Password1" });
      const u = await User.findOne({ email: "carol@x.com" }).select("+password +loginAttempts +lockUntil");
      const result = await u.comparePassword("WrongPass99");
      expect(result).toBe(false);
      const updated = await User.findById(u._id).select("+loginAttempts");
      expect(updated.loginAttempts).toBe(1);
    });

    it("locks account after 10 consecutive failed attempts", async () => {
      await User.create({ name: "Dave", email: "dave@x.com", password: "Password1" });
      let u = await User.findOne({ email: "dave@x.com" }).select("+password +loginAttempts +lockUntil");

      for (let i = 0; i < 10; i++) {
        try { await u.comparePassword("Wrong"); } catch { /* lock throws */ }
        u = await User.findOne({ email: "dave@x.com" }).select("+password +loginAttempts +lockUntil");
      }

      expect(u.lockUntil).toBeDefined();
      expect(u.lockUntil > new Date()).toBe(true);
    });
  });

  describe("initials derivation", () => {
    it("derives initials from name on create", async () => {
      const user = await User.create({ name: "John Doe", email: "jd@x.com", password: "Password1" });
      expect(user.initials).toBe("JD");
    });

    it("handles single-word names", async () => {
      const user = await User.create({ name: "Madonna", email: "m@x.com", password: "Password1" });
      expect(user.initials).toBe("M");
    });

    it("caps initials at 2 characters", async () => {
      const user = await User.create({ name: "Anne Marie Claire", email: "amc@x.com", password: "Password1" });
      expect(user.initials).toBe("AM");
    });
  });

  describe("toJSON", () => {
    it("strips sensitive fields from serialized output", async () => {
      const user = await User.create({ name: "Eve", email: "eve@x.com", password: "Password1" });
      const json = user.toJSON();
      expect(json.password).toBeUndefined();
      expect(json.refreshTokens).toBeUndefined();
      expect(json.loginAttempts).toBeUndefined();
      expect(json.lockUntil).toBeUndefined();
    });
  });

  describe("hashToken", () => {
    it("produces a deterministic SHA-256 hex string", () => {
      const hash1 = User.hashToken("my-refresh-token");
      const hash2 = User.hashToken("my-refresh-token");
      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    });

    it("produces different hashes for different inputs", () => {
      expect(User.hashToken("token-a")).not.toBe(User.hashToken("token-b"));
    });
  });
});
