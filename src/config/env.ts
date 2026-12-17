import path from 'path';
import dotenv, { config } from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

export const port = process.env.PORT || 3000;
export const env = process.env.NODE_ENV || 'development';