import type { NextFunction, Request, Response } from "express";
import { AppError } from "../shared/errors.js";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
        requestId: req.requestId,
      },
    });
  }

  // MongoDB duplicate key
  if (typeof err === "object" && err !== null && "code" in err && (err as { code?: number }).code === 11000) {
    return res.status(409).json({
      success: false,
      error: {
        code: "DUPLICATE_RESOURCE",
        message: "A record with this unique identifier already exists.",
        requestId: req.requestId,
      },
    });
  }

  logger.error({ err, requestId: req.requestId, path: req.path }, "Unhandled server error");

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: env.NODE_ENV === "production" ? "Internal server error" : String((err as Error)?.message || "Internal server error"),
      requestId: req.requestId,
    },
  });
}
