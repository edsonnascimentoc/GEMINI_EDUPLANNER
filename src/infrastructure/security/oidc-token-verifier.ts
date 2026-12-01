import { createRemoteJWKSet, jwtVerify } from "jose";
import type {
  AuthenticatedUser,
  EduPlannerRole,
  ITokenVerifier,
} from "../../application/interfaces/security.js";

export class OidcTokenVerifier implements ITokenVerifier {
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly issuerUrl: string,
    private readonly audience: string,
    jwksUrl: string,
  ) {
    this.jwks = createRemoteJWKSet(new URL(jwksUrl));
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    const { payload } = await jwtVerify(token, this.jwks, {
      issuer: this.issuerUrl,
      audience: this.audience,
    });

    const subject = payload.sub;
    if (!subject) {
      throw new Error("JWT sem claim subject.");
    }

    const roleClaims = [
      ...(Array.isArray(payload.roles) ? payload.roles : []),
      ...(Array.isArray(payload.realm_access_roles)
        ? payload.realm_access_roles
        : []),
    ];
    const roles = roleClaims.filter(
      (role): role is EduPlannerRole =>
        role === "ROLE_PROFESSOR" ||
        role === "ROLE_COORDENADOR" ||
        role === "ROLE_ESTUDANTE",
    );

    return { subject, roles };
  }
}
