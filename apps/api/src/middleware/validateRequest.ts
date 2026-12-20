import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { ValidationError } from "../shared/errors.js";

export function validateRequest(schemas: {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.params) {
        const res = schemas.params.safeParse(req.params);
        if (!res.success) {
          throw new ValidationError("Invalid URL parameters", res.error.issues);
        }
        req.params = res.data;
      }
      if (schemas.query) {
        const res = schemas.query.safeParse(req.query);
        if (!res.success) {
          throw new ValidationError("Invalid query parameters", res.error.issues);
        }
        req.query = res.data;
      }
      if (schemas.body) {
        const res = schemas.body.safeParse(req.body);
        if (!res.success) {
          throw new ValidationError("Invalid request body", res.error.issues);
        }
        req.body = res.data;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
