import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import type { ILoggerService } from "../../application/interfaces/logger-service.js";
import type { ReadinessChecks } from "../../application/interfaces/readiness-checks.js";
import type { ITokenVerifier } from "../../application/interfaces/security.js";
import { AppError } from "../../domain/exceptions/app-error.js";
import { createGlobalErrorHandler } from "../middlewares/global-error-handler.js";
import { traceIdMiddleware } from "../middlewares/trace-id.js";
import { createHealthRouter } from "../health/health-router.js";
import {
  createAuthenticationMiddleware,
  requireRoles,
} from "../middlewares/authentication.js";
import type { IPedagogicalService } from "../../application/interfaces/pedagogical-services.js";
import { InMemoryPedagogicalService } from "../../infrastructure/pedagogy/in-memory-pedagogical-service.js";
import { z } from "zod";
import { validateBody } from "../middlewares/request-validation.js";
import type { RequestHandler } from "express";

export interface SecurityOptions {
  tokenVerifier: ITokenVerifier;
  windowMs?: number;
  maxRequests?: number;
}

export function createApp(
  checks: ReadinessChecks,
  logger: ILoggerService,
  security?: SecurityOptions,
  pedagogicalService: IPedagogicalService = new InMemoryPedagogicalService(),
) {
  const app = express();

  app.use(traceIdMiddleware);
  app.use(helmet());
  app.use(express.json());
  app.use(
    rateLimit({
      windowMs: security?.windowMs ?? 60_000,
      limit: security?.maxRequests ?? 100,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (req, res) => {
        res.status(429).type("application/problem+json").json({
          type: "https://eduplanner.saas/errors/RATE_LIMIT",
          title: "Limite de requisições excedido",
          status: 429,
          detail: "Aguarde antes de realizar novas requisições.",
          instance: req.originalUrl,
          code: "ERR_RATE_LIMIT",
          timestamp: new Date().toISOString(),
          traceId: req.traceId,
        });
      },
    }),
  );
  app.use((req, res, next) => {
    res.on("finish", () => {
      logger.info(
        {
          "event.category": "HTTP_REQUEST",
          "trace.id": req.traceId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
        },
        "HTTP request completed",
      );
    });
    next();
  });
  app.use(createHealthRouter(checks, logger));
  const pedagogicalAuthorization: RequestHandler[] = security
    ? [
        createAuthenticationMiddleware(security.tokenVerifier),
        requireRoles("ROLE_PROFESSOR", "ROLE_COORDENADOR"),
      ]
    : [];

  app.post(
    "/api/v1/avaliacoes/diagnostico",
    ...pedagogicalAuthorization,
    validateBody(
      z.object({
        matriculaId: z.string().uuid(),
        disciplina: z.string().trim().min(1),
        anoEscolar: z.string().trim().min(1),
      }),
    ),
    async (req, res, next) => {
      try {
        const result = await pedagogicalService.iniciarAvaliacao(
          req.body.matriculaId,
          req.body.disciplina,
          req.body.anoEscolar,
        );
        res.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  app.post(
    "/api/v1/swot/gerar",
    ...pedagogicalAuthorization,
    validateBody(
      z.object({
        avaliacaoId: z.string().uuid(),
      }),
    ),
    async (req, res, next) => {
      try {
        const result = await pedagogicalService.gerarSwot(req.body.avaliacaoId);
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  if (security) {
    app.get(
      "/api/v1/me",
      createAuthenticationMiddleware(security.tokenVerifier),
      requireRoles(
        "ROLE_PROFESSOR",
        "ROLE_COORDENADOR",
        "ROLE_ESTUDANTE",
      ),
      (req, res) => {
        res.status(200).json({
          subject: req.user?.subject,
          roles: req.user?.roles,
        });
      },
    );
    app.get(
      "/api/v1/coordinator-only",
      createAuthenticationMiddleware(security.tokenVerifier),
      requireRoles("ROLE_COORDENADOR"),
      (_req, res) => {
        res.status(200).json({ status: "AUTHORIZED" });
      },
    );
  }
  app.use((req, _res, next) => {
    next(
      new AppError(
        `No route found for ${req.method} ${req.originalUrl}.`,
        404,
        "ERR_NOT_FOUND",
        "https://eduplanner.saas/errors/NOT_FOUND",
      ),
    );
  });
  app.use(createGlobalErrorHandler(logger));

  return app;
}
