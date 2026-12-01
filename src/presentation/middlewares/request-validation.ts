import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { ZodError } from "zod";
import { AppError } from "../../domain/exceptions/app-error.js";

export function validateBody<TSchema extends ZodType>(schema: TSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const validationError = result.error as ZodError;
      const detail = validationError.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      next(
        new AppError(
          detail,
          400,
          "ERR_VALIDATION",
          "https://eduplanner.saas/errors/VALIDATION",
        ),
      );
      return;
    }
    req.body = result.data;
    next();
  };
}
