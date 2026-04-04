import { Request, Response, NextFunction } from "express";

/**
 * Global error handler middleware.
 * Must be registered last with app.use(errorHandler).
 * Returns consistent { error: string } JSON for all thrown errors.
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error(err);
  const status = (err as any).status ?? 500;
  res.status(status).json({ error: err.message || "Internal server error" });
}
