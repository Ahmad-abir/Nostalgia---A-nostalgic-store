import { verifyAccessToken } from '../utils/auth.js';
import { findUserById } from '../models/user.model.js';
import { AppError } from './errorHandler.js';

function extractBearerToken(req){
    const authHeader = req.headers.authorization;
    if(!authHeader || typeof authHeader !== 'string'){
        throw new AppError('Authorization header is missing', 401, 'UNAUTHORIZED');
    }

    const [scheme,token] = authHeader.trim().split(/\s+/);
    if(scheme !== 'Bearer' || !token){
        throw new AppError('Authorization header must use Bearer scheme', 401, 'UNAUTHORIZED');       
    }
    return token;
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    const payload = verifyAccessToken(token);

    const userId = Number(payload.sub);
    if (!payload.sub || !Number.isInteger(userId) || userId <= 0) {
      throw new AppError('Invalid token subject', 401, 'INVALID_TOKEN');
    }

    const user = await findUserById(userId);
    if (!user) {
      throw new AppError('User account not found', 401, 'UNAUTHORIZED');
    }

    if (user.status !== 'active') {
      throw new AppError('User account is not active', 403, 'ACCOUNT_INACTIVE');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  const normalizedRoles = allowedRoles.map((r) => String(r).toLowerCase());

  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    const userRole = String(req.user.role || '').toLowerCase();
    if (!normalizedRoles.includes(userRole)) {
      return next(
        new AppError('You do not have permission to perform this action', 403, 'FORBIDDEN')
      );
    }

    next();
  };
}

