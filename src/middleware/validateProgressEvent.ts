
import { Request, Response, NextFunction } from "express";

const VALID_STATUSES = [
    "processing",
    "completed",
    "failed",
];

export const validateProgressEvent = (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    const {
        job_id,
        document_id,
        user_id,
        collection_id,
        status,
        chunk_count,
        checksum,
        error,
        timestamp,
    } = req.body;

    const { jobId } = req.params;

    if (!jobId || typeof jobId !== "string") {
        return res.status(400).json({
            success: false,
            message: "Invalid job ID",
        });
    }

    if (!job_id || job_id !== jobId) {
        return res.status(400).json({
            success: false,
            message: "Job ID mismatch",
        });
    }

    if (!document_id || typeof document_id !== "string") {
        return res.status(400).json({
            success: false,
            message: "Invalid document ID",
        });
    }

    if (!user_id || typeof user_id !== "string") {
        return res.status(400).json({
            success: false,
            message: "Invalid user ID",
        });
    }

    if (!collection_id || typeof collection_id !== "string") {
        return res.status(400).json({
            success: false,
            message: "Invalid collection ID",
        });
    }

    if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
            success: false,
            message: "Invalid document status",
        });
    }

    if (
        chunk_count !== undefined &&
        (!Number.isInteger(chunk_count) || chunk_count < 0)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid chunk count",
        });
    }

    if (
        checksum !== undefined &&
        checksum !== null &&
        typeof checksum !== "string"
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid checksum",
        });
    }

    if (
        error !== undefined &&
        error !== null &&
        typeof error !== "string"
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid error message",
        });
    }

    if (!timestamp || Number.isNaN(Date.parse(timestamp))) {
        return res.status(400).json({
            success: false,
            message: "Invalid timestamp",
        });
    }

    next();
};
