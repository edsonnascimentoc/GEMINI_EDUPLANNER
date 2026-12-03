// tests/presentation/pedagogy-routes.test.ts
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import express from 'express';
import { router } from '../../src/presentation/routes/index';
import { errorHandler } from '../../src/presentation/middlewares/errorHandler';

describe('Suíte de Testes de Integração — Rotas Pedagógicas (EduPlanner API)', () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1', router);
    app.use(errorHandler);

    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  });

  after((done) => {
    server.close(done);
  });

  test('POST /avaliacoes/diagnostico — Deve criar avaliação diagnóstica com sucesso (201)', async () => {
    const res = await fetch(`${baseUrl}/avaliacoes/diagnostico`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matriculaId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        disciplina: 'Matemática',
        anoEscolar: '5º Ano EF'
      })
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.ok(body.avaliacaoId);
    assert.equal(body.status, 'EM_ANDAMENTO');
    assert.equal(body.percentualPreenchimento, 0.0);
  });

  test('POST /swot/gerar — Deve bloquear geração de SWOT se diagnóstico tiver preenchimento < 80% (422 - RN02)', async () => {
    // 1. Inicia avaliação
    const startRes = await fetch(`${baseUrl}/avaliacoes/diagnostico`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matriculaId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        disciplina: 'História',
        anoEscolar: '6º Ano EF'
      })
    });
    const { avaliacaoId } = await startRes.json();

    // 2. Tenta gerar SWOT sem atingir 80%
    const swotRes = await fetch(`${baseUrl}/swot/gerar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avaliacaoId })
    });

    assert.equal(swotRes.status, 422);
    assert.equal(swotRes.headers.get('content-type'), 'application/problem+json; charset=utf-8');
    const errBody = await swotRes.json();
    assert.equal(errBody.code, 'ERR_RN02_INCOMPLETO');
  });

  test('POST /avaliacoes/progresso — Deve atualizar progresso Kumon e conceder proficiência após 2 notas >= 85% (200 - RN03)', async () => {
    const payload = {
      estudanteId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      codigoHabilidadeBNCC: 'EF05MA03',
      notaPercentual: 90.0
    };

    // Primeiro teste >= 85%
    await fetch(`${baseUrl}/avaliacoes/progresso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    // Segundo teste >= 85% (Garante proficiência)
    const res2 = await fetch(`${baseUrl}/avaliacoes/progresso`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    assert.equal(res2.status, 200);
    const body2 = await res2.json();
    assert.equal(body2.consecutivosAcimaLimiar, 2);
    assert.equal(body2.ehProficiente, true);
  });
});
