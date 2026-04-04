import { Request, Response, NextFunction } from "express";

/** In-memory rate limiter — tracks requests per IP per window. */
const requests = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple rate limiter middleware factory.
 * @param maxRequests - Max allowed requests per window
 * @param windowMs - Time window in milliseconds
 */
export function rateLimit(maxRequests = 60, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || "unknown";
    const now = Date.now();
    const record = requests.get(ip);

    if (!record || now > record.resetAt) {
      requests.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({ error: "Too many requests" });
    }

    record.count++;
    next();
  };
}
