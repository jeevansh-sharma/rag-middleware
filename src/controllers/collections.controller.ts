import { Request, Response } from "express";
import { ProcessingMode } from "../types/collection.types";
import { createCollection, deleteCollection, getCollection, getCollectionsById, updateCollections } from "../config/helpers/collections/collectionHelpers";
import { AuthenticatedRequest } from "../middleware/authMiddleware";



const validProcessingModes: ProcessingMode[] = [
    "batch",
    "microbatch"
];

export async function createCollectionController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const { name, description, processingMode } = req.body;

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Collection name is required"
            });
        }

        if (name.trim().length > 255) {
            return res.status(400).json({
                success: false,
                message: "Collection name cannot exceed 255 characters"
            });
        }

        if (
            processingMode !== undefined &&
            !validProcessingModes.includes(processingMode)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid processing mode"
            });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Description must be a string"
            });
        }

        const collection = await createCollection(req.user!.id, {
            name,
            description,
            processingMode
        });

        return res.status(201).json({
            success: true,
            message: "Collection created successfully",
            data: collection
        });
    } catch (error) {
        console.error("Create collection error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create collection"
        });
    }
}

export async function getCollectionsController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(
            50,
            Math.max(1, Number(req.query.limit) || 10)
        );

        const result = await getCollection(
            req.user!.id,
            page,
            limit
        );

        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error("Get collections error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch collections"
        });
    }
}

export async function getCollectionByIdController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const collection = await getCollectionsById(
            req.user!.id,
            req.params.id as string
            
        );

        if (!collection) {
            return res.status(404).json({
                success: false,
                message: "Collection not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: collection
        });
    } catch (error) {
        console.error("Get collection error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch collection"
        });
    }
}

export async function updateCollectionController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const { name, description, processingMode } = req.body;

        if (
            name !== undefined &&
            (typeof name !== "string" ||
                !name.trim() ||
                name.trim().length > 255)
        ) {
            return res.status(400).json({
                success: false,
                message: "Name must be between 1 and 255 characters"
            });
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Description must be a string"
            });
        }

        if (
            processingMode !== undefined &&
            !validProcessingModes.includes(processingMode)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid processing mode"
            });
        }

        const collection = await updateCollections(
            req.user!.id,
            req.params.id as string,
            
            {
                name,
                description,
                processingMode
            }
        );

        if (!collection) {
            return res.status(404).json({
                success: false,
                message: "Collection not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Collection updated successfully",
            data: collection
        });
    } catch (error) {
        console.error("Update collection error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update collection"
        });
    }
}

export async function deleteCollectionController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const deleted = await deleteCollection(
            req.params.id as string,
            req.user!.id
        );

        if (!deleted) {
            return res.status(404).json({
                success: false,
                message: "Collection not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Collection deleted successfully"
        });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "";

        if (message.startsWith("COLLECTION_NOT_EMPTY:")) {
            return res.status(409).json({
                success: false,
                message: message.replace("COLLECTION_NOT_EMPTY: ", "")
            });
        }

        console.error("Delete collection error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete collection"
        });
    }
}