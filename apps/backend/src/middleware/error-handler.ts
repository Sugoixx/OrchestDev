/**
 * Global Error Handler Middleware — Notaly
 *
 * Catches unhandled errors from route handlers/middleware and returns
 * consistent JSON responses. Never exposes stack traces in production.
 * Inspired by LLM_TRADER's centralized error handling pattern.
 *
 * Must be registered LAST in the Express middleware chain:
 *   app.use(globalErrorHandler);
 */

import type { Request, Response, NextFunction } from 'express';

/**
 * Express error-handling middleware (4 args signature).
 * Logs the error server-side, returns sanitized JSON to client.
 */
export function globalErrorHandler(
  err: Error & { status?: number; statusCode?: number },
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const statusCode = err.status || err.statusCode || 500;
  const isProduction = process.env.NODE_ENV === 'production';

  // Log full error server-side
  if (statusCode >= 500) {
    console.error(`[ErrorHandler] ${statusCode} — ${err.message}`, isProduction ? '' : err.stack);
  } else {
    console.warn(`[ErrorHandler] ${statusCode} — ${err.message}`);
  }

  // Never leak stack traces or internal details in production
  const message = statusCode >= 500 && isProduction
    ? 'Erreur interne du serveur'
    : err.message || 'Erreur interne du serveur';

  res.status(statusCode).json({ message });
}
