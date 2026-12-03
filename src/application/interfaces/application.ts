// src/application/usecases/AdaptarConteudoAcessivelUseCase.ts
import { IPrivacyGatewayService } from '../interfaces/IPrivacyGatewayService';
import { ILlmAdapter } from '../interfaces/ILlmAdapter';
import { IConteudoAdaptadoRepository } from '../../domain/repositories/IConteudoAdaptadoRepository';
import { DomainException } from '../../domain/exceptions/DomainException';

export class AdaptarConteudoAcessivelUseCase {
  constructor(
    private readonly adaptacaoRepo: IConteudoAdaptadoRepository,
    private readonly privacyGateway: IPrivacyGatewayService,
    private readonly llmAdapter: ILlmAdapter
  ) {}

  async executar(dto: {
    idPlano: string;
    idMatricula: string;
    perfilNecessidade: string;
    textoOriginal: string;
    codigoBNCC: string;
  }) {
    // 1. Anonimização preventiva de dados pessoais (LGPD / RNF01)
    const textoAnonimizado = await this.privacyGateway.sanitizarPII(dto.textoOriginal);

    // 2. Adaptação via IA garantindo manutenção estrita da habilidade BNCC (RN01 e RN05)
    const prompt = `Reescreva mantendo a habilidade BNCC ${dto.codigoBNCC} para perfil ${dto.perfilNecessidade}: ${textoAnonimizado}`;
    const textoAdaptado = await this.llmAdapter.gerarTexto(prompt);

    // 3. Reidentificação de metadados para entrega segura ao estudante
    const textoFinal = await this.privacyGateway.restaurarPII(textoAdaptado);

    return this.adaptacaoRepo.salvar({
      idPlano: dto.idPlano,
      idMatricula: dto.idMatricula,
      codigoBNCC: dto.codigoBNCC,
      perfilNecessidade: dto.perfilNecessidade,
      textoAdaptado: textoFinal
    });
  }
}
