declare global {
  namespace Express {
    interface Request {
      traceId: string;
      user?: {
        subject: string;
        roles: Array<
          "ROLE_PROFESSOR" | "ROLE_COORDENADOR" | "ROLE_ESTUDANTE"
        >;
      };
    }
  }
}

export {};
