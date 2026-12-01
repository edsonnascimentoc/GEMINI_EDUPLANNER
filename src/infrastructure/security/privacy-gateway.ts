import { randomUUID } from "node:crypto";
import type { IPrivacyGatewayService } from "../../application/interfaces/security.js";

export class PrivacyGatewayService implements IPrivacyGatewayService {
  private readonly tokenMap = new Map<string, string>();

  anonymize(text: string, piiValues: readonly string[]): string {
    let anonymized = text;

    for (const piiValue of new Set(piiValues)) {
      if (!piiValue) {
        continue;
      }
      const token = `[ALUNO_${randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}]`;
      this.tokenMap.set(token, piiValue);
      anonymized = anonymized.replaceAll(piiValue, token);
    }

    return anonymized;
  }

  deanonymize(text: string): string {
    let restored = text;
    for (const [token, realValue] of this.tokenMap) {
      restored = restored.replaceAll(token, realValue);
    }
    return restored;
  }
}
