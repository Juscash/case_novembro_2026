-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "senha_hash" VARCHAR(100) NOT NULL,
    "criado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tribunal" (
    "sigla" VARCHAR(10) NOT NULL,
    "nome" VARCHAR(200) NOT NULL,

    CONSTRAINT "tribunal_pkey" PRIMARY KEY ("sigla")
);

-- CreateTable
CREATE TABLE "processo" (
    "numero" CHAR(20) NOT NULL,
    "numero_mascara" VARCHAR(25) NOT NULL,
    "classe" VARCHAR(200) NOT NULL,
    "sigla_tribunal" VARCHAR(10) NOT NULL,

    CONSTRAINT "processo_pkey" PRIMARY KEY ("numero")
);

-- CreateTable
CREATE TABLE "comunicacao" (
    "id" INTEGER NOT NULL,
    "data_disponibilizacao" DATE NOT NULL,
    "tipo_comunicacao" VARCHAR(100) NOT NULL,
    "nome_orgao" VARCHAR(200) NOT NULL,
    "texto" TEXT NOT NULL,
    "meio" VARCHAR(5) NOT NULL,
    "meio_completo" VARCHAR(200) NOT NULL,
    "processo_numero" CHAR(20) NOT NULL,
    "sigla_tribunal" VARCHAR(10) NOT NULL,
    "importado_em" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comunicacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "destinatario" (
    "id" SERIAL NOT NULL,
    "comunicacao_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,
    "nome" VARCHAR(200) NOT NULL,
    "polo" VARCHAR(1) NOT NULL,

    CONSTRAINT "destinatario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "destinatario_advogado" (
    "id" SERIAL NOT NULL,
    "comunicacao_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,
    "nome" VARCHAR(200) NOT NULL,
    "numero_oab" VARCHAR(20) NOT NULL,
    "uf_oab" VARCHAR(2) NOT NULL,

    CONSTRAINT "destinatario_advogado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "processo_numero_mascara_key" ON "processo"("numero_mascara");

-- CreateIndex
CREATE INDEX "processo_sigla_tribunal_idx" ON "processo"("sigla_tribunal");

-- CreateIndex
CREATE INDEX "comunicacao_data_disponibilizacao_id_idx" ON "comunicacao"("data_disponibilizacao" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "comunicacao_sigla_tribunal_data_disponibilizacao_idx" ON "comunicacao"("sigla_tribunal", "data_disponibilizacao" DESC);

-- CreateIndex
CREATE INDEX "comunicacao_processo_numero_data_disponibilizacao_idx" ON "comunicacao"("processo_numero", "data_disponibilizacao" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "destinatario_comunicacao_id_ordem_key" ON "destinatario"("comunicacao_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "destinatario_advogado_comunicacao_id_ordem_key" ON "destinatario_advogado"("comunicacao_id", "ordem");

-- AddForeignKey
ALTER TABLE "processo" ADD CONSTRAINT "processo_sigla_tribunal_fkey" FOREIGN KEY ("sigla_tribunal") REFERENCES "tribunal"("sigla") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comunicacao" ADD CONSTRAINT "comunicacao_processo_numero_fkey" FOREIGN KEY ("processo_numero") REFERENCES "processo"("numero") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comunicacao" ADD CONSTRAINT "comunicacao_sigla_tribunal_fkey" FOREIGN KEY ("sigla_tribunal") REFERENCES "tribunal"("sigla") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinatario" ADD CONSTRAINT "destinatario_comunicacao_id_fkey" FOREIGN KEY ("comunicacao_id") REFERENCES "comunicacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "destinatario_advogado" ADD CONSTRAINT "destinatario_advogado_comunicacao_id_fkey" FOREIGN KEY ("comunicacao_id") REFERENCES "comunicacao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
