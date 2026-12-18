import { Job, Worker } from "bullmq";
import { DocumentJobData } from "../queue/document.queue";
import redisConnection from "../redis";
import { DocumentRow } from "../helpers/documents/documentHelpter";
import pool from "../database";

import path from "node:path";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { updateIngestionJobStatus } from "../helpers/internalIngestion/progressService";
const PYTHON_INGESTION_URL = "http://localhost:8000/api/v1/ingestion/process";
const processDocument = async (job: Job<DocumentJobData>) => {
  const { collectionId, userId, documents} = job.data;
  console.log("Starting document processing...");
  console.log("Job ID:", job.id);
  console.log("User ID:", userId);
  // i have added try catch here , so what will happen is that even if one retry fails due to db insertion error but our chunking is succesfull , then it will retry it and call embedding again so we will include idempotency when adding the embeddings
  //await updateDocumentStatus(documentId,userId,"processing");

  //console.log("document processing started", documentId);
  //await new Promise((resolve) => setTimeout(resolve, 10000));
  //onsole.log("document processing completed", documentId);
  //await updateDocumentStatus(documentId,userId,"completed");
  // const [collections] = await pool.execute<RowDataPacket[]>(
  //   `SELECT id,user_id, status from collections where id = ? and user_id = ?`,
  //   [collectionId, userId],
  // );

  // if (collections.length === 0) {
  //   throw new Error("Collections not found or access denied");
  // }

  // const [documents] = await pool.execute<DocumentRow[]>(
  //   `SELECT id, user_id, collection_id, original_name,
  //           stored_name, file_path, mime_type, file_size, status
  //    FROM documents
  //    WHERE collection_id = ? AND user_id = ?`,
  //   [collectionId, userId],
  // );
  // if (documents.length === 0) {
  //   throw new Error("No documents found in this collection");
  // }
  await pool.execute(
    `UPDATE collections SET status = 'processing'
     WHERE id = ? AND user_id = ?`,
    [collectionId, userId],
  );

  await pool.execute(
    `UPDATE documents SET status = 'processing'
     WHERE collection_id = ? AND user_id = ?`,
    [collectionId, userId],
  );

  try {
    const payload = {
      user_id: String(userId),
      collection_id: collectionId,
      job_id: job.id,
      source_config: {
        function_name: "local.extract",
      },
      function_name: "qdrant.store",
      vector_collections: "rag_vectorstore_test",
      documents: documents.map((document) => ({
        document_id: document.documentId,
        protocol: "file",
        identifier: document.filePath,
        type: path
          .extname(document.originalName)
          .replace(".", "")
          .toLowerCase(),
        mime_type: document.mimeType,
      })),
    };
    await job.updateProgress(20);
    const response = await fetch(PYTHON_INGESTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Python ingestion failed: ${errorBody}`);
    }

    const result = await response.json();
    //await job.updateProgress(90);

    // 6. Mark records completed
    // await pool.execute(
    //   `UPDATE documents SET status = 'completed'
    //    WHERE collection_id = ? AND user_id = ?`,
    //   [collectionId, userId]
    // );

    // await pool.execute(
    //   `UPDATE collections SET status = 'completed'
    //    WHERE id = ? AND user_id = ?`,
    //   [collectionId, userId]
    // );

    await job.updateProgress(100);
    return {
      collectionId,
      processedCount: documents.length,
      ingestionResult: result,
    };
  } catch (error) {
    await pool.execute(
      `UPDATE documents SET status = 'failed'
       WHERE collection_id = ? AND user_id = ?`,
      [collectionId, userId],
    );

    await pool.execute(
      `UPDATE collections SET status = 'failed'
       WHERE id = ? AND user_id = ?`,
      [collectionId, userId],
    );

    throw error;
  }
};

export const documentWorker = new Worker<DocumentJobData>(
  "document-processing",
  processDocument,
  {
    connection: redisConnection,
    concurrency: 2,
  },
);

documentWorker.on("ready", () => {
  console.log("ingestion worker connectd");
});
documentWorker.on("active", (job) => {
  console.log("⚙️ Job started:", job.id);
});
documentWorker.on("completed", async (job, result) => {
  console.log(`Job ${job.id} completed`, result);
  const documents = result.ingestionResult.data.documents;

  console.dir(documents, { depth: null });

  for (const document of documents) {
    console.log("Document ID:", document.document_id);
    console.log("Checksum:", document.checksum);
  }
  try {
    const documents = result.ingestionResult.data.documents;

    for (const document of documents) {
      const query = `
                UPDATE documents
                SET
                    checksum = ?,
                    status = ?,
                    chunk_count = ?,
                    ingested_at = NOW(),
                    updated_at = NOW()
                WHERE
                    id = ?
                    AND user_id = ?
                    AND collection_id = ?
            `;

      const values = [
        document.checksum,
        document.status,
        document.chunk_count,
        document.document_id,
        job.data.userId,
        job.data.collectionId,
      ];

      const [updateResult] = await pool.execute<ResultSetHeader>(query, values);

      if (updateResult.affectedRows === 0) {
        console.warn(`No document updated for ID: ${document.document_id}`);
      }
    }
    const [updatedCollection] = await pool.execute<ResultSetHeader>(
      `UPDATE collections SET status = ?
       WHERE id = ? AND user_id = ?`,
      [result.ingestionResult.data.status,job.data.collectionId, job.data.userId],
    );
    if (updatedCollection.affectedRows === 0) {
      console.warn(`No document updated for ID: ${job.data.collectionId}`);
    }
    updateIngestionJobStatus(job.id as string)
    console.log(`Job ${job.id} completed and documents updated`);
  } catch (error) {
    console.error("Failed to update document records:", error);
  }
});
documentWorker.on("failed", async (job, error) => {
    if (!job) return;

    console.error(`Job ${job.id} failed:`, error.message);

    const maxAttempts = job.opts.attempts ?? 1;

    // BullMQ may emit failed for intermediate retry attempts.
    if (job.attemptsMade < maxAttempts) {
        console.log(
            `Job ${job.id} will be retried. Attempt: ${job.attemptsMade}/${maxAttempts}`
        );
        return;
    }

    try {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Mark only unfinished documents belonging to this job as failed.
            await connection.execute(
                `UPDATE ingestion_job_documents
                 SET
                    status = 'failed',
                    error = ?,
                    completed_at = NOW(),
                    updated_at = NOW()
                 WHERE job_id = ?
                   AND status IN ('pending', 'processing')`,
                [error.message, job.id as string]
            );

            await connection.execute(
                `UPDATE ingestion_jobs
                 SET
                    status = 'failed',
                    completed_at = NOW(),
                    updated_at = NOW()
                 WHERE id = ?`,
                [job.id as string]
            );

            await connection.commit();
        } catch (dbError) {
            await connection.rollback();
            throw dbError;
        } finally {
            connection.release();
        }

        console.log(`Job ${job.id} permanently marked as failed`);

    } catch (dbError) {
        console.error(
            "Unable to update ingestion job failure status:",
            dbError
        );
    }
});

documentWorker.on("error", (error) => {
  console.error("Worker error:", error);
});

console.log("Document worker started...");
