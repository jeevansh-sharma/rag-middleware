
import {Response } from "express";

import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { getJobProgress } from "../config/helpers/internalIngestion/pollingService";
import { ProgressServiceError } from "../config/helpers/internalIngestion/progressService";

export const getJobProgressController = async (
    req: AuthenticatedRequest,
    res: Response
) => {
    try {
        const { jobId } = req.params;

        // Use the authenticated user, never a user ID from the request body.
        const userId = req.user!.id;

        const result = await getJobProgress(jobId as string, String(userId));

        return res.status(200).json({
            success: true,
            message: "Ingestion job progress fetched successfully",
            data: result
        });

    } catch (error) {
        console.error("Failed to fetch ingestion job progress:", error);

        if (error instanceof ProgressServiceError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to fetch ingestion job progress"
        });
    }
};
