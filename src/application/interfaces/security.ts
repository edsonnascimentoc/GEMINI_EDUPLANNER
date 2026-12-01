export type EduPlannerRole =
  | "ROLE_PROFESSOR"
  | "ROLE_COORDENADOR"
  | "ROLE_ESTUDANTE";

export interface AuthenticatedUser {
  subject: string;
  roles: EduPlannerRole[];
}

export interface ITokenVerifier {
  verify(token: string): Promise<AuthenticatedUser>;
}

export interface IPrivacyGatewayService {
  anonymize(text: string, piiValues: readonly string[]): string;
  deanonymize(text: string): string;
}
