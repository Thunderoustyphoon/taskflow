// ------------------------------------------------------------------
// Auth Routes
// ------------------------------------------------------------------
import { Router } from "express";
import {
  register, login, refreshAccessToken, logout, getMe,
  verifyEmail, resendVerification, forgotPassword, resetPassword,
} from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { validate, authSchemas } from "../middleware/validate.js";

const router = Router();

router.post("/register",             authLimiter, validate({ body: authSchemas.register }),       register);
router.post("/login",                authLimiter, validate({ body: authSchemas.login }),          login);
router.post("/refresh",              refreshAccessToken);
router.post("/logout",               protect, logout);
router.get ("/me",                   protect, getMe);
router.post("/verify-email",         authLimiter, validate({ body: authSchemas.verifyEmail }),                 verifyEmail);
router.post("/resend-verification",  protect, resendVerification);
router.post("/forgot-password",      authLimiter, validate({ body: authSchemas.forgotPassword }), forgotPassword);
router.post("/reset-password",       authLimiter, validate({ body: authSchemas.resetPassword }),               resetPassword);

export default router;
