import type { Request, Response } from "express";

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: { page: number; limit: number; total: number }
) {
  const req = res.req as Request;
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId: req.requestId,
      ...(pagination ? { pagination } : {}),
    },
  });
}
