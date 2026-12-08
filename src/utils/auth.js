import bcrypt from 'bcrypt';
import {env} from '../config/env.js'
import jwt from 'jsonwebtoken';
import {AppError} from '../middleware/errorHandler.js'

export async function hashPassword(plainPassword){
    return bcrypt.hash(plainPassword,env.auth.bcryptRounds);
}

export async function verifyPassword(plainPass,passHash){
    return bcrypt.compare(plainPass,passHash);
}

export function signAccessToken(user) {
    const expiresIn = env.auth.jwtExpiresIn || '1h';
    return jwt.sign(
        {
            sub: String(user.id),
            role: user.role
        },
        env.auth.jwtSecret,
        {expiresIn}
    );
}

export function verifyAccessToken(token){
    try{
        return jwt.verify(token,env.auth.jwtSecret);
    }catch(err){
        if(err?.name === 'TokenExpiredError'){
            throw new AppError('Authentication token has expired', 401, 'TOKEN_EXPIRED');
        }
    }
    throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN')
}