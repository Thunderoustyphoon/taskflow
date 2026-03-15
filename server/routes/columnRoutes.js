// ------------------------------------------------------------------
// Column Routes
// ------------------------------------------------------------------
import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { requireBoardAccess, requireColumnBoardAccess } from "../middleware/boardAccess.js";
import { validate, columnSchemas } from "../middleware/validate.js";
import {
  createColumn, updateColumn, deleteColumn, reorderColumns,
} from "../controllers/columnController.js";

const router = Router();
router.use(protect);

router.post("/", requireBoardAccess, validate({ body: columnSchemas.create }), createColumn);
router.patch("/:columnId", requireColumnBoardAccess, validate({ body: columnSchemas.update }), updateColumn);
router.delete("/:columnId", requireColumnBoardAccess, deleteColumn);
router.post("/reorder", requireBoardAccess, reorderColumns);

export default router;
