// ------------------------------------------------------------------
// User Routes
// ------------------------------------------------------------------
import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { validate, userSchemas } from "../middleware/validate.js";
import { updateProfile, searchUsers, changePassword } from "../controllers/userController.js";

const router = Router();
router.use(protect);

router.get("/search", searchUsers);
router.patch("/me", validate({ body: userSchemas.updateProfile }), updateProfile);
router.patch("/password", validate({ body: userSchemas.changePassword }), changePassword);

export default router;
