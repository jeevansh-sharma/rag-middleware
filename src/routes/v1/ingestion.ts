import { Router } from "express";

import { authenticate, AuthenticatedRequest } from "../../middleware/authMiddleware";
import { DocumentData, documentQueue } from "../../config/queue/document.queue";
import { addDocumentProcessingJob } from "../../config/queue/document.proucer";
import pool from "../../config/database";
import { DocumentRow } from "../../config/helpers/documents/documentHelpter";
import { getJobProgressController } from "../../controllers/job.controller";

const router = Router();

router.post(
  "/collections/:collectionId/ingest",authenticate,
  async (req:AuthenticatedRequest, res, next) => {
    try {
      const { collectionId } = req.params;
       const collectionId1 = collectionId as string
      // Assuming authentication middleware populates req.user
      const userId = req.user!.id;

      if (!collectionId) {
        return res.status(400).json({
          success: false,
          message: "Collection ID is required",
        });
      }
     console.log("procesing start") 
      const [rows] = await pool.execute<DocumentRow[]>(`select * from documents where user_id = ? and collection_id = ?`,[userId, collectionId])
      const documentData: DocumentData[] = rows.map((document) => ({
          documentId : document.id,
          filePath: document.file_path,
          originalName: document.original_name,
          mimeType: document.mime_type,
          size: document.file_size,
          checksum: document.checksum,
          status: document.status
      }))
      const sourceConfig = {
        functionName: "local.extract"
      }
      const functionName = "qdrant.store"
      const vectorCollections = "rag_documents_test"
      const job = await addDocumentProcessingJob({userId,collectionId: collectionId1,documents: documentData,sourceConfig, functionName, vectorCollections })

    return res.status(202).json({
        success: true,
        message: "Ingestion job successfully queued",
        data: {
          jobId: job.jobId,
          collectionId,
          status: "queued",
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get("/jobs/:jobId", authenticate,getJobProgressController);

export default router;