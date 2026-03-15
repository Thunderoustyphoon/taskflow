// ------------------------------------------------------------------
// Workspace Routes
// ------------------------------------------------------------------
import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { validate, workspaceSchemas } from "../middleware/validate.js";
import {
  getWorkspaces, createWorkspace, getWorkspace,
  updateWorkspace, deleteWorkspace,
  addWorkspaceMember, removeWorkspaceMember,
} from "../controllers/workspaceController.js";

const router = Router();
router.use(protect);

router.get("/", getWorkspaces);
router.post("/", validate({ body: workspaceSchemas.create }), createWorkspace);
router.get("/:workspaceId", getWorkspace);
router.patch("/:workspaceId", validate({ body: workspaceSchemas.update }), updateWorkspace);
router.delete("/:workspaceId", deleteWorkspace);
router.post("/:workspaceId/members", validate({ body: workspaceSchemas.addMember }), addWorkspaceMember);
router.delete("/:workspaceId/members/:userId", removeWorkspaceMember);

export default router;
