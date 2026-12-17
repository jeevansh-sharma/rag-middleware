import brcypt from "bcrypt";
import pool from "../../../config/database";
import { RowDataPacket } from "mysql2";
import { generateAccessToken, generateRefreshToken, hasRefreshToken } from "../common";

interface SignupInput {
    name: string;
    email: string;
    password: string;
}

interface UserRow extends RowDataPacket{
    id: number;
    name: string;
    email: string;
    password_hash: string;
    status: string;
}

interface UserId extends RowDataPacket{
    id: number;
}

interface RefreshToken extends RowDataPacket{
    id: number;
    user_id: number;
    expires_at: Date;
    revoked_at: Date | null;
}

const JWT_REFRESH_EXPIRES_DAYS = Number(process.env.JWT_REFRESH_EXPIRES_DAYS) || 7

export async function signUpUser(input: SignupInput) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        
        const name = input.name.trim();
        const email = input.email.trim();
        
        const [existingUser]:any[] = await connection.execute(
            "SELECT id FROM users WHERE email = ? LIMIT 1",
            [email]
        );
 
        if(existingUser.length > 0) {
            throw new Error("EMAIL_ALREADY_EXISTS");
        }
        const passwordHash = await brcypt.hash(input.password, 12);

        const [userResult]: any[] = await connection.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            [name, email, passwordHash]
        );
        const userId = userResult.insertId;
        
        await connection.execute(
            "INSERT INTO user_usage (user_id) Values (?)",
            [userId]
        )

        await connection.commit();

        return {
            id: userId,
            name,
            email
        
        }
    } catch (error){
        await connection.rollback();
       throw error;
    } 
    finally {
        connection.release();
    }
}

export async function loginUser(email: string, password: string){
    const [rows] = await pool.execute<UserRow[]>(
        `SELECT id, name, email, password_hash, status
         FROM users
         WHERE email = ?
         LIMIT 1`,
         [email.trim().toLocaleLowerCase()]
    )
    const user = rows[0];
    if(!user || !(await brcypt.compare(password, user.password_hash))){
        throw new Error("INVALID_CREDENTIALS")
    }
    if(user.status !== "active"){
        throw new Error("ACCOUNT_DISABLED")
    }
    const accessTokens = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hasRefreshToken(refreshToken);

    const expiresAt = new Date(Date.now() + JWT_REFRESH_EXPIRES_DAYS *24*60*60*1000)
    await pool.execute(
        `INSERT INTO refresh_tokens
         (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [user.id, refreshTokenHash, expiresAt]
    )

    return {
        user: {
            id: user.id,
            name: user.name,
            email: user.email
        },
        accessTokens,
        refreshToken
    }

}

export async function refreshUserToken(token: string){
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const tokenHash = hasRefreshToken(token);
        const [tokenRows] = await connection.execute<RefreshToken[]>(
            `SELECT id, user_id, expires_at, revoked_at
             FROM refresh_tokens
             WHERE token_hash = ?
            `,
            [tokenHash]
        )
        const storedToken = tokenRows[0];
        console.log(tokenHash,"token is hashed and found in db",storedToken)
        if (
            !storedToken ||
            storedToken.revoked_at ||
            new Date(storedToken.expires_at).getTime() <= Date.now()
        ) {
            console.log("error not token in db")
            throw new Error("INVALID_REFRESH_TOKEN");
        }
        const [userRows] = await connection.execute<UserId[]>(
            `SELECT id,status
             FROM users
             WHERE id = ?
             LIMIT 1`,
            [storedToken.user_id]
        )
        const user = userRows[0];
        if(!user || user.status !== "active"){
            throw new Error("INVALID_REFRESH_TOKEN");
        }

        await connection.execute(
            `UPDATE refresh_tokens
             SET revoked_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [storedToken.id]
        )

        const accessToken = generateAccessToken(user.id);
        const refreshToken = generateRefreshToken();
        const newRefreshTokenHash = hasRefreshToken(refreshToken);

        const expiresAt = new Date(
            Date.now() + JWT_REFRESH_EXPIRES_DAYS *24*60*60*1000
        )

        await connection.execute(
            `INSERT INTO refresh_tokens
             (user_id, token_hash, expires_at)
             VALUES (?, ?, ?)`,
            [user.id, newRefreshTokenHash, expiresAt]
        )

        await connection.commit();
        return {
            accessToken,
            refreshToken
        }

    } catch(error){
        await connection.rollback();
        throw error;
    } finally{
        connection.release();
    }
}

export async function logoutUser(token: string){
    const tokenHash = hasRefreshToken(token)
    await pool.execute(
        `UPDATE refresh_tokens
         SET revoked_at = CURRENT_TIMESTAMP
         WHERE token_hash = ?
         AND revoked_at IS NULL`,
        [tokenHash]
    )
}

export async function getUserById(userId : number){
    const [rows] = await pool.execute<UserRow[]>(
        `SELECT id, name, email, password_hash, status
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [userId]
    );

    const user = rows[0];

    if (!user || user.status !== "active") {
        throw new Error("USER_NOT_FOUND");
    }

    return {
        id: user.id,
        name: user.name,
        email: user.email
    };
}