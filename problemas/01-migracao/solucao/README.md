# P1 — Migração `transacao` → `cliente`, `processo`, `negocio`

Python 3.10+ sem dependências em tempo de execução (só a biblioteca padrão). `pytest` é usado apenas nos testes.

## Como rodar

```bash
cd problemas/01-migracao/solucao
python transformar.py                       # lê ../legado.csv e grava saida.json
python transformar.py outro.csv saida.json  # entrada e saída explícitas

pip install -r requirements-dev.txt
python -m pytest                            # 73 testes
```

Com o `uv`, sem instalar nada: `uv run --with pytest python -m pytest`.

## Arquivos

| Arquivo | Papel |
|---|---|
| `dtos.py` | DTOs: a linha do legado, `Cliente`, `Processo`, `Negocio`, `Rejeitado`, `Aviso` e a `Saida` |
| `regras.py` | Limpeza de cada campo, com funções puras: CNJ e CPF com dígito verificador, tribunal, valor, deságio, status e datas |
| `transformar.py` | Monta a saída: rejeições, aviso de possível duplicidade (as duas linhas migram), escolha do nome e da classe, e garante que não haja cliente nem processo órfão |
| `saida.json` | Resultado sobre o `legado.csv` |
| `tests/` | Regras de maior risco (dinheiro, identificadores, status e datas), entrada suja (BOM, colunas a mais ou a menos, id repetido, `NaN`, formatos ambíguos) e a transformação de ponta a ponta, inclusive os avisos esperados e a igualdade com o `saida.json` versionado |

## Regras de segurança da entrada

Nenhuma delas ocorre na amostra, mas todas são cobertas por teste em `tests/test_entrada_suja.py`.

| Situação | Decisão | Teste |
|---|---|---|
| O mesmo `id` em duas linhas do legado | Migra só a **primeira ocorrência**; as seguintes vão para `rejeitados` com o motivo "id repetido no legado". `negocio.legado_id` é `UNIQUE`, e a segunda linha não sobrescreve a primeira. | `test_id_repetido_migra_so_a_primeira_linha` |
| Linha com colunas a mais ou a menos | Rejeitada com o número da linha; a execução continua | `test_linha_com_colunas_a_mais_ou_a_menos_e_rejeitada_sem_derrubar` |
| CSV com BOM | Lido normalmente (`utf-8-sig`) | `test_csv_com_bom_e_lido` |
| Valor ambíguo ou ilegível (`1,234.56`, `NaN`, `1e3`, sinal, mais de 2 casas) | Rejeitado: dinheiro não se adivinha | `test_valor_ilegivel_ou_ambiguo_rejeita` |

## Formato da saída

- **Chaves pedidas:** `clientes`, `processos`, `negocios` e `rejeitados`, este com o `motivo`. Há também `avisos`, com os valores corrigidos ou anulados.
- **Referências:** os negócios apontam para o cliente e o processo pela chave natural (`cliente_cpf` e `numero_cnj`, só dígitos). Os `id` seriais são gerados na carga no PostgreSQL.
- **Valores numéricos:** `valor_bruto_centavos` é um inteiro. `desagio_percentual` é um texto com 2 casas (`"30.00"`), para não perder precisão no `NUMERIC(5,2)`.
