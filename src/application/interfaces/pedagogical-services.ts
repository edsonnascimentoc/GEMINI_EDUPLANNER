export interface DiagnosticItem {
  codigoBNCC: string;
  enunciado: string;
}

export interface DiagnosticAssessment {
  avaliacaoId: string;
  status: "EM_ANDAMENTO" | "CONCLUIDA";
  percentualPreenchimento: number;
  itensBNCC: DiagnosticItem[];
}

export interface SwotItem {
  dimensao: "FORCA" | "FRAQUEZA" | "OPORTUNIDADE" | "AMEACA";
  codigoBNCC: string;
  observacao: string;
}

export interface PedagogicalSwot {
  matrizId: string;
  avaliacaoId: string;
  itensSwot: SwotItem[];
}

export interface IPedagogicalService {
  iniciarAvaliacao(
    matriculaId: string,
    disciplina: string,
    anoEscolar: string,
  ): Promise<DiagnosticAssessment>;
  gerarSwot(avaliacaoId: string): Promise<PedagogicalSwot>;
}
