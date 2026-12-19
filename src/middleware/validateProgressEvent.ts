
import { Request, Response, NextFunction } from "express";

const VALID_DOCUMENT_STATUSES = [
    "processing",
    "completed",
    "failed",
];

const VALID_STAGES = [
    "source",
    "transform",
    "checksum",
    "embedding",
    "storage",
];

const VALID_STAGE_STATUSES = [
    "pending",
    "processing",
    "completed",
    "failed",
    "skipped"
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
        current_stage,
        stage_status,
        stages,
        chunk_count,
        checksum,
        error,
        timestamp,
    } = req.body;

    const { jobId } = req.params;

    const invalid = (message: string) =>
        res.status(400).json({
            success: false,
            message,
        });

    if (typeof jobId !== "string" || !jobId.trim()) {
        return invalid("Invalid job ID");
    }

    if (typeof job_id !== "string" || job_id !== jobId) {
        return invalid("Job ID mismatch");
    }

    if (typeof document_id !== "string" || !document_id.trim()) {
        return invalid("Invalid document ID");
    }

    if (typeof user_id !== "string" || !user_id.trim()) {
        return invalid("Invalid user ID");
    }

    if (typeof collection_id !== "string" || !collection_id.trim()) {
        return invalid("Invalid collection ID");
    }

    if (!VALID_DOCUMENT_STATUSES.includes(status)) {
        return invalid("Invalid document status");
    }

    if (
        current_stage !== null &&
        !VALID_STAGES.includes(current_stage)
    ) {
        console.log(current_stage,"dsaifasdadsfdasadf")
        return invalid("Invalid current stage");
    }

    if (
        stage_status !== null &&
        !VALID_STAGE_STATUSES.includes(stage_status)
    ) {
        return invalid("Invalid stage status");
    }

    if (
        !stages ||
        typeof stages !== "object" ||
        Array.isArray(stages)
    ) {
        return invalid("Invalid stages object");
    }

    const stageKeys = Object.keys(stages);

    if (
        stageKeys.length !== VALID_STAGES.length ||
        !VALID_STAGES.every(stage => stageKeys.includes(stage))
    ) {
        return invalid("Invalid stage list");
    }

    for (const stage of VALID_STAGES) {
        if (!VALID_STAGE_STATUSES.includes(stages[stage])) {
            return invalid(`Invalid status for stage: ${stage}`);
        }
    }

    if (
        chunk_count !== null &&
        chunk_count !== undefined &&
        (!Number.isInteger(chunk_count) || chunk_count < 0)
    ) {
        return invalid("Invalid chunk count");
    }

    if (
        checksum !== null &&
        checksum !== undefined &&
        (
            typeof checksum !== "string" ||
            !/^[a-fA-F0-9]{64}$/.test(checksum)
        )
    ) {
        return invalid("Invalid checksum");
    }

    if (
        error !== null &&
        error !== undefined &&
        typeof error !== "string"
    ) {
        return invalid("Invalid error message");
    }

    if (
        typeof timestamp !== "string" ||
        Number.isNaN(Date.parse(timestamp))
    ) {
        return invalid("Invalid timestamp");
    }

    next();
};
