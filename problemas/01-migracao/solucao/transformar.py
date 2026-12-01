"""Transforma legado.csv (tabela `transacao`) em saida.json.

Uso: python transformar.py [legado.csv] [saida.json]
"""

from __future__ import annotations

import csv
import json
import sys
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable, Optional

import regras
from dtos import Aviso, Cliente, LinhaLegado, Negocio, Processo, Rejeitado, Saida
from regras import ErroCampo

AQUI = Path(__file__).resolve().parent


@dataclass(frozen=True)
class Candidato:
    """Linha que passou pelas regras de campo e vira um negócio."""

    negocio: Negocio
    cliente_nome: str
    classe: Optional[str]
    tribunal: str
    atualizado_em: datetime


COLUNAS = [c for c in LinhaLegado.__dataclass_fields__ if c != "problema"]


def ler_csv(caminho: Path) -> list[LinhaLegado]:
    """Lê o CSV (com ou sem BOM). Linha fora do cabeçalho vira LinhaLegado com `problema`."""
    with caminho.open(encoding="utf-8-sig", newline="") as arquivo:
        leitor = csv.DictReader(arquivo)
        if leitor.fieldnames != COLUNAS:
            raise SystemExit(f"cabeçalho inesperado em {caminho}: {leitor.fieldnames}")
        linhas = []
        for numero, linha in enumerate(leitor, start=2):
            extras = linha.pop(None, None)
            faltando = [c for c in COLUNAS if linha.get(c) is None]
            campos = {c: linha.get(c) or "" for c in COLUNAS}
            problema = ""
            if extras or faltando:
                problema = f"linha {numero} do CSV com colunas {'a mais' if extras else 'a menos'} que o cabeçalho"
            linhas.append(LinhaLegado(**campos, problema=problema))
        return linhas


def limpar_linha(linha: LinhaLegado, avisos: list[Aviso]) -> Candidato:
    """Aplica as regras de campo. Levanta ErroCampo se a linha não pode migrar.

    Os avisos ficam numa lista local e só vão para `avisos` depois que a linha
    passou por todas as validações: uma linha rejeitada não deixa aviso.
    """
    try:
        legado_id = int(linha.id.strip())
    except ValueError:
        raise ErroCampo(f"id do legado inválido: {linha.id!r}") from None
    avisos_linha: list[Aviso] = []

    cnj = regras.numero_cnj(linha.processo)
    tribunal = regras.tribunal_do_cnj(cnj)
    na_coluna = regras.tribunal_da_coluna(linha.tribunal)
    if na_coluna != tribunal:
        avisos_linha.append(Aviso(legado_id, "tribunal", linha.tribunal, f"usado {tribunal}, do número CNJ"))

    valor = regras.valor_centavos(linha.valor_bruto)
    if valor is None:
        avisos_linha.append(Aviso(legado_id, "valor_bruto", linha.valor_bruto, "vazio: gravado como nulo"))
    elif regras.valor_so_com_milhar(linha.valor_bruto):
        avisos_linha.append(Aviso(legado_id, "valor_bruto", linha.valor_bruto, "ponto lido como milhar: conferir"))
    elif regras.valor_com_ponto_decimal(linha.valor_bruto):
        avisos_linha.append(Aviso(legado_id, "valor_bruto", linha.valor_bruto, "ponto lido como decimal: conferir"))

    if regras.desagio_em_fracao(linha.desagio):
        avisos_linha.append(Aviso(legado_id, "desagio", linha.desagio, "fração sem %: lida como percentual x100"))

    data_compra = regras.data(linha.data_compra)
    if data_compra is None and linha.data_compra.strip():
        avisos_linha.append(Aviso(legado_id, "data_compra", linha.data_compra, "data inválida: gravada como nula"))

    try:
        atualizado_em = regras.data_hora(linha.atualizado_em)
    except ErroCampo:
        # Só desempata nome e classe; não justifica perder o negócio.
        atualizado_em = datetime.min
        avisos_linha.append(Aviso(legado_id, "atualizado_em", linha.atualizado_em, "ilegível: linha tratada como a mais antiga"))

    negocio = Negocio(
        legado_id=legado_id,
        numero_cnj=cnj,
        cliente_cpf=regras.cpf(linha.cliente_cpf),
        valor_bruto_centavos=valor,
        desagio_percentual=regras.desagio(linha.desagio),
        status=regras.status(linha.status),
        data_compra=data_compra.isoformat() if data_compra else None,
    )
    candidato = Candidato(
        negocio=negocio,
        cliente_nome=regras.nome(linha.cliente_nome),
        classe=regras.classe(linha.classe),
        tribunal=tribunal,
        atualizado_em=atualizado_em,
    )
    avisos.extend(avisos_linha)
    return candidato


def chave_duplicidade(n: Negocio) -> tuple:
    """Mesma negociação lançada duas vezes: tudo igual, exceto o id."""
    return (n.numero_cnj, n.cliente_cpf, n.valor_bruto_centavos, n.desagio_percentual, n.status, n.data_compra)


def escolher_nome(candidatos: list[Candidato]) -> str:
    """Nome mais recente bem formado; senão, o mais recente capitalizado."""
    recentes = sorted(candidatos, key=lambda c: c.atualizado_em, reverse=True)
    for c in recentes:
        if regras.nome_bem_formado(c.cliente_nome):
            return c.cliente_nome
    return regras.capitalizar(recentes[0].cliente_nome)


def transformar(linhas: Iterable[LinhaLegado]) -> Saida:
    saida = Saida()
    candidatos: list[Candidato] = []
    ids_vistos: set[str] = set()
    for linha in linhas:
        legado_id = linha.id.strip()
        if linha.problema:
            saida.rejeitados.append(Rejeitado(legado_id, linha.problema))
            continue
        if legado_id in ids_vistos:  # legado_id é UNIQUE no negocio
            saida.rejeitados.append(Rejeitado(legado_id, "id repetido no legado: só a primeira linha migra"))
            continue
        ids_vistos.add(legado_id)
        try:
            candidatos.append(limpar_linha(linha, saida.avisos))
        except ErroCampo as erro:
            saida.rejeitados.append(Rejeitado(legado_id, str(erro)))

    # Acordo: cada linha da transacao vira um negocio (legado_id único). Uma possível
    # duplicidade não descarta nada: cada linha do grupo recebe um aviso para o negócio revisar.
    por_chave: dict[tuple, list[Candidato]] = {}
    for c in candidatos:
        por_chave.setdefault(chave_duplicidade(c.negocio), []).append(c)
    for grupo in por_chave.values():
        if len(grupo) < 2:
            continue
        ids = sorted(c.negocio.legado_id for c in grupo)
        for c in grupo:
            outros = ", ".join(str(i) for i in ids if i != c.negocio.legado_id)
            saida.avisos.append(Aviso(
                c.negocio.legado_id, "negocio", str(c.negocio.legado_id),
                f"possível duplicidade com o legado_id {outros}: migrado, conferir com o negócio",
            ))
    aceitos = sorted(candidatos, key=lambda c: c.negocio.legado_id)
    saida.avisos.sort(key=lambda a: a.legado_id)

    # Clientes e processos só dos negócios aceitos (sem órfãos).
    por_cpf: dict[str, list[Candidato]] = {}
    por_cnj: dict[str, list[Candidato]] = {}
    for c in aceitos:
        por_cpf.setdefault(c.negocio.cliente_cpf, []).append(c)
        por_cnj.setdefault(c.negocio.numero_cnj, []).append(c)

    for cpf, grupo in sorted(por_cpf.items()):
        nome = escolher_nome(grupo)
        saida.clientes.append(Cliente(cpf, nome))
        if len({regras.sem_acento(c.cliente_nome).lower() for c in grupo}) > 1:
            saida.avisos.append(Aviso(min(c.negocio.legado_id for c in grupo), "cliente_nome",
                                      " | ".join(sorted({c.cliente_nome for c in grupo})),
                                      f"nomes diferentes para o mesmo CPF: usado {nome!r}"))
    for cnj, grupo in sorted(por_cnj.items()):
        recentes = sorted(grupo, key=lambda c: c.atualizado_em, reverse=True)
        classe = next((c.classe for c in recentes if c.classe), None)
        saida.processos.append(Processo(cnj, grupo[0].tribunal, classe))
        if len({c.classe for c in grupo if c.classe}) > 1:
            saida.avisos.append(Aviso(min(c.negocio.legado_id for c in grupo), "classe",
                                      " | ".join(sorted({c.classe for c in grupo if c.classe})),
                                      f"classes diferentes para o mesmo processo: usada {classe!r}"))
    saida.negocios = [c.negocio for c in aceitos]
    saida.avisos.sort(key=lambda a: a.legado_id)
    saida.rejeitados.sort(key=lambda r: (int(r.legado_id) if r.legado_id.isdigit() else float("inf"), r.legado_id))
    return saida


def main(argv: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    entrada = Path(argv[1]) if len(argv) > 1 else AQUI.parent / "legado.csv"
    destino = Path(argv[2]) if len(argv) > 2 else AQUI / "saida.json"
    saida = transformar(ler_csv(entrada))
    destino.write_text(json.dumps(saida.para_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"{len(saida.negocios)} negócios, {len(saida.clientes)} clientes, "
        f"{len(saida.processos)} processos, {len(saida.rejeitados)} rejeitados, "
        f"{len(saida.avisos)} avisos -> {destino}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
