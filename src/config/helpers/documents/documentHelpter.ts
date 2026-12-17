import { randomUUID } from "node:crypto";
import { localStorageService } from "../../../services/storage/local.storage";
import path from "node:path";
import pool from "../../database";
import { ResultSetHeader, RowDataPacket } from "mysql2";
import { PagePromise } from "openai";
import upload from "../../multer";
import { getCollectionsById } from "../collections/collectionHelpers";

const MAX_DOCUMENTS_PER_COLLECTION = 5;

export interface DocumentRow extends RowDataPacket {
  id: string;
  user_id: string;
  collection_id: string;
  original_name: string;
  stored_name: string;
  file_path: string;
  mime_type: string;
  file_size: number;
  status: string;
}
interface DocumentStats extends RowDataPacket {
    total : number;
    completed: number;
    uploaded: number;
    failed: number;
    processing : number;
}
export type DocumentStatus =
    | "uploaded"
    | "processing"
    | "completed"
    | "failed";

export async function uploadDocument(
  userId: number,
  collectionsId: string,
  file: Express.Multer.File,
) {
  let savedFilePath: string | null = null;

  const connection = await pool.getConnection();


  try {
    
    await connection.beginTransaction();
    const [collectionRows] =
            await connection.execute<RowDataPacket[]>(
                `SELECT id, status
                 FROM collections
                 WHERE id = ? AND user_id = ?
                 FOR UPDATE`,
                [collectionsId, userId]
            );

        if (collectionRows.length === 0) {
            throw new Error("COLLECTION_NOT_FOUND");
        }

        const collection = collectionRows[0];

        // 2. Validate collection state.
        if (collection.status === "deleting") {
            throw new Error("COLLECTION_NOT_AVAILABLE");
        }

        if (
            collection.status === "queued" ||
            collection.status === "processing"
        ) {
            throw new Error("COLLECTION_PROCESSING");
        }
    const [countRows] = await connection.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total
                 FROM documents
                 WHERE collection_id = ? AND user_id = ?`,
                [collectionsId, userId]
    )
    const documentCount = Number(countRows[0].total);
    if(documentCount >= MAX_DOCUMENTS_PER_COLLECTION){
        throw new Error("COLLECTION_DOCUMENT_LIMIT_REACHED");
    }
    savedFilePath = await localStorageService.save(file, userId,collectionsId);
    const storedName = path.basename(savedFilePath);
  const documentId =  randomUUID();
   
    await connection.execute(
      `INSERT INTO documents (
                    id,
                    user_id,
                    collection_id,
                    original_name,
                    stored_name,
                    file_path,
                    mime_type,
                    file_size,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?,?)
            `,
      [
        documentId,
        userId,
        collectionsId,
        file.originalname,
        storedName,
        savedFilePath,
        file.mimetype,
        file.size,
        "uploaded",
      ],
    );
    await connection.execute(
            `UPDATE collections
             SET status = 'uploaded'
             WHERE id = ? AND user_id = ?`,
            [collectionsId, userId]
        );

        await connection.commit();
    return {
      id: documentId,
      collectionsId,
      originalName: file.originalname,
      storedName,
      mimeType: file.mimetype,
      fileSize: file.size,
      status: "uploaded",
    };
  } catch (error) {
    // 5. If DB insertion fails, clean up saved file
    await connection.rollback();
    if (savedFilePath) {
      try {
        await localStorageService.delete(savedFilePath);
      } catch (cleanupError) {
        console.error("Failed to clean up uploaded file:", cleanupError);
      }
    }

    throw error;
  }finally{
    connection.release();
  }
}

export async function listUploadedFiles(userId : number, page: number, limit: number, collectionId: string){
    try{
       const offset = (page - 1) * limit;
       
       const [collectionRows] = await pool.execute<RowDataPacket[]>(
        `SELECT id
         FROM collections
         WHERE id = ? AND user_id = ?`,
        [collectionId, userId]
    );
    console.log("dfdf",collectionRows.length)
    if (collectionRows.length === 0) {
        return null;
    }
       const [aggregatedStats] = await pool.execute<DocumentStats[]>(
        `SELECT
    COUNT(*) AS total,
    SUM(status = 'completed') AS completed,
    SUM(status = 'processing') AS processing,
    SUM(status = 'uploaded') AS uploaded,
    SUM(status = 'failed') AS failed
FROM documents
WHERE collection_id = ?
  AND user_id = ?`,[collectionId,userId]
       )

      
       const total = aggregatedStats[0].total;
       //console.log(total,"fdfsddsf")
       const [rows] = await pool.execute<DocumentRow[]>(
      `Select id,
      collection_id as collectionId,
                original_name as originalName,
                stored_name,
                mime_type,
                file_size,
                status,
                created_at
 from documents where user_id = ? and collection_id = ?
                order by created_at DESC LIMIT ? OFFSET ?
            `,[userId,collectionId,limit, offset]);

        return {
            documents: rows.map((row) => ({
                id: row.id,
                collectionId: row.collectionId,
                originalName: row.originalName,
                storedName: row.stored_name,
                mimeType: row.mime_type,
                fileSize: row.file_size,
                status: row.status,
                createdAt: row.created_at
            })),
            stats :{
               total: aggregatedStats[0].total,
               failed: aggregatedStats[0].failed,
               processing: aggregatedStats[0].processing,
               uploaded: aggregatedStats[0].uploaded,
               completed: aggregatedStats[0].completed
            },
            pagination: {
                page,
                limit,
                total,
                totalPage: Math.ceil(total/limit)
            }
        }
    }catch(error){
        console.log("eror in fecthing the documents",error);
        throw error
    }
}

export async function listUploadedFileById(documentId: string, userId: number,collectionId : string){
    const [rows] = await pool.execute<DocumentRow[]>(
            `SELECT
                id,
                collection_id,
                original_name,
                stored_name,
                mime_type,
                file_size,
                status,
                created_at,
                ingested_at,
                chunk_count,
                checksum
             FROM documents
             WHERE id = ? AND user_id = ? AND collection_id = ?
             LIMIT 1`,
            [documentId, userId, collectionId]
        );

        if (rows.length === 0) {
            return null;
        }

        const row = rows[0];
        return {
            id: row.id,
            collectionId: row.collectionId,
                originalName: row.originalName,
                storedName: row.stored_name,
                mimeType: row.mime_type,
                fileSize: row.file_size,
                status: row.status,
                createdAt: row.created_at,
                checkSum: row.checksum,
                chunkCount: row.chunk_count,
                ingestedAt: row.ingested_at

        }
}

// export async function deleteUploadedFileById(documentId: string,userId: number){
//   const [rows] = await pool.execute<RowDataPacket[]>(`SELECT id,
//                     user_id,
//                     original_name,
//                     stored_name,
//                     file_path,
//                     mime_type,
//                     file_size,
//                     status
//          FROM documents
//          WHERE id = ? AND user_id = ?`,
//         [documentId, userId])
//   if(rows.length ==0){
//     return null;
//   }
//   const document = rows[0];


//   try {
//      await pool.execute(`DELETE FROM documents
//          WHERE id = ? AND user_id = ?`,
//         [documentId, userId])
//   }catch(error){
//     console.log(error,"not able to delete from database")
//     return null;
//   }
//   try{
//     await localStorageService.delete(document.file_path);
//   }catch(error){
//     console.log(error,"not able to delete from local storage");
//     await pool.execute(
//       `INSERT INTO documents (
//                     id,
//                     user_id,
//                     original_name,
//                     stored_name,
//                     file_path,
//                     mime_type,
//                     file_size,
//                     status
//                 )
//                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
//             `,
//       [
//         documentId,
//         userId,
//         document.original_name,
//         document.stored_name,
//         document.file_path,
//         document.mime_type,
//         document.file_size,
//         document.status,
//       ],
//     );
//   }
 

// return {id: documentId}
// }


export async function deleteDocumentById(
    collectionId: string,
    documentId: string,
    userId: number
) {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Verify collection ownership and lock it
        const [collectionRows] = await connection.execute<RowDataPacket[]>(
            `SELECT id, status
             FROM collections
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [collectionId, userId]
        );

        if (collectionRows.length === 0) {
            await connection.rollback();
            return null;
        }

        const collection = collectionRows[0];

        if (
            collection.status === "queued" ||
            collection.status === "processing" ||
            collection.status === "deleting"
        ) {
            throw new Error("COLLECTION_NOT_AVAILABLE");
        }

        // Fetch the document within this collection
        const [documentRows] = await connection.execute<RowDataPacket[]>(
            `SELECT id, file_path, status
             FROM documents
             WHERE id = ?
               AND collection_id = ?
               AND user_id = ?
             FOR UPDATE`,
            [documentId, collectionId, userId]
        );

        if (documentRows.length === 0) {
            await connection.rollback();
            return null;
        }

        const document = documentRows[0];

        if (document.status === "processing") {
            throw new Error("DOCUMENT_PROCESSING");
        }

        // Delete the physical file
        await localStorageService.delete(document.file_path);

        // Delete the database record
        await connection.execute(
            `DELETE FROM documents
             WHERE id = ?
               AND collection_id = ?
               AND user_id = ?`,
            [documentId, collectionId, userId]
        );

        // Recalculate collection status
        const [remainingRows] = await connection.execute<RowDataPacket[]>(
            `SELECT COUNT(*) AS total
             FROM documents
             WHERE collection_id = ? AND user_id = ?`,
            [collectionId, userId]
        );

        const remainingDocuments = Number(remainingRows[0].total);

        if (remainingDocuments === 0) {
            await connection.execute(
                `UPDATE collections
                 SET status = 'created'
                 WHERE id = ? AND user_id = ?`,
                [collectionId, userId]
            );
        }

        await connection.commit();

        return {
            id: documentId,
            collectionId,
            remainingDocuments,
        };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function updateDocumentStatus(documentId: string,userId: number,status:DocumentStatus,errorMessage: string| null = null) {
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE documents
         SET status = ?, error_message = ?
         WHERE id = ? AND user_id = ?`,
        [status, errorMessage, documentId, userId]

  )
  return result.affectedRows > 0;

}
