import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-request-id");
  const id = incoming && incoming.length <= 64 ? incoming : `req_${crypto.randomUUID()}`;
  req.requestId = id;
  res.setHeader("x-request-id", id);
  next();
}
