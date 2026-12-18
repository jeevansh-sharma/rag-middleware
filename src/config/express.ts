import express from 'express';
import bodyParser from 'body-parser';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import os from 'os';
import compress from 'compression';
import routes from '../routes/v1/execution';
import authroutes from '../routes/v1/auth';
import dashboardRoutes from '../routes/v1/profile'
import documentRoutes from '../routes/v1/document'
import collectionsRoutes from '../routes/v1/collections'
import progressRoutes from '../routes/v1/internalIngestion'
import ingestionRoutes from '../routes/v1/ingestion'
import cors from 'cors';
import cookieParser from 'cookie-parser';
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'middleware-'));
        cb(null, tmpDir);
    },
    filename: function (req, file, cb) {
        cb(null, file.originalname);
    }
})


// const upload = multer({
//     storage: storage,
//     limits: { fileSize: 10 * 1024 * 1024 }, // Limit file size to 10MB
// })

const app = express();

//app.use(upload.single('file'));

app.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
}))
app.use(compress())
app.use(cookieParser());
app.use(bodyParser.json({limit: "1mb"}));
app.use(bodyParser.urlencoded({ extended: true,limit:
    "1mb"
 }));
app.use("/middleware/v1/in/api", ingestionRoutes);
app.use("/middleware/v1/ex/api", routes);
app.use("/middleware/v1/auth/api", authroutes);
app.use("/middleware/v1/usage/api",dashboardRoutes)
app.use("/middleware/v1/documents/api",documentRoutes)
app.use("/middleware/v1/collections/api",collectionsRoutes);
app.use("/internal",progressRoutes)
export default app;