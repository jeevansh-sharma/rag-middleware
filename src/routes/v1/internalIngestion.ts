import { Router } from "express";
import { serviceAuth } from "../../middleware/serviceAuth";
import { validateProgressEvent } from "../../middleware/validateProgressEvent";
import { progressController } from "../../controllers/progressController";

const router = Router()

router.post("/jobs/:jobId/progress",serviceAuth,validateProgressEvent,progressController);

export default router