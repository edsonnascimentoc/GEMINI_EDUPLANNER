// src/presentation/middlewares/errorHandler.ts
import { Request, Response, NextFunction } from 'express';
import { DomainException } from '../../domain/exceptions/DomainException';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  const traceId = (req as any).traceId || 'N/A';

  if (err instanceof DomainException) {
    return res.status(err.statusCode).type('application/problem+json').json({
      type: `[suspicious link removed]{err.code.toLowerCase()}`,
      title: 'Violação de Regra de Negócio',
      status: err.statusCode,
      detail: err.message,
      instance: req.originalUrl,
      code: err.code,
      traceId
    });
  }

  // Erro interno não tratado (HTTP 500)
  return res.status(500).type('application/problem+json').json({
    type: '[suspicious link removed]',
    title: 'Erro Interno do Servidor',
    status: 500,
    detail: 'Ocorreu um erro inesperado ao processar a requisição.',
    instance: req.originalUrl,
    traceId
  });
}
