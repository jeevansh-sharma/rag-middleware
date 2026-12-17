import { Router } from "express";

import { authenticate, AuthenticatedRequest } from "../../middleware/authMiddleware";
import { documentQueue } from "../../config/queue/document.queue";
import { addDocumentProcessingJob } from "../../config/queue/document.proucer";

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
      const job = await addDocumentProcessingJob({userId,collectionId: collectionId1})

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

router.get("/jobs/:jobId", async (req, res, next) => {
  try {
    const { jobId } = req.params;

    const job = await documentQueue.getJob(jobId);

    if (!job) {
      return res.status(404).json({
        success: false,
        message: "Ingestion job not found",
      });
    }

    const state = await job.getState();

    return res.status(200).json({
      success: true,
      data: {
        jobId: job.id,
        collectionId: job.data.collectionId,
        status: state,
        progress: job.progress,
        result: job.returnvalue ?? null,
        failedReason: job.failedReason || null,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;