 import {Queue} from "bullmq";
import redisConnection from "../redis"

export interface DocumentData {
 documentId: string;
        filePath: string;
        originalName: string;
        mimeType: string;
        size: number;

    checksum: string;
    status: string;
}
export interface DocumentJobData {
    userId: number;
    collectionId: string;

    documents: DocumentData[];

    sourceConfig: {
        functionName: string;
        [key: string]: unknown;
    };
    functionName: string;
    vectorCollections: string;
}

export const documentQueue = new Queue<DocumentJobData>("document-processing",{
    
        connection: redisConnection,
        defaultJobOptions: {
            attempts: 3,
            backoff: {
                type: "exponential",
                delay: 2000,
            },
            removeOnComplete: 100,
            removeOnFail: 500,
        }
    
})