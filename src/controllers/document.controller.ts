import { Response } from "express";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { deleteDocumentById, listUploadedFileById, listUploadedFiles, uploadDocument } from "../config/helpers/documents/documentHelpter";

export async function documentUploadController(req: AuthenticatedRequest,res:Response){
    const userId = req.user!.id;
    const {collectionId} = req.params;
    try{
        if(!req.file){
            return res.status(400).json({
                success: false,
                message: "Please upload a document"
            })
        }
        const document = await uploadDocument(userId,collectionId as string,req.file);
        return res.status(201).json({
            success: true,
            message: "Document uploaded successfully",
            data: document
        })
    } catch(error){
        const message =
            error instanceof Error ? error.message : "";

        if (message === "COLLECTION_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Collection not found"
            });
        }

        if (message === "COLLECTION_NOT_AVAILABLE") {
            return res.status(409).json({
                success: false,
                message: "Collection is being deleted"
            });
        }

        if (message === "COLLECTION_PROCESSING") {
            return res.status(409).json({
                success: false,
                message: "Cannot upload documents while collection is processing"
            });
        }

        if (message === "COLLECTION_DOCUMENT_LIMIT_REACHED") {
            return res.status(409).json({
                success: false,
                message: "A collection can contain a maximum of 5 documents"
            });
        }

        console.error("Document upload error:", error);
        return res.status(500).json({
            success: false,
            message: "Document upload is unsuccessfull"
        })
    }

}

export async function documentListController(req: AuthenticatedRequest,res: Response){
    try{
        const userId = req.user!.id;
        const {collectionId} = req.params;
        const page = Math.max(
            1,Number.parseInt(req.query.page as string ,10) || 1
        )
        const limit = Math.min(
            100,Math.max(1, Number.parseInt(req.query.limit as string ,10)) || 10
        );
        const result = await listUploadedFiles(userId,page,limit,collectionId as string);
        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Collection not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: result.documents,
            stats: result.stats,
            pagination: result.pagination
        })
    }catch(error){
        console.log(error);
        return res.status(500).json({
            success: false,
            message: "Not able to fetch documents"
        })
    }
}
export async function documentListControllerById(req: AuthenticatedRequest,res: Response){
    try{
        const userId = req.user!.id;
        const {collectionId , id} = req.params
        console.log(collectionId,id, "jhere reached")
        if(id == null){
            throw Error(
                "DocumentId not provided"
            )
        }
        const result = await listUploadedFileById(id as string,userId,collectionId as string);
        if (!result) {
                return res.status(404).json({
                    success: false,
                    message: "Document not found"
                });
            }

        return res.status(200).json({
            success: true,
            data: result,
        })
    }catch(error){
        console.log(error);
        return res.status(500).json({
            success: false,
            message: error
        })
    }
}

export async function deleteDocumentByIdController(
    req: AuthenticatedRequest,
    res: Response
) {
    try {
        const { collectionId, id } = req.params;
        console.log(collectionId,id,"bvodsfsfasdfs")
        const result = await deleteDocumentById(
            collectionId as string,
            id as string,
            req.user!.id
        );
        

        if (!result) {
            return res.status(404).json({
                success: false,
                message: "Document not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Document deleted successfully",
            data: result,
        });
    } catch (error) {
        console.error("Delete document error:", error);

        if (error instanceof Error) {
            if (error.message === "COLLECTION_NOT_AVAILABLE") {
                return res.status(409).json({
                    success: false,
                    message: "Collection is currently unavailable",
                });
            }

            if (error.message === "DOCUMENT_PROCESSING") {
                return res.status(409).json({
                    success: false,
                    message: "Cannot delete a document while it is processing",
                });
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to delete document",
        });
    }
}
    