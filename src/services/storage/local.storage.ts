import { StorageService } from "./storage.interface";
import path from "node:path";
import fs from "node:fs/promises"
import { randomUUID } from "node:crypto";
class LocalStorageService implements StorageService {
    private readonly uploadDirectory = path.resolve(
        process.cwd(),
        "uploads",
        "documents"
    )
    async save(file: Express.Multer.File, userId: number,collectionsId:string):Promise<string> {
        const userDirectory = path.join(this.uploadDirectory,String(userId),String(collectionsId))
        await fs.mkdir(userDirectory,{recursive: true});
        const extension = path.extname(file.originalname).toLocaleLowerCase();
        const storedName = `${randomUUID()}${extension}`;
        const destination = path.join(userDirectory,storedName);
        
        await fs.writeFile(destination, file.buffer)
        return destination
    }
    async delete(filePath: string):Promise<void> {
        const resolvedPath = path.resolve(filePath);
        const relativePath = path.relative(this.uploadDirectory,resolvedPath);

        if(!relativePath ||relativePath.startsWith("..") || path.isAbsolute(relativePath)){
            throw new Error("invalid file path");
        }
        try {
        await fs.unlink(resolvedPath);
    } catch (error) {
        if (
            (error as NodeJS.ErrnoException).code !== "ENOENT"
        ) {
            throw error;
        }
    }
    }
}

export const localStorageService = new LocalStorageService();