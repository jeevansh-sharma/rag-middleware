import { DocumentJobData, documentQueue } from "./document.queue";
import { randomUUID } from "node:crypto";
import pool from "../database";
import { connect } from "node:http2";
export const addDocumentProcessingJob = async(data: DocumentJobData) => {
   const jobId = randomUUID()
   const connection = await pool.getConnection()

   try{
      await connection.beginTransaction();
      await connection.execute(
            `INSERT INTO ingestion_jobs
                (id, user_id, collection_id, status, total_documents)
             VALUES (?, ?, ?, 'queued', ?)`,
            [
                jobId,
                data.userId,
                data.collectionId,
                data.documents.length
            ]
         );
      for(const document of data.documents){
         await connection.execute(
                `INSERT INTO ingestion_job_documents
                    (job_id, document_id,original_name,status)
                 VALUES (?, ?,?,'pending')`,
                [jobId, document.documentId, document.originalName]
            );
      }
      await connection.commit();
   }
    catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }

   try {
        await documentQueue.add(
            "process-document",
            data,
            { jobId }
        );
    } catch (error) {
        // Queue insertion failed; reflect that in MySQL.
        await pool.execute(
            `UPDATE ingestion_jobs
             SET status = 'failed', completed_at = NOW()
             WHERE id = ?`,
            [jobId]
        );

        throw error;
    }

   return {
    jobId: jobId,
    collectionId: data.collectionId
   }
}