
import { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "../../database";


type DocumentStatus = "processing" | "completed" | "failed";

type IngestionStage =
    | "source"
    | "transform"
    | "checksum"
    | "embedding"
    | "storage";

type StageStatus = "pending" | "processing" | "completed" | "failed";

interface ProgressEvent {
    job_id: string;
    document_id: string;
    user_id: string;
    collection_id: string;

    status: DocumentStatus;
    current_stage: IngestionStage | null;
    stage_status: StageStatus | null;

    stages: Record<IngestionStage, StageStatus>;

    chunk_count?: number | null;
    checksum?: string | null;
    error?: string | null;
    timestamp: string;
}

interface DocumentRow extends RowDataPacket {
    id: string;
    status: string;
}
export interface JobDocumentRow extends RowDataPacket {
    id: number;
    job_id: string;
    document_id: string;
    status: string;
}
export class ProgressServiceError extends Error {
    constructor(
        message: string,
        public statusCode: number
    ) {
        super(message);
        this.name = "ProgressServiceError";
    }
}

export const handleProgressUpdateOld = async (
    jobId: string,
    event: ProgressEvent
) => {
    if (jobId !== event.job_id) {
        throw new ProgressServiceError("Job ID mismatch", 400);
    }

    // Verify that the document belongs to the supplied user and collection.
    const [documents] = await pool.execute<DocumentRow[]>(
        `SELECT id, status
         FROM documents
         WHERE id = ?
           AND user_id = ?
           AND collection_id = ?
         LIMIT 1`,
        [
            event.document_id,
            event.user_id,
            event.collection_id,
        ]
    );

    if (documents.length === 0) {
        throw new ProgressServiceError("Document not found", 404);
    }

    let query: string;
    let values: any[];

    switch (event.status) {
        case "processing": {
            query = `
                UPDATE documents
                SET
                    status = ?,
                    current_stage = ?,
                    ingestion_error = NULL,
                    updated_at = NOW()
                WHERE id = ?
                  AND user_id = ?
                  AND collection_id = ?
            `;

            values = [
                "processing",
                event.current_stage,
                event.document_id,
                event.user_id,
                event.collection_id,
            ];

            break;
        }

        case "completed": {
            if (
                typeof event.chunk_count !== "number" ||
                !Number.isInteger(event.chunk_count) ||
                event.chunk_count < 0
            ) {
                throw new ProgressServiceError(
                    "Invalid chunk count",
                    400
                );
            }

            if (
                typeof event.checksum !== "string" ||
                !/^[a-fA-F0-9]{64}$/.test(event.checksum)
            ) {
                throw new ProgressServiceError(
                    "Invalid SHA-256 checksum",
                    400
                );
            }

            query = `
                UPDATE documents
                SET
                    status = ?,
                    current_stage = NULL,
                    checksum = ?,
                    chunk_count = ?,
                    ingested_at = NOW(),
                    ingestion_error = NULL,
                    updated_at = NOW()
                WHERE id = ?
                  AND user_id = ?
                  AND collection_id = ?
            `;

            values = [
                "completed",
                event.checksum,
                event.chunk_count,
                event.document_id,
                event.user_id,
                event.collection_id,
            ];

            break;
        }

        case "failed": {
            if (!event.error || !event.error.trim()) {
                throw new ProgressServiceError(
                    "Failure reason is required",
                    400
                );
            }

            query = `
                UPDATE documents
                SET
                    status = ?,
                    current_stage = ?,
                    ingestion_error = ?,
                    updated_at = NOW()
                WHERE id = ?
                  AND user_id = ?
                  AND collection_id = ?
            `;

            values = [
                "failed",
                event.current_stage,
                event.error,
                event.document_id,
                event.user_id,
                event.collection_id,
            ];

            break;
        }

        default:
            throw new ProgressServiceError(
                "Unsupported document status",
                400
            );
    }

    const [result] = await pool.execute<ResultSetHeader>(
        query,
        values
    );

    if (result.affectedRows === 0) {
        throw new ProgressServiceError(
            "Document progress was not updated",
            409
        );
    }

    return {
        job_id: jobId,
        document_id: event.document_id,
        status: event.status,
        current_stage: event.current_stage,
        stage_status: event.stage_status,
    };
};

export const handleProgressUpdate = async (jobId: string, event: ProgressEvent) => {
    const jobDocument  = await findJobDocument(jobId, event.document_id)
    if (!jobDocument) {
        throw new ProgressServiceError(
            "Document does not belong to this job",
            404
        );
    }
    const updated = await updateJobDocumentProgress(
        jobId,
        event.document_id,
        event
    );

    if (!updated) {
        throw new ProgressServiceError(
            "Progress update failed",
            409
        );
    }
    return {
        job_id: jobId,
        document_id: event.document_id,
        status: event.status,
        current_stage: event.current_stage,
        stage_status: event.stage_status
    };

}
export const findJobDocument = async (
    jobId: string,
    documentId: string
) => {
    const [rows] = await pool.execute<JobDocumentRow[]>(
        `SELECT id, job_id, document_id, status
         FROM ingestion_job_documents
         WHERE job_id = ?
           AND document_id = ?
         LIMIT 1`,
        [jobId, documentId]
    );

    return rows[0] ?? null;
};

export const updateJobDocumentProgress = async (
    jobId: string,
    documentId: string,
    event: ProgressEvent
) => {
    const [result] = await pool.execute<ResultSetHeader>(
        `UPDATE ingestion_job_documents
         SET
             status = ?,
             current_stage = ?,
             ingestion_stages = ?,
             checksum = COALESCE(?, checksum),
             chunk_count = COALESCE(?, chunk_count),
             error = ?,
             started_at = CASE
                 WHEN ? = 'processing' AND started_at IS NULL
                 THEN NOW()
                 ELSE started_at
             END,
             completed_at = CASE
                 WHEN ? IN ('completed', 'failed', 'skipped')
                 THEN NOW()
                 ELSE completed_at
             END,
             updated_at = NOW()
         WHERE job_id = ?
           AND document_id = ?`,
        [
            event.status,
            event.current_stage,
            JSON.stringify(event.stages),
            event.checksum ?? null,
            event.chunk_count ?? null,
            event.error ?? null,
            event.status,
            event.status,
            jobId,
            documentId
        ]
    );

    return result.affectedRows > 0;
};


export const updateIngestionJobStatus = async (jobId: string) => {
    const [rows] = await pool.execute<
        RowDataPacket[]
    >(
        `SELECT
            COUNT(*) AS total,
            SUM(status = 'completed') AS completed,
            SUM(status = 'failed') AS failed,
            SUM(status = 'skipped') AS skipped,
            SUM(status = 'processing') AS processing,
            SUM(status = 'pending') AS pending
         FROM ingestion_job_documents
         WHERE job_id = ?`,
        [jobId]
    );

    const stats = rows[0];

    const total = Number(stats.total);
    const completed = Number(stats.completed);
    const failed = Number(stats.failed);
    const skipped = Number(stats.skipped);
    const processing = Number(stats.processing);
    const pending = Number(stats.pending);

    let status: string;

    if (total === 0 || pending === total) {
        status = "queued";
    } else if (processing > 0 || pending > 0) {
        status = "processing";
    } else if (completed === total) {
        status = "completed";
    } else if (completed > 0) {
        status = "partially_completed";
    } else {
        status = "failed";
    }

    await pool.execute(
        `UPDATE ingestion_jobs
         SET status = ?,
             started_at = CASE
                 WHEN ? = 'processing' AND started_at IS NULL
                 THEN NOW()
                 ELSE started_at
             END,
             completed_at = CASE
                 WHEN ? IN ('completed', 'partially_completed', 'failed')
                 THEN NOW()
                 ELSE NULL
             END,
             updated_at = NOW()
         WHERE id = ?`,
        [status, status, status, jobId]
    );

    return {
        total,
        completed,
        failed,
        skipped,
        processing,
        pending,
        status
    };
};
