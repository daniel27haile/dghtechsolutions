import { Request, Response, NextFunction } from 'express';

const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction): void => {
  let statusCode: number = err.statusCode || err.status || 500;
  let message: string = err.message || 'Internal server error';

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = 400;
    const field = Object.keys(err.keyValue ?? { value: '' })[0];
    message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((e: any) => e.message).join(', ');
  }

  // Mongoose cast error (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}`;
  }

  // Malformed JSON body
  if (err.type === 'entity.parse.failed') { statusCode = 400; message = 'Malformed JSON body'; }
  if (err.type === 'entity.too.large')   { statusCode = 413; message = 'Request body too large'; }

  // JWT errors
  if (err.name === 'JsonWebTokenError') { statusCode = 401; message = 'Invalid token'; }
  if (err.name === 'TokenExpiredError') { statusCode = 401; message = 'Token expired'; }

  // Server errors are always logged; their internals are never sent to clients in production.
  if (statusCode >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl.split('?')[0]} → ${statusCode} (request ${res.locals.requestId ?? '-'}):`, err?.stack || err);
    if (process.env.NODE_ENV === 'production') message = 'Internal server error';
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

export default errorHandler;
