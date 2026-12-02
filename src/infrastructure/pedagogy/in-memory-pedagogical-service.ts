import { randomUUID } from "node:crypto";
import type {
  DiagnosticAssessment,
  IPedagogicalService,
  PedagogicalSwot,
  SwotItem,
} from "../../application/interfaces/pedagogical-services.js";
import { AppError } from "../../domain/exceptions/app-error.js";
import { DomainException } from "../../domain/exceptions/domain-exception.js";

interface AssessmentState {
  assessment: DiagnosticAssessment;
  answers: Array<{ codigoBNCC: string; correta: boolean }>;
}

export class InMemoryPedagogicalService implements IPedagogicalService {
  private readonly assessments = new Map<string, AssessmentState>();

  async iniciarAvaliacao(
    matriculaId: string,
    disciplina: string,
    anoEscolar: string,
  ): Promise<DiagnosticAssessment> {
    const avaliacaoId = randomUUID();
    const itensBNCC =
      disciplina.toLowerCase().includes("matem")
        ? [
            {
              codigoBNCC: "EF05MA01",
              enunciado: "Resolver problemas de adicao com numeros naturais.",
            },
            {
              codigoBNCC: "EF05MA03",
              enunciado: "Identificar representacoes fracionarias.",
            },
          ]
        : [
            {
              codigoBNCC: "EF05LP01",
              enunciado: "Compreender a organizacao de textos.",
            },
          ];

    const assessment: DiagnosticAssessment = {
      avaliacaoId,
      status: "EM_ANDAMENTO",
      percentualPreenchimento: 0,
      itensBNCC,
    };
    this.assessments.set(avaliacaoId, {
      assessment,
      answers: [],
    });

    void matriculaId;
    void anoEscolar;
    return assessment;
  }

  registerAnswers(
    avaliacaoId: string,
    answers: Array<{ codigoBNCC: string; correta: boolean }>,
  ): void {
    const state = this.assessments.get(avaliacaoId);
    if (!state) {
      throw new AppError(
        "Avaliacao diagnostica nao encontrada.",
        404,
        "ERR_AVALIACAO_NOT_FOUND",
        "https://eduplanner.saas/errors/AVALIACAO_NOT_FOUND",
      );
    }

    state.answers = answers;
    state.assessment.percentualPreenchimento =
      state.assessment.itensBNCC.length === 0
        ? 0
        : Math.min(
            100,
            (answers.length / state.assessment.itensBNCC.length) * 100,
          );
    state.assessment.status =
      state.assessment.percentualPreenchimento >= 80
        ? "CONCLUIDA"
        : "EM_ANDAMENTO";
  }

  async gerarSwot(avaliacaoId: string): Promise<PedagogicalSwot> {
    const state = this.assessments.get(avaliacaoId);
    if (!state) {
      throw new AppError(
        "Avaliacao diagnostica nao encontrada.",
        404,
        "ERR_AVALIACAO_NOT_FOUND",
        "https://eduplanner.saas/errors/AVALIACAO_NOT_FOUND",
      );
    }

    if (state.assessment.percentualPreenchimento < 80) {
      throw new DomainException(
        "A avaliacao diagnostica deve possuir no minimo 80% de preenchimento.",
        "ERR_RN02_INCOMPLETO",
      );
    }

    const itensSwot: SwotItem[] = state.answers.map((answer) => {
      const dimensao = answer.correta ? "FORCA" : "FRAQUEZA";
      return {
        dimensao,
        codigoBNCC: answer.codigoBNCC,
        observacao: answer.correta
          ? "Habilidade dominada no diagnostico."
          : "Habilidade requer intervencao pedagogica.",
      };
    });

    return {
      matrizId: randomUUID(),
      avaliacaoId,
      itensSwot,
    };
  }
}
