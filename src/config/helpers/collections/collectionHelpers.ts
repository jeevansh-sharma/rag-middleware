import { randomUUID } from "node:crypto";
import { Collection, CollectionRow, CreateCollectionInput, PaginatedCollections, UpdateCollectionInput } from "../../../types/collection.types";
import pool from "../../database";
import { ResultSetHeader, RowDataPacket } from "mysql2";
interface CreateData{
    success: string;
    message?: string;
}
const mapCollection = (row: CollectionRow): Collection => ({
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    processingMode: row.processing_mode,
    status: row.status,
    documentCount: row.document_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at
});

export async function createCollection(userId: number, input: CreateCollectionInput):Promise<Collection>{
    const id = randomUUID();
    await pool.execute<ResultSetHeader>(`INSERT INTO collections
            (id, user_id, name, description, processing_mode)
         VALUES (?, ?, ?, ?, ?)`,
        [
            id,
            userId,
            input.name.trim(),
            input.description ?? null,
            input.processingMode ?? "microbatch"
        ]);
    const collection = await getCollectionsById(userId,id);
    if(!collection){
        throw new Error("failed to create colection");
    }

    return collection
}

export async function getCollection(userId: number, page= 1,limit = 10):Promise<PaginatedCollections>{
    const offset = (page -1 ) * limit;
    const [countRows] = await pool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total
         FROM collections
         WHERE user_id = ?`,
        [userId]
    )
    const total = Number(countRows[0].total);
    
    const [rows] = await pool.execute<CollectionRow[]>(
        `SELECT
            c.id,
            c.user_id,
            c.name,
            c.description,
            c.processing_mode,
            c.status,
            c.created_at,
            c.updated_at,
            COUNT(d.id) AS document_count
         FROM collections c
         LEFT JOIN documents d ON d.collection_id = c.id
         WHERE c.user_id = ?
         GROUP BY
            c.id,
            c.user_id,
            c.name,
            c.description,
            c.processing_mode,
            c.status,
            c.created_at,
            c.updated_at
         ORDER BY c.created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, limit, offset]

    )
    return {
        collections: rows.map(mapCollection),
        pagination: {
            page,limit,total,totalPages:Math.ceil(total/limit)
        }
    }

}
export async function getCollectionsById(userId: number,collectionId: string):Promise<Collection|null>{
   
const [rows] = await pool.execute<CollectionRow[] & RowDataPacket[]>(
        `SELECT
            c.id,
            c.user_id,
            c.name,
            c.description,
            c.processing_mode,
            c.status,
            c.created_at,
            c.updated_at,
            COUNT(d.id) AS document_count
         FROM collections c
         LEFT JOIN documents d ON d.collection_id = c.id
         WHERE c.id = ? AND c.user_id = ?
         GROUP BY
            c.id,
            c.user_id,
            c.name,
            c.description,
            c.processing_mode,
            c.status,
            c.created_at,
            c.updated_at`,
        [collectionId, userId]
    );

    if (rows.length === 0) {
        return null;
    }

    return mapCollection(rows[0]);
    
}

export async function updateCollections(userId:number,collectionsId:string,input:UpdateCollectionInput):Promise<Collection|null>{

    const existing = await getCollectionsById(userId,collectionsId);
    if(!existing){
        return null
    }
    const updates: string[] = [];
    const values: any[] = [];
    
    if (input.name !== undefined) {
        updates.push("name = ?");
        values.push(input.name.trim());
    }

    if (input.description !== undefined) {
        updates.push("description = ?");
        values.push(input.description);
    }

    if (input.processingMode !== undefined) {
        updates.push("processing_mode = ?");
        values.push(input.processingMode);
    }

    if (updates.length === 0) {
        return existing;
    }
    values.push(collectionsId,userId);
    await pool.execute<ResultSetHeader>(
        `UPDATE collections
         SET ${updates.join(", ")}
         WHERE id = ? AND user_id = ?`,
        values
    )
    return getCollectionsById(userId,collectionsId)

}
export async function deleteCollection(
    collectionId: string,
    userId: number
): Promise<boolean> {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        // Lock the collection while checking whether it contains documents.
        const [collectionRows] = await connection.execute<RowDataPacket[]>(
            `SELECT id
             FROM collections
             WHERE id = ? AND user_id = ?
             FOR UPDATE`,
            [collectionId, userId]
        );

        if (collectionRows.length === 0) {
            await connection.rollback();
            return false;
        }

        const [documentRows] = await connection.execute<RowDataPacket[]>(
            `SELECT COUNT(*) AS total
             FROM documents
             WHERE collection_id = ? AND user_id = ?`,
            [collectionId, userId]
        );

        const documentCount = Number(documentRows[0].total);

        if (documentCount > 0) {
            await connection.rollback();
            throw new Error(
                "COLLECTION_NOT_EMPTY: Delete its documents before deleting the collection."
            );
        }

        await connection.execute(
            `DELETE FROM collections
             WHERE id = ? AND user_id = ?`,
            [collectionId, userId]
        );

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}