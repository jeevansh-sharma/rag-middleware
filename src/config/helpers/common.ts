import jwt from "jsonwebtoken";
import crypto from "crypto";

const ACCESS_TOKEN_EXPIRY = process.env.JWT_ACCESS_EXPIRES_IN || "15m";
const accessSecret = process.env.JWT_ACCESS_SECRET || crypto.randomBytes(64).toString("hex"); 
export function generateAccessToken(userId: number) {
    return jwt.sign({
        sub: String(userId),
    }, accessSecret, {
        expiresIn: ACCESS_TOKEN_EXPIRY as jwt.SignOptions["expiresIn"],
        issuer: "rag-middleware",
        audience: "rag-platform",
    })
}

export function generateRefreshToken() {
    return crypto.randomBytes(64).toString("hex");
}

export function hasRefreshToken(token: string){
    return crypto.createHash("sha256").update(token).digest("hex");
}