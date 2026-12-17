import {port} from './config/env';

import app from './config/express';
import redisConnection from "./config/redis.js";

// const testRedis = async () => {
//     try {
//         const result = await redisConnection.ping();
//         console.log("Redis ping response:", result);
//     } catch (error) {
//         console.error("Redis test failed:", error);
//     } finally {
//         await redisConnection.quit();
//     }
// };
// testRedis();
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

export default app;
