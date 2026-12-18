
import { Request, Response } from "express";
import { handleProgressUpdate, ProgressServiceError } from "../config/helpers/internalIngestion/progressService";

export const progressController = async (
    req: Request,
    res: Response
) => {
    try {
        const { jobId } = req.params;

        const result = await handleProgressUpdate(
            jobId as string,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: "Document progress updated successfully",
            data: result,
        });

    } catch (error) {
    console.error("Progress controller error:", error);

    if (error instanceof ProgressServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    return res.status(500).json({
        success: false,
        message: "Unable to update document progress",
    });
}
};
