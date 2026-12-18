
import { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "../../database";


type DocumentStatus = "processing" | "completed" | "failed";

interface ProgressEvent {
    job_id: string;
    document_id: string;
    user_id: string;
    collection_id: string;
    status: DocumentStatus;
    chunk_count?: number | null;
    checksum?: string | null;
    error?: string | null;
    timestamp: string;
}

interface DocumentRow extends RowDataPacket {
    id: string;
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

export const handleProgressUpdate = async (
    jobId: string,
    event: ProgressEvent
) => {
    // 1. Verify job ID consistency
    if (jobId !== event.job_id) {
        throw new ProgressServiceError("Job ID mismatch", 400);
    }

    // 2. Verify document ownership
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
        throw new ProgressServiceError(
            "Document not found",
            404
        );
    }

    // 3. Update according to the reported status
    let query: string;
    let values: any[];

    switch (event.status) {
        case "processing":
            query = `
                UPDATE documents
                SET
                    status = ?,
                    ingestion_error = NULL,
                    updated_at = NOW()
                WHERE id = ?
                  AND user_id = ?
                  AND collection_id = ?
            `;

            values = [
                "processing",
                event.document_id,
                event.user_id,
                event.collection_id,
            ];
            break;

        case "completed":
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

        case "failed":
            if (
                typeof event.error !== "string" ||
                !event.error.trim()
            ) {
                throw new ProgressServiceError(
                    "Failure reason is required",
                    400
                );
            }

            query = `
                UPDATE documents
                SET
                    status = ?,
                    ingestion_error = ?,
                    updated_at = NOW()
                WHERE id = ?
                  AND user_id = ?
                  AND collection_id = ?
            `;

            values = [
                "failed",
                event.error,
                event.document_id,
                event.user_id,
                event.collection_id,
            ];
            break;

        default:
            throw new ProgressServiceError(
                "Unsupported document status",
                400
            );
    }

    // 4. Execute update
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
    console.log(jobId, event.document_id, event.status, "documereswisadasdfods")

    return {
        job_id: jobId,
        document_id: event.document_id,
        status: event.status,
    };
};
