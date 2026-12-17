 import {Queue} from "bullmq";
import redisConnection from "../redis"

export interface DocumentJobData{
    userId : number;
    collectionId: string;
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