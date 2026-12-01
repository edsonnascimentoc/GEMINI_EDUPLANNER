import type { NextFunction, Request, Response } from "express";
import type {
  EduPlannerRole,
  ITokenVerifier,
} from "../../application/interfaces/security.js";
import { AppError } from "../../domain/exceptions/app-error.js";

export function createAuthenticationMiddleware(
  verifier: ITokenVerifier,
) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      next(
        new AppError(
          "Token de acesso obrigatório.",
          401,
          "ERR_UNAUTHORIZED",
          "https://eduplanner.saas/errors/UNAUTHORIZED",
        ),
      );
      return;
    }

    try {
      req.user = await verifier.verify(authorization.slice("Bearer ".length));
      next();
    } catch {
      next(
        new AppError(
          "Token de acesso inválido ou expirado.",
          401,
          "ERR_UNAUTHORIZED",
          "https://eduplanner.saas/errors/UNAUTHORIZED",
        ),
      );
    }
  };
}

export function requireRoles(...allowedRoles: EduPlannerRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const hasRole = req.user?.roles.some((role) =>
      allowedRoles.includes(role),
    );

    if (!hasRole) {
      next(
        new AppError(
          "Você não possui o papel necessário para executar esta ação.",
          403,
          "ERR_FORBIDDEN",
          "https://eduplanner.saas/errors/FORBIDDEN",
        ),
      );
      return;
    }

    next();
  };
}
