import { RowDataPacket } from "mysql2";

export type ProcessingMode = "batch" | "microbatch";

export type CollectionStatus =
    | "created"
    | "uploaded"
    | "queued"
    | "processing"
    | "completed"
    | "failed"
    | "deleting";

export interface CreateCollectionInput {
    name: string;
    description?: string | null;
    processingMode?: ProcessingMode;
}

export interface UpdateCollectionInput {
    name?: string;
    description?: string | null;
    processingMode?: ProcessingMode;
}

export interface Collection {// so for codebasewe will be using this one 
    id: string;
    userId: number;
    name: string;
    description: string | null;
    processingMode: ProcessingMode;
    status: CollectionStatus;
    createdAt: Date;
    updatedAt: Date;
    documentCount: number;
}

export interface CollectionRow extends RowDataPacket{ //so from sql table we will get this _
    id: string;
    user_id: number;
    name: string;
    description: string | null;
    processing_mode: ProcessingMode;
    status: CollectionStatus;
    document_count: number;
    created_at: Date;
    updated_at: Date;
}

export interface CollectionPagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface PaginatedCollections {
    collections: Collection[];
    pagination: CollectionPagination;
}