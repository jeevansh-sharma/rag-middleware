import {Router} from "express"
import { authenticate } from "../../middleware/authMiddleware";
import upload from "../../config/multer";
import { deleteDocumentByIdController, documentListController, documentListControllerById, documentUploadController } from "../../controllers/document.controller";
const router = Router();

router.post("/collections/:collectionId/upload",authenticate,upload.single("document"),documentUploadController);
router.get("/collections/:collectionId/list",authenticate,documentListController);
router.get("/collections/:collectionId/documents/:id",authenticate, documentListControllerById);
router.delete("/collections/:collectionId/documents/:id",authenticate,deleteDocumentByIdController)

export default router