import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { z } from "zod";
import type { ILoggerService } from "../../src/application/interfaces/logger-service.js";
import type {
  AuthenticatedUser,
  ITokenVerifier,
} from "../../src/application/interfaces/security.js";
import { PrivacyGatewayService } from "../../src/infrastructure/security/privacy-gateway.js";
import { createApp } from "../../src/presentation/http/app.js";
import { createGlobalErrorHandler } from "../../src/presentation/middlewares/global-error-handler.js";
import { traceIdMiddleware } from "../../src/presentation/middlewares/trace-id.js";
import { validateBody } from "../../src/presentation/middlewares/request-validation.js";
import { InMemoryPedagogicalService } from "../../src/infrastructure/pedagogy/in-memory-pedagogical-service.js";

const testLogger: ILoggerService = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

class MockTokenVerifier implements ITokenVerifier {
  constructor(private readonly userByToken: Map<string, AuthenticatedUser>) {}

  async verify(token: string): Promise<AuthenticatedUser> {
    const user = this.userByToken.get(token);
    if (!user) {
      throw new Error("Invalid token");
    }
    return user;
  }
}

let server: Server;
let baseUrl: string;

before(async () => {
  const verifier = new MockTokenVerifier(
    new Map([
      [
        "professor-token",
        { subject: "professor-123", roles: ["ROLE_PROFESSOR"] },
      ],
      [
        "student-token",
        { subject: "student-123", roles: ["ROLE_ESTUDANTE"] },
      ],
    ]),
  );

  server = createServer(
    createApp(
      {
        database: async () => ({ database: true, timescaledb: true }),
        redis: async () => undefined,
      },
      testLogger,
      {
        tokenVerifier: verifier,
        windowMs: 60_000,
        maxRequests: 100,
      },
    ),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("protected session endpoint returns 401 without bearer token", async () => {
  const response = await fetch(`${baseUrl}/api/v1/me`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.code, "ERR_UNAUTHORIZED");
});

test("protected session endpoint allows an authorized role", async () => {
  const response = await fetch(`${baseUrl}/api/v1/me`, {
    headers: { authorization: "Bearer student-token" },
  });
  const body = (await response.json()) as {
    subject: string;
    roles: string[];
  };

  assert.equal(response.status, 200);
  assert.equal(body.subject, "student-123");
  assert.deepEqual(body.roles, ["ROLE_ESTUDANTE"]);
});

test("protected session endpoint rejects an invalid bearer token", async () => {
  const response = await fetch(`${baseUrl}/api/v1/me`, {
    headers: { authorization: "Bearer invalid-token" },
  });

  assert.equal(response.status, 401);
});

test("RBAC rejects a user without the required role", async () => {
  const response = await fetch(`${baseUrl}/api/v1/coordinator-only`, {
    headers: { authorization: "Bearer student-token" },
  });
  const body = await response.json();

  assert.equal(response.status, 403);
  assert.equal(body.code, "ERR_FORBIDDEN");
});

test("Privacy Gateway anonymizes and restores PII", () => {
  const gateway = new PrivacyGatewayService();
  const original = "João Silva apresentou dificuldade na habilidade.";
  const anonymized = gateway.anonymize(original, ["João Silva"]);
  const restored = gateway.deanonymize(anonymized);

  assert.doesNotMatch(anonymized, /João Silva/);
  assert.match(anonymized, /\[ALUNO_[A-F0-9]+\]/);
  assert.equal(restored, original);
});

test("request validation rejects malformed JSON bodies with 400", async () => {
  const app = express();
  app.use(traceIdMiddleware);
  app.use(express.json());
  app.post(
    "/validate",
    validateBody(
      z.object({
        matriculaId: z.string().uuid(),
        perfilNecessidade: z.enum(["TDAH", "AUTISMO"]),
      }),
    ),
    (req, res) => res.status(200).json(req.body),
  );
  app.use(createGlobalErrorHandler(testLogger));

  const validationServer = createServer(app);
  await new Promise<void>((resolve) =>
    validationServer.listen(0, "127.0.0.1", resolve),
  );

  try {
    const address = validationServer.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/validate`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matriculaId: "not-a-uuid",
          perfilNecessidade: "OUTRO",
        }),
      },
    );
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.code, "ERR_VALIDATION");
  } finally {
    await new Promise<void>((resolve, reject) => {
      validationServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("security headers are applied to HTTP responses", async () => {
  const response = await fetch(`${baseUrl}/healthz`);

  assert.equal(response.status, 200);
  assert.ok(response.headers.get("x-content-type-options"));
  assert.ok(response.headers.get("x-frame-options"));
});

test("UC01 starts a diagnostic and UC02 enforces RN02", async () => {
  const pedagogicalService = new InMemoryPedagogicalService();
  const app = express();
  app.use(traceIdMiddleware);
  app.use(express.json());
  const pedagogicalServer = createServer(
    createApp(
      {
        database: async () => ({ database: true, timescaledb: true }),
        redis: async () => undefined,
      },
      testLogger,
      undefined,
      pedagogicalService,
    ),
  );
  await new Promise<void>((resolve) =>
    pedagogicalServer.listen(0, "127.0.0.1", resolve),
  );

  try {
    const address = pedagogicalServer.address() as AddressInfo;
    const startResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/avaliacoes/diagnostico`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matriculaId: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
          disciplina: "Matematica",
          anoEscolar: "5º Ano EF",
        }),
      },
    );
    const assessment = (await startResponse.json()) as {
      avaliacaoId: string;
      status: string;
      percentualPreenchimento: number;
    };

    assert.equal(startResponse.status, 201);
    assert.equal(assessment.status, "EM_ANDAMENTO");
    assert.equal(assessment.percentualPreenchimento, 0);

    const blockedResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/swot/gerar`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ avaliacaoId: assessment.avaliacaoId }),
      },
    );
    assert.equal(blockedResponse.status, 422);

    pedagogicalService.registerAnswers(assessment.avaliacaoId, [
      { codigoBNCC: "EF05MA01", correta: true },
      { codigoBNCC: "EF05MA03", correta: false },
    ]);

    const swotResponse = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/swot/gerar`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ avaliacaoId: assessment.avaliacaoId }),
      },
    );
    const swot = (await swotResponse.json()) as {
      matrizId: string;
      itensSwot: Array<{ dimensao: string }>;
    };

    assert.equal(swotResponse.status, 200);
    assert.ok(swot.matrizId);
    assert.equal(swot.itensSwot.length, 2);
  } finally {
    await new Promise<void>((resolve, reject) => {
      pedagogicalServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
