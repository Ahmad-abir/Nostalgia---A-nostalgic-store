import {env} from '../config/env.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  if (err?.type === 'entity.parse.failed') {
    return new AppError('Invalid JSON payload', 400, 'INVALID_JSON');
  }

  if (err?.code === '23505') {
    return new AppError('Resource already exists', 409, 'DUPLICATE_RESOURCE');
  }
  if (err?.code === '23503') {
    return new AppError('Referenced record does not exist', 400, 'INVALID_REFERENCE');
  }
  if (err?.code === '23514') {
    return new AppError('Value violates database constraint', 400, 'CONSTRAINT_VIOLATION');
  }
  if (err?.code === '22P02') {
    return new AppError('Malformed input syntax', 400, 'INVALID_SYNTAX');
  }

  return new AppError('Internal server error', 500, 'INTERNAL_ERROR');
}

export function errorHandler(err, req, res, next) {
  const appErr = normalizeError(err);

  if (appErr.statusCode >= 500) {
    console.error('Unhandled error:', err);
  }

  const payload = {
    error: {
      code: appErr.code,
      message: appErr.message,
    },
  };

  if (appErr.details) {
    payload.error.details = appErr.details;
  }

  if (env.nodeEnv !== 'production' && !(err instanceof AppError)) {
    payload.error.debugMessage = err?.message;
  }

  res.status(appErr.statusCode).json(payload);
}