import {Router} from "express"
import { authenticate } from "../../middleware/authMiddleware";
import { createCollectionController, deleteCollectionController, getCollectionByIdController, getCollectionsController, updateCollectionController } from "../../controllers/collections.controller";
const router = Router();

router.post("/create",authenticate,createCollectionController);
router.get("/list",authenticate,getCollectionsController);
router.get("/:id",authenticate, getCollectionByIdController);
router.patch("/:id",authenticate,updateCollectionController)
router.delete("/:id",authenticate,deleteCollectionController)

export default router