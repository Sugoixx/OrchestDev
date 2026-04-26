import { Request, Response, NextFunction } from "express";
import logger from "../../config/logger";
import { env } from "../../config/env";

export function errorMiddleware(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Log full error details for debugging
  logger.error("Unhandled error:", {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });

  const isDevelopment = env.NODE_ENV === 'development';

  // In production, don't expose internal error details
  res.status(err.status || 500).json({
    detail: isDevelopment ? err.message : "An error occurred. Please try again later.",
    ...(isDevelopment && {
      stack: err.stack,
      name: err.name
    })
  });
}
