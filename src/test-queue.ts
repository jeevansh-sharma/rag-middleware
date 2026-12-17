
import { addDocumentProcessingJob } from "./config/queue/document.proucer.js";
import redisConnection from "./config/redis.js";

// const testQueue = async () => {
//     try {
//         const result = await addDocumentProcessingJob({
//             documentId: "test-document-001",
//             userId: 1,
//             filePath: "/tmp/test.pdf",
//             originalName: "test.pdf",
//         });

//         console.log("Job added:", result);
//     } catch (error) {
//         console.error("Queue test failed:", error);
//     } finally {
//         await redisConnection.quit();
//     }
// };

// testQueue();
