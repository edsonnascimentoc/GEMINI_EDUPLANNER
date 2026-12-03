export class DomainException extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 422
  ) {
    super(message);
    this.name = 'DomainException';
  }
}

// src/domain/entities/PlanoDidatico.ts
import { DomainException } from '../exceptions/DomainException';

export enum EscopoTemporal {
  DIARIO = 'DIARIO',
  SEMANAL = 'SEMANAL',
  MENSAL = 'MENSAL',
  ANUAL = 'ANUAL'
}

export class PlanoDidatico {
  constructor(
    public readonly id: string,
    public readonly turmaId: string,
    public readonly escopo: EscopoTemporal,
    public readonly metodologia: string,
    public readonly dataPlanejada: Date,
    private readonly codigosBNCC: Set<string>
  ) {
    // RN01: Obrigatoriedade de vínculo com código BNCC
    if (!codigosBNCC || codigosBNCC.size === 0) {
      throw new DomainException(
        'ERR_RN01_BNCC_OBRIGATORIA',
        'Todo plano didático deve estar vinculado a pelo menos um código da BNCC.',
        400
      );
    }
  }

  public getCodigosBNCC(): string[] {
    return Array.from(this.codigosBNCC);
  }
}
