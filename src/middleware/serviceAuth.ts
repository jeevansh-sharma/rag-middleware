import { Request, Response, NextFunction } from "express";

export const serviceAuth = (
    req: Request,
    res: Response,
    next: NextFunction
)=> {
    const serviceToken = process.env.INTERNAL_SERVICE_TOKEN

    if(!serviceToken){
        console.error("INTERNAL_SERVICE_TOKEN not configureed")

    
    return res.status(500).json({
        success: false,
        message: "Internal service authentication is not configured"
    })}

    const authorization = req.headers.authorization
    if(!authorization || !authorization.startsWith("Bearer ")){
        return res.status(401).json({
            success: false,
            message: "Missing service authorization"
        })
    }
    const token = authorization.slice(7)

    if(token !== serviceToken){
        return res.status(403).json({
            success: false,
            message:"Invalid service token"
        })
    }
    next()
}