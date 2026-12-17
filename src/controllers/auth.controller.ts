import { Request, Response } from "express";
import { getUserById, loginUser, logoutUser, refreshUserToken, signUpUser } from "../config/helpers/auth/authHelper";
import { AuthenticatedRequest } from "../middleware/authMiddleware";

const REFRESH_COOKIE_PATH = "/middleware/v1/auth/api"

const refreshCookieOptions = {
    httpOnly : true,
    secure : process.env.NODE_ENV === "production",
    sameSite : "lax" as const,
    path : REFRESH_COOKIE_PATH,
    maxAge : 7 * 24 * 60 * 60 * 1000
}

export async function signupController(req: Request, res: Response) {
     try {
        const { name, email, password } = req.body;
        //const hashedPassword = await bcrypt.hash(password, 10);
        
         if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string" ||
            !name.trim() ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required"
            });
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email.trim())) {
            return res.status(400).json({
                success: false,
                message: "Invalid email address"
            });
        }
        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters"
            });
        }
        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Password must not exceed 72 bytes"
            });
        }
        if (name.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "Name must not exceed 100 characters"
            });
        }

        if (email.trim().length > 255) {
            return res.status(400).json({
                success: false,
                message: "Email is too long"
            });
        }
        const user = await signUpUser({
            name,email,password
        })
        
        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: user
        });

    }
    catch (error: any){
        if(error.message === "EMAIL_ALREADY_EXISTS"){
            return res.status(409).json({
                success: false,
                message: "Email already exists"
            });
        }
        console.error("Signup error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function loginController(req: Request, res: Response){
    try {
        const {email, password} = req.body;
        if(
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() || 
            !password
        ){
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            })
        }
        
        const result = await loginUser(email,password);
        res.cookie(
            "refreshToken",
            result.refreshToken,
            refreshCookieOptions
        )
        return res.status(200).json({
            success: true,
            message: "Login Successfull",
            data: {
                user: result.user,
                accessToken: result.accessTokens,
                tokenType: "Bearer ",
                expiresIn: 900
            }
        })
    } catch( error : any){
        if (error.message === "INVALID_CREDENTIALS") {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (error.message === "ACCOUNT_DISABLED") {
            return res.status(403).json({
                success: false,
                message: "Account is disabled"
            });
        }

        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    
    }
}

export async function refreshController(req: Request, res: Response){
    try{
        const refreshToken = req.cookies?.refreshToken;
        if(!refreshToken){
            return res.status(401).json({
                success: false,
                message: "Refresh token missing"
            })
        }
        const result = await refreshUserToken(refreshToken)

        res.cookie(
            "refreshToken",
            result.refreshToken,
            refreshCookieOptions
        )
        return res.status(200).json({
            success: true,
            data: {
                accessToken: result.accessToken,
                tokenType: "Bearer ",
                expiresIn: 900
            }
        })

    }catch (error: any) {

        if (error.message === "INVALID_REFRESH_TOKEN") {
            res.clearCookie("refreshToken", {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                path: REFRESH_COOKIE_PATH
            });

            return res.status(401).json({
                success: false,
                message: "Invalid or expired refresh token"
            });
        }

        console.error("Refresh error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }

}

export async function logoutController(req: Request, res: Response){
    try{
    const refreshToken = req.cookies?.refreshToken;
    if(refreshToken){
        await logoutUser(refreshToken)
    }
    res.clearCookie("refreshToken",refreshCookieOptions)
    return res.status(200).json({
        success: true,
        message: "Logged Out Successfully"
    })
}catch(error){
    console.error("logout error :",error);
    return res.status(500).json({
            success: false,
            message: "Unable to logout"
        });
}

}

export async function userByIdController(req: AuthenticatedRequest, res: Response){
    try{
        const user = await getUserById(req.user!.id);

        return res.json({
            success: true,
            data: {user}
        })
    }catch {
        return res.status(401).json({
            success: false,
            message: "User not found"
        });
    }
}