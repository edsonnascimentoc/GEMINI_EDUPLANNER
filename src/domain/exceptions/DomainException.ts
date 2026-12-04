/**
 * Exceção de Domínio Base (DomainException)
 * 
 * Estende a classe nativa Error garantindo o restabelecimento da cadeia de protótipos
 * (prototype chain) para suportar o operador `instanceof` em middlewares e testes.
 */
export class DomainException extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  /**
   * @param code Código alfanumérico estruturado da exceção (ex: 'ERR_RN01_BNCC_OBRIGATORIA')
   * @param message Mensagem amigável descrevendo a causa da violação
   * @param statusCode Código de status HTTP para serialização (Padrão: 422 Unprocessable Entity)
   */
  constructor(
    code: string,
    message: string,
    statusCode: number = 422
  ) {
    super(message);
    
    this.name = 'DomainException';
    this.code = code;
    this.statusCode = statusCode;

    // Ajuste crítico em TypeScript/ES6+ para manter o protótipo correto ao estender Error
    Object.setPrototypeOf(this, new.target.prototype);

    // Preserva a captura do stack trace limpo omitindo a invocação do próprio construtor (V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}
