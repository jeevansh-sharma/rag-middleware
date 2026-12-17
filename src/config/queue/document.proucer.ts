import { DocumentJobData, documentQueue } from "./document.queue";

export const addDocumentProcessingJob = async(data: DocumentJobData) => {
   const job = await documentQueue.add("process-document",data,{
    jobId: data.collectionId +Date.now()+String(data.userId)
   })
   return {
    jobId: job.id,
    collectionId: data.collectionId
   }
}