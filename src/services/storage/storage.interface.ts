export interface StorageService {
    save(file: Express.Multer.File,
        userId: number,
        collectionsId: string
    ): Promise<string>;

    delete(filePath: string): Promise<void>;
}