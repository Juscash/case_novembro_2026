# Parte 2 — Respostas

> Seja direto: diagnóstico, solução, prioridade e trade-offs. Respeite os limites; o que passar deles
> não será lido.

## P1 — Migração entre bancos com estruturas diferentes ·

### (a) Problemas encontrados e decisões
| Problema nos dados | Linhas (id) | Decisão | Por quê |
|---|---|---|---|
| Processo sem número válido ("ver anexo", número incompleto) | 1004, 1013 | Rejeito | Sem número não existe processo |
| Mesmo número com e sem máscara, ou com espaços | 1001/1002/1010, 1003/1011, 1005/1012 | Guardo só os dígitos e confiro o dígito verificador | Senão o mesmo processo ficaria duplicado |
| Tribunal escrito de jeitos diferentes (`TJ-SP`, `tjsp`, nome completo) e um inexistente (`TJXX`) | 1001, 1002, 1003, 1005 | Pego o tribunal do número CNJ (`8.13` = TJMG) e uso a coluna só para conferir | O número é confiável; a coluna era digitada |
| CPF inválido (`111.111.111-11`) | 1006 | Rejeito | CPF é a chave do cliente; um CPF inválido criaria um cliente que não existe |
| Mesmo CPF com o nome em caixa diferente | 1001/1003, 1002/1007 | Um cliente por CPF | O CPF identifica a pessoa |
| Status fora da tabela (`Aguardando assistente`) e variações de escrita (`concluido`, `perdida`) | 1009; 1003, 1007, 1008 | Normalizo as variações; rejeito o status desconhecido | Status é obrigatório |
| Duas linhas iguais, com `id` diferente | 1001 × 1010 | Migro as duas, como diz o acordo, e marco um aviso de possível duplicidade | O acordo manda uma linha virar um negócio; quem decide se é duplicata é o negócio |
| Valor em vários formatos (`R$ 15.000,00`, `15.000`, `1234.5`) ou vazio | 1002, 1003, 1008, 1011 | Converto para centavos; nos casos duvidosos gravo com aviso; vazio vira nulo; rejeito o que eu não dá pra ler | Em caso dinheiro eu prefiro avisar ou rejeitar |
| Deságio como `30%`, `25`, `0,3` e `30,5%` | 1001, 1002, 1003, 1007, 1011 | Tudo vira percentual com 2 casas; `0,3` vira 30%, com aviso | 0,3% fugiria muito da faixa de 15–35% da amostra |
| Data em vários formatos, inválida (`31/02`, `0000-00-00`) ou com hora | 1001, 1003, 1007, 1008 | Leio os formatos conhecidos; data inválida vira nula, com aviso | A data pode ser nula, e não vale perder o negócio por ela |
| Classe vazia ou "não se aplica" | 1002, 1011 | Fica nula, e o processo usa a classe preenchida mais recente | Um campo vazio não deve apagar uma informação boa |
| Cliente ou processo que só aparece em linha rejeitada | 1004, 1006, 1009 | Não crio | Evita cadastro solto, sem negócio |

### (b) Código
Está em `problemas/01-migracao/solucao/`: os DTOs, as regras de cada campo e a transformação, que gera o "saida.json". Os 73 testes cobrem principalmente o que é mais arriscado: dinheiro, CPF, número do processo, status e datas. Também deixei regras de proteção para entradas de dados (id repetido, dados inválidos).
```bash
cd problemas/01-migracao/solucao && python transformar.py && pip install -r requirements-dev.txt && python -m pytest
```

### (c) Como rodar em produção · até 10 linhas
1. Leio o MySQL em lotes de ~10 mil linhas, de uma réplica de leitura, para não pesar no banco em uso.
2. Cada lote passa pelas regras e vai para uma tabela intermediária no PostgreSQL, com os rejeitados e os avisos.
3. O que depende de várias linhas (nome mais recente, classe, duplicidade) eu resolvo depois, olhando a intermediária inteira.
4. A carga no banco novo usa "INSERT ... ON CONFLICT": se eu rodar de novo, nada se duplica.
5. Depois da carga inicial, rodo só o que mudou ("atualizado_em" maior que a última execução), até o dia da virada.
6. Linhas apagadas no legado não aparecem nessa data; na virada, comparo os "id" dos dois lados para achá-las.
7. Na virada: paro a escrita no sistema antigo, rodo a última diferença e confiro quantidades e somas de valores.
8. O legado fica só para leitura, caso precise voltar atrás.
9. Antes de tudo, ensaio o processo completo numa cópia da produção e meço o tempo.

## P2 — Fila RabbitMQ · 

### (a) Causa de cada sintoma (aponte as linhas)
1. **A fila só cresce:** quando o RabbitMQ reiniciou, a conexão caiu, e o código só escreve um log ("consumer.ts:12"): não reconecta e não encerra. O "setInterval" (":39") continua escrevendo "vivo", então o pod parece saudável, mas não tem mais consumidor (por isso "consumers 0").
2. **Duplicadas:** o código primeiro procura e depois insere (":22-30"). Com 4 réplicas e 500 mensagens por vez (":15"), duas cópias da mesma mensagem passam pela busca ao mesmo tempo, com poucos milissegundos de diferença. Como "id_externo" não é "UNIQUE", o banco aceita as duas.
3. **DLQ vazia:** a routing key está escrita errado, "dql" em vez de "dlq". A mensagem de erro não tem para onde ir e é descartada, e logo depois o "ack" apaga a original. A mensagem se perde.

### (b) Trecho corrigido · até 40 linhas
```ts
const DLQ_ROUTING_KEY = 'comunicacao.capturada.dlq'; // era "dql": sem binding, era descartada

async function main() {
  const conexao = await amqp.connect(process.env.RABBITMQ_URL!);
  const canal = await conexao.createConfirmChannel(); 
  const encerrar = (motivo: string) => () => { console.error(motivo); process.exit(1); };
  conexao.on('close', encerrar('[rabbitmq] conexão fechada'));
  canal.on('close', encerrar('[rabbitmq] canal fechado'));
  conexao.on('error', (erro) => console.error('[rabbitmq] erro', erro));
  canal.on('error', (erro) => console.error('[rabbitmq] erro no canal', erro));
  canal.on('return', encerrar('[dlq] mensagem sem rota'));
  await canal.prefetch(20); 

  await canal.consume(FILA, async (msg) => {
    if (!msg) return process.exit(1); 
    try {
      const evento = JSON.parse(msg.content.toString());
      await prisma.comunicacao.create({ data: mapearComunicacao(evento) });
    } catch (erro) {
      const duplicata = erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002';
      if (!duplicata) return paraDlq(msg, erro);
    }
    canal.ack(msg);
  });

  async function paraDlq(msg: ConsumeMessage, erro: unknown) {
    console.error('[consumer] enviando para a DLQ', erro);
    try {
      canal.publish(EXCHANGE, DLQ_ROUTING_KEY, msg.content, { persistent: true, mandatory: true });
      await canal.waitForConfirms(); 
      canal.ack(msg);
    } catch {
      canal.nack(msg, false, true); 
    }
  }
}

main().catch((erro) => { console.error('[worker] falha ao iniciar', erro); process.exit(1); });
```
Corrigi a chave da DLQ; se a conexão ou o canal cair, o processo encerra e o Kubernetes sobe outro; o banco passa a impedir duplicatas; e o "ack" só acontece depois de gravar, ou depois de a DLQ confirmar que recebeu.

### (c) Como garantir gravação única
Eu deixaria o banco garantir, e não o código: um índice "UNIQUE" em "id_externo". Para colocar o índice, primeiro pauso os consumidores, limpo as duplicadas que já existem, movendo os destinatários para o registro que fica, e crio o índice com "CONCURRENTLY". Depois disso, se a mesma mensagem chegar duas vezes, em qualquer réplica, a segunda dá erro de duplicidade, e eu só confirmo a mensagem, sem gravar de novo. Como o "ack" vem depois do commit, uma mensagem perdida no meio do caminho volta para a fila e é gravada uma vez só.

## P3 — Kubernetes · 

### (a) Cadeia de causas · até 8 linhas
1. O PR #311 colocou um cache em memória sem limite; no pico de segunda, a memória só subiu.
2. O Node podia usar até 1024 MB (`deployment.yaml:27`), mas o contêiner tinha 256 Mi (`:34`): o pod é morto por falta de memória (`OOMKilled`).
3. Com os pods reiniciando, a CPU subiu, e o HPA, que olha só CPU, criou até 10 pods.
4. Cada pod abre até 20 conexões (`:25`): 10 × 20 = 200, mais 25 de outros serviços, para um Postgres que aceita 100.
5. O health check consulta o banco com 1 s de limite (`:35-41`); com o banco lotado, ele falha e reinicia até pods saudáveis.
6. Sem pods prontos, o ingress devolveu 502/504 para 31% das requisições.
7. A imagem `:latest` (`:19`) não guarda a versão anterior, o que atrasa o rollback.

### (b) 3 ações agora, em ordem
1. **Desfazer o PR #311**, voltando para a imagem anterior pelo digest do registry, já que `:latest` não identifica a versão. Isso tira a causa.
2. **Parar a cascata:** menos conexões por pod (`connection_limit=5`, ou seja, 10 × 5 + 25 = 75) e um health check mais tolerante (timeout maior, ou sem liveness por enquanto). Assim o banco respira e os pods param de se derrubar.
3. **Acompanhar e comunicar:** confirmar que os erros, as conexões e a memória estabilizaram, avisar o CS e fazer o post-mortem.

### (c) Mudanças nos manifests
```diff
# deployment.yaml
-  replicas: 3                                                  # com HPA, o apply não pode reescrever a escala
+  strategy: { rollingUpdate: { maxSurge: 0, maxUnavailable: 1 } }  # rollout não estoura conexões
-          image: registry.exemplo.com/comunicacoes/api:latest
-          imagePullPolicy: Always
+          image: registry.exemplo.com/comunicacoes/api:1.14.2   # tag imutável (ou @sha256:...)
+          imagePullPolicy: IfNotPresent
           env:
             - name: DATABASE_URL
-              value: "postgresql://app:S3nh4Forte!@postgres.interno:5432/app?connection_limit=20"
+              valueFrom: { secretKeyRef: { name: api-db, key: url } }  # ...?connection_limit=5; senha fora do manifest (e rotacionada)
             - name: NODE_OPTIONS
-              value: "--max-old-space-size=1024"
+              value: "--max-old-space-size=384"                # ~75% do limite do contêiner
           resources:
-            requests: { cpu: 200m, memory: 256Mi }
+            requests: { cpu: 200m, memory: 512Mi }
-            limits: { cpu: "1", memory: 256Mi }
+            limits: { cpu: "1", memory: 512Mi }
           # probes abaixo exigem /health/live e /health/ready na imagem: entram com o próximo deploy de código
           livenessProbe:
-            httpGet: { path: /health, port: 3000 }             # SELECT 1
-            timeoutSeconds: 1
+            httpGet: { path: /health/live, port: 3000 }        # só o processo, sem banco
+            timeoutSeconds: 3
           readinessProbe:
-            httpGet: { path: /health, port: 3000 }
-            timeoutSeconds: 1
+            httpGet: { path: /health/ready, port: 3000 }       # aqui sim, com o banco
+            timeoutSeconds: 3
+          startupProbe: { httpGet: { path: /health/live, port: 3000 }, failureThreshold: 30, periodSeconds: 2 }
# hpa.yaml
   maxReplicas: 10                                              # 10 × 5 + 25 = 75 < 97: cabe no orçamento
+  behavior: { scaleUp: { stabilizationWindowSeconds: 120 } }   # reinício em massa não dispara escala
```
O cache precisa de limite de tamanho e de tempo de expiração. Só aumentar a memória não resolve.

### (d) Por que homolog não pegou, e o que muda no processo
Homolog tem 1 réplica, 2 mil comunicações e nenhum teste de carga. O problema só aparece com volume, com o passar do tempo e com várias réplicas, e o deploy na sexta à noite deixou o problema escondido até o pico de segunda. Eu mudaria quatro coisas: teste de carga para PRs de cache ou de desempenho, deploy gradual com alerta de memória e de conexões, versões de imagem fixas para voltar atrás rápido, e nada de deploy quando ninguém pode acompanhar.

### (e) Mensagem para o CS · até 5 linhas, sem jargão
Desde as 8h de hoje, parte dos clientes não consegue ver as comunicações.
A causa foi uma atualização feita na sexta, que já desfizemos; o acesso está voltando ao normal.
As comunicações continuam registradas: o problema foi só na exibição.
Se um cliente ainda tiver dificuldade, peça que atualize a página e nos avise o horário.
Avisaremos quando tudo estiver normal, com um resumo do que mudamos.

## P4 — Code review do PR #142 · 

| # | Arquivo:linha | Severidade | Comentário |
|---|---|---|---|
| 1 | `src/clientes/clientes-comunicacoes.service.ts:10-13` | Bloqueante | SQL injection: o CPF entra direto no SQL. Com `?cpf=' OR '1'='1`, a rota devolve tudo. Use o `findMany` do Prisma ou `$queryRaw` com parâmetro. |
| 2 | `src/clientes/clientes-comunicacoes.controller.ts:7` | Bloqueante | Rotas sem login (falta `@UseGuards(JwtAuthGuard)`). E em `/periodo`, sem `cpf`, a rota devolve as comunicações de todos os clientes (`service.ts:32`). Proteja as duas rotas e exija o CPF. |
| 3 | `src/clientes/clientes-comunicacoes.controller.ts:16` | Bloqueante | O log grava o CPF e todos os headers, inclusive o token de login. Remova esse log. |
| 4 | `src/clientes/clientes-comunicacoes.controller.ts:15,22-25` | Importante | Nada é validado (`cpf: any`, datas como texto). Uma data inválida vira erro 500. Use um DTO com validação e devolva 400. |
| 5 | `src/clientes/clientes-comunicacoes.service.ts:24-25` | Importante | O `catch` devolve lista vazia: se o banco cair, o CS vê "nenhuma comunicação" e informa errado ao cliente. Deixe o erro aparecer. |
| 6 | `prisma/schema.prisma:17` | Importante | A coluna `cpf` não tem migration, não tem índice e nada a preenche, então a busca sempre volta vazia. Defina de onde vem o CPF (é dado pessoal, LGPD) e crie a migration. |
| 7 | `src/clientes/clientes-comunicacoes.service.ts:17-21` | Importante | Uma consulta extra por comunicação (N+1). Use `include: { destinatarios: true }`. |
| 8 | `src/clientes/clientes-comunicacoes.service.ts:35,40` | Sugestão | `lte: dataFim` corta o último dia, e `take: 100` sem paginação corta o relatório. Faltam testes. |

**Decisão:** pedir mudanças. Os itens 1, 2 e 3 impedem o merge.

**Feedback para quem abriu o PR (2–3 linhas):**
Boa ideia e boa organização do módulo. O código veio da IA com três problemas de segurança (SQL, rota aberta e dado pessoal no log); vale sempre revisar esses pontos antes de abrir o PR. Também senti falta de testes automatizados no lugar do teste manual no Postman. Se quiser, revisamos juntos.

## P5 — Integração externa instável ·  até 150 palavras

O problema principal é disparar tudo ao mesmo tempo: o fornecedor aceita 100 por minuto e responde com "429".

**Job:** eu colocaria os 20.000 processos numa fila e consultaria no ritmo de no máximo 100 por minuto. Pela conta, isso leva cerca de 200 minutos, então não cabe entre 8h e 9h: o job precisa começar antes, ou priorizar os processos com prazo mais próximo, ou combinar um limite maior com o fornecedor.

**Falhas:** em "429", espero o tempo que o fornecedor pede ("Retry-After"); em timeout, tento de novo com espera crescente e um número máximo de tentativas.

**Retomada:** marco cada processo já consultado. Se o job cair, ele continua de onde parou.

**Webhooks:** gravo o evento, respondo rápido e só atualizo o status se o evento for mais novo que o último aplicado. Um evento antigo vai para o histórico, sem sobrescrever.

## P6 — Consulta lenta · até 150 palavras + SQL

- **A:** o `regexp_replace` na coluna (`consulta.sql:12`) impede o uso do índice, e o banco lê a tabela inteira para achar 4 linhas (`explain.txt:6-8`). Eu crio um índice com a mesma expressão (e a data), sem mudar a consulta.
- **B:** para chegar à página 2.001, o banco ordena a tabela toda em disco (1 GB, `:16`) e joga fora 40 mil linhas. Eu crio um índice por data e troco o `OFFSET` por paginação por cursor ("continuar depois do último item"). Em troca, não dá mais para pular para uma página distante.
- **C:** o `count(*)` percorre 2,1 milhões de linhas em toda página (`:23`). Com filtro, ele passa a usar o índice de A; sem filtro, eu uso a estimativa do banco ou um total guardado.
- **Validação:** `EXPLAIN (ANALYZE, BUFFERS)` antes e depois numa cópia da produção, e o p95 do endpoint (hoje 6,2 s).

```sql
-- A: índice de expressão; a consulta A fica igual (expressão idêntica), sem reescrever 2,1 milhões de linhas
CREATE INDEX CONCURRENTLY comunicacao_numero_digitos_data_idx
  ON comunicacao (regexp_replace(numero_processo, '\D', '', 'g'), data_disponibilizacao DESC);

-- B: índice de ordenação + keyset ($2/$3 = data e id do último item da página anterior)
CREATE INDEX CONCURRENTLY comunicacao_data_id_idx ON comunicacao (data_disponibilizacao DESC, id DESC);
SELECT id, numero_processo, data_disponibilizacao, tipo, conteudo
FROM comunicacao
WHERE (data_disponibilizacao, id) < ($2, $3)   -- primeira página: sem este WHERE
ORDER BY data_disponibilizacao DESC, id DESC LIMIT 20;

-- C: com filtro, usa o índice de A; sem filtro, estimativa (atualizada pelo autovacuum)
SELECT count(*) FROM comunicacao WHERE regexp_replace(numero_processo, '\D', '', 'g') = $1;
SELECT GREATEST(reltuples, 0)::bigint AS total_estimado FROM pg_class WHERE oid = 'comunicacao'::regclass;
```

## P7 — Dados sensíveis e IA ·  até 150 palavras

**O que faço agora:** não deixo colar o log. Ele tem um pedaço da chave privada do certificado, então eu já trato como vazamento:
- revogo os tokens de sessão (os usuários fazem login de novo);
- revogo e reemito o certificado;
- corrijo o erro que escreve a chave no log e apago esses logs;
- aviso a Segurança e o DPO, por causa dos dados pessoais (LGPD).

**Como usar IA com segurança:** só numa ferramenta aprovada pela empresa. Mando apenas o necessário, trocando nome, CPF, OAB, token e chave por marcadores (`<CPF>`, `<TOKEN>`). Pergunto sobre o tipo de erro, não colo o log inteiro, e confiro a resposta antes de aplicar.

**Quando não uso:** quando não consigo anonimizar direito, quando há segredos ou dados de clientes envolvidos numa ferramenta pública, quando a política proíbe, ou quando a decisão precisa de um responsável humano.
