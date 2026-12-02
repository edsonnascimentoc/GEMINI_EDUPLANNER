CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "timescaledb";

CREATE TABLE IF NOT EXISTS tb_curso (
    id_curso UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nm_curso VARCHAR(100) NOT NULL,
    ds_nivel_ensino VARCHAR(50) NOT NULL
);

CREATE TABLE IF NOT EXISTS tb_turma (
    id_turma UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_curso UUID NOT NULL REFERENCES tb_curso(id_curso) ON DELETE RESTRICT,
    nm_turma VARCHAR(100) NOT NULL,
    nm_ano_letivo VARCHAR(10) NOT NULL
);

CREATE TABLE IF NOT EXISTS tb_estudante (
    id_estudante UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nm_estudante VARCHAR(150) NOT NULL,
    ds_necessidades_especiais TEXT,
    dt_cadastro TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tb_matricula (
    id_matricula UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_estudante UUID NOT NULL REFERENCES tb_estudante(id_estudante) ON DELETE CASCADE,
    id_turma UUID NOT NULL REFERENCES tb_turma(id_turma) ON DELETE RESTRICT,
    st_matricula VARCHAR(20) NOT NULL
        CHECK (st_matricula IN ('ATIVA', 'INATIVA', 'TRANSFERIDO', 'CONCLUIDO')),
    dt_matricula TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_estudante_turma_ativa
ON tb_matricula (id_estudante, id_turma)
WHERE st_matricula = 'ATIVA';

CREATE TABLE IF NOT EXISTS tb_habilidade_bncc (
    cd_codigo_bncc VARCHAR(20) PRIMARY KEY,
    ds_habilidade TEXT NOT NULL,
    nm_ano_escolar VARCHAR(50) NOT NULL,
    nm_componente_curricular VARCHAR(50) NOT NULL
);

CREATE TABLE IF NOT EXISTS tb_avaliacao_diagnostica (
    id_avaliacao UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_matricula UUID NOT NULL REFERENCES tb_matricula(id_matricula) ON DELETE CASCADE,
    st_avaliacao VARCHAR(20) NOT NULL
        CHECK (st_avaliacao IN ('EM_ANDAMENTO', 'CONCLUIDA')),
    vl_percentual_preenchimento NUMERIC(5,2) NOT NULL DEFAULT 0.00
        CHECK (vl_percentual_preenchimento BETWEEN 0 AND 100),
    dt_criacao TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_avaliacao_matricula
ON tb_avaliacao_diagnostica (id_matricula, st_avaliacao);

CREATE TABLE IF NOT EXISTS tb_resposta_item (
    id_resposta UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_avaliacao UUID NOT NULL REFERENCES tb_avaliacao_diagnostica(id_avaliacao) ON DELETE CASCADE,
    cd_codigo_bncc VARCHAR(20) NOT NULL REFERENCES tb_habilidade_bncc(cd_codigo_bncc),
    fl_correta BOOLEAN NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resposta_avaliacao
ON tb_resposta_item (id_avaliacao, cd_codigo_bncc);

CREATE TABLE IF NOT EXISTS tb_matriz_swot (
    id_matriz_swot UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_avaliacao UUID UNIQUE NOT NULL REFERENCES tb_avaliacao_diagnostica(id_avaliacao) ON DELETE CASCADE,
    dt_geracao TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tb_item_swot (
    id_item_swot UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_matriz_swot UUID NOT NULL REFERENCES tb_matriz_swot(id_matriz_swot) ON DELETE CASCADE,
    cd_codigo_bncc VARCHAR(20) NOT NULL REFERENCES tb_habilidade_bncc(cd_codigo_bncc),
    tp_dimensao VARCHAR(20) NOT NULL
        CHECK (tp_dimensao IN ('FORCA', 'FRAQUEZA', 'OPORTUNIDADE', 'AMEACA')),
    ds_observacao_pedagogica TEXT
);

CREATE TABLE IF NOT EXISTS tb_plano_didatico (
    id_plano UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_turma UUID NOT NULL REFERENCES tb_turma(id_turma) ON DELETE RESTRICT,
    tp_escopo VARCHAR(20) NOT NULL
        CHECK (tp_escopo IN ('DIARIO', 'SEMANAL', 'MENSAL', 'ANUAL')),
    ds_metodologia TEXT NOT NULL,
    dt_planejada DATE NOT NULL,
    dt_criacao TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tb_plano_habilidade (
    id_plano UUID NOT NULL REFERENCES tb_plano_didatico(id_plano) ON DELETE CASCADE,
    cd_codigo_bncc VARCHAR(20) NOT NULL REFERENCES tb_habilidade_bncc(cd_codigo_bncc) ON DELETE RESTRICT,
    PRIMARY KEY (id_plano, cd_codigo_bncc)
);

CREATE TABLE IF NOT EXISTS tb_conteudo_adaptado (
    id_adaptacao UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_plano UUID NOT NULL REFERENCES tb_plano_didatico(id_plano) ON DELETE CASCADE,
    id_matricula UUID NOT NULL REFERENCES tb_matricula(id_matricula) ON DELETE CASCADE,
    tp_perfil_necessidade VARCHAR(50) NOT NULL,
    ds_texto_adaptado TEXT NOT NULL,
    dt_criacao TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tb_registro_proficiencia (
    dt_registro TIMESTAMP WITH TIME ZONE NOT NULL,
    id_estudante UUID NOT NULL REFERENCES tb_estudante(id_estudante) ON DELETE CASCADE,
    cd_codigo_bncc VARCHAR(20) NOT NULL REFERENCES tb_habilidade_bncc(cd_codigo_bncc),
    vl_nota_percentual NUMERIC(5,2) NOT NULL
        CHECK (vl_nota_percentual BETWEEN 0 AND 100),
    nr_consecutivos_acima_limiar INTEGER NOT NULL DEFAULT 0,
    fl_proficiente BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (dt_registro, id_estudante, cd_codigo_bncc)
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM timescaledb_information.hypertables
        WHERE hypertable_schema = 'public'
          AND hypertable_name = 'tb_registro_proficiencia'
    ) THEN
        PERFORM create_hypertable('tb_registro_proficiencia', 'dt_registro');
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_matricula_estudante_turma
ON tb_matricula (id_estudante, id_turma, st_matricula);

CREATE INDEX IF NOT EXISTS idx_item_swot_dimensao
ON tb_item_swot (id_matriz_swot, tp_dimensao);

CREATE INDEX IF NOT EXISTS idx_proficiencia_busca
ON tb_registro_proficiencia (id_estudante, cd_codigo_bncc, dt_registro DESC);
