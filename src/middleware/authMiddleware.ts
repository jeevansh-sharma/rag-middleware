import type {Request, Response, NextFunction} from "express";
import jwt from "jsonwebtoken";

export interface AuthenticatedRequest extends Request {
    user ?: {
        id: number;
    }
}

export function authenticate(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
){
    try {
        const authHeader = req.headers.authorization;

        if(!authHeader || !authHeader.startsWith("Bearer ")){
            return res.status(401).json({
                success: false,
                message: "Access token missing"
            })
        }
        const token = authHeader.split(" ")[1];
        const secret = process.env.JWT_ACCESS_SECRET;

        if(!secret){
            throw new Error("JWT secret key is not configured")
        }

        const decoded = jwt.verify(token,secret,{
            issuer: "rag-middleware",
            audience: "rag-platform"
        })

        if(typeof decoded === "string" || !decoded.sub){
            return res.status(401).json({
                success: false,
                message: "Invalid access token"
            })
        }

        const userId = Number(decoded.sub);
        if (!Number.isSafeInteger(userId) || userId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid access token"
            });
        }
        req.user = {id : userId};
        next();

    }catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired access token"
        });
    }
}