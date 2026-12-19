
import { RowDataPacket } from "mysql2/promise";
import pool from "../../database";
import { ProgressServiceError } from "./progressService";

interface IngestionJobRow extends RowDataPacket {
    id: string;
    collection_id: string;
    status: string;
    total_documents: number;
    created_at: Date;
    started_at: Date | null;
    completed_at: Date | null;
}

interface IngestionJobDocumentRow extends RowDataPacket {
    document_id: string;
    status: string;
    current_stage: string | null;
    ingestion_stages: Record<string, string> | string | null;
    checksum: string | null;
    chunk_count: number | null;
    error: string | null;
    started_at: Date | null;
    completed_at: Date | null;
    skipped: boolean;
}

export const getJobProgress = async (
    jobId: string,
    userId: string
) => {
    // 1. Fetch the job and verify ownership.
    const [jobRows] = await pool.execute<IngestionJobRow[]>(
        `SELECT
            id,
            collection_id,
            status,
            total_documents,
            created_at,
            started_at,
            completed_at
         FROM ingestion_jobs
         WHERE id = ?
           AND user_id = ?
         LIMIT 1`,
        [jobId, userId]
    );

    if (jobRows.length === 0) {
        throw new ProgressServiceError(
            "Ingestion job not found",
            404
        );
    }

    const job = jobRows[0];

    // 2. Fetch all documents associated with this job.
    const [documents] = await pool.execute<IngestionJobDocumentRow[]>(
        `SELECT
            document_id,
            status,
            current_stage,
            ingestion_stages,
            checksum,
            chunk_count,
            error,
            started_at,
            completed_at,
            original_name,
            skipped
         FROM ingestion_job_documents
         WHERE job_id = ?
         ORDER BY created_at ASC`,
        [jobId]
    );

    // 3. Calculate document counts.
    const completed = documents.filter(
        doc => doc.status === "completed"
    ).length;

    const failed = documents.filter(
        doc => doc.status === "failed"
    ).length;

    const processing = documents.filter(
        doc => doc.status === "processing"
    ).length;

    const pending = documents.filter(
        doc => doc.status === "pending"
    ).length;

    const skipped = documents.filter(
        doc => doc.skipped === true
    ).length;

    // 4. Format document progress.
    const documentProgress = documents.map(document => {
        let stages = document.ingestion_stages;

        if (typeof stages === "string") {
            try {
                stages = JSON.parse(stages);
            } catch {
                stages = null;
            }
        }

        return {
            document_id: document.document_id,
            status:  document.status,
            current_stage: document.current_stage,
            skipped: document.skipped,
            stages: stages ?? {},
            checksum: document.checksum,
            chunk_count: document.chunk_count,
            error: document.error,
            started_at: document.started_at,
            completed_at: document.completed_at,
            originalName: document.original_name
        };
    });

    return {
        job_id: job.id,
        collection_id: job.collection_id,
        status: job.status,

        total_documents: documents.length,
        completed_documents: completed,
        failed_documents: failed,
        processing_documents: processing,
        pending_documents: pending,
        skipped_documents: skipped,

        created_at: job.created_at,
        started_at: job.started_at,
        completed_at: job.completed_at,
         
        documents: documentProgress
    };
};
