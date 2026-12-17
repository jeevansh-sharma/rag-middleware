import multer from "multer";
import path from "node:path";

const storage = multer.memoryStorage();

const allowedExtensions = [".pdf", ".docx", ".txt"];

const allowedMimeTypes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain"
];

const upload = multer({
    storage,
    limits:{
        fileSize: 10*1024*1024,
        files: 1
    },
    fileFilter:(req,file,callback) =>{
        const extension = path.extname(file.originalname).toLowerCase();
        const isAllowedExtenstion = allowedExtensions.includes(extension);
        const isAllowedMimeTypes = allowedMimeTypes.includes(file.mimetype);
        if(isAllowedExtenstion && isAllowedMimeTypes){
            callback(null,true);
        }
        else{
            callback(new Error("Unsupported file type"))
        }
    }
})
export default upload