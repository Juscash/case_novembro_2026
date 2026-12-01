"""Transformação de ponta a ponta sobre o legado.csv real."""

from pathlib import Path

import pytest

from dtos import LinhaLegado
from transformar import ler_csv, transformar

LEGADO = Path(__file__).resolve().parents[2] / "legado.csv"


@pytest.fixture(scope="module")
def saida():
    return transformar(ler_csv(LEGADO))


def test_cada_linha_vira_negocio_ou_rejeitado(saida):
    ids = {n.legado_id for n in saida.negocios} | {int(r.legado_id) for r in saida.rejeitados}
    assert ids == set(range(1001, 1014))
    assert not ({n.legado_id for n in saida.negocios} & {int(r.legado_id) for r in saida.rejeitados})


def test_rejeitados_com_motivo(saida):
    motivos = {r.legado_id: r.motivo for r in saida.rejeitados}
    assert set(motivos) == {"1004", "1006", "1009", "1013"}
    assert "status" in motivos["1009"]
    assert "CPF" in motivos["1006"]


def test_contagens(saida):
    assert (len(saida.negocios), len(saida.rejeitados)) == (9, 4)
    assert (len(saida.clientes), len(saida.processos)) == (5, 5)


def test_possivel_duplicidade_gera_dois_negocios_e_aviso_em_cada(saida):
    # Acordo: cada linha da transacao vira um negocio, com legado_id único.
    negocios = {n.legado_id: n for n in saida.negocios}
    assert {1001, 1010} <= negocios.keys()
    assert len({n.legado_id for n in saida.negocios}) == len(saida.negocios)
    avisos = {a.legado_id: a.decisao for a in saida.avisos if a.campo == "negocio"}
    assert set(avisos) == {1001, 1010}
    assert "legado_id 1010" in avisos[1001] and "legado_id 1001" in avisos[1010]


def test_cliente_e_processo_unicos_e_sem_orfaos(saida):
    cpfs = [c.cpf for c in saida.clientes]
    cnjs = [p.numero_cnj for p in saida.processos]
    assert len(cpfs) == len(set(cpfs)) and len(cnjs) == len(set(cnjs))
    assert set(cpfs) == {n.cliente_cpf for n in saida.negocios}
    assert set(cnjs) == {n.numero_cnj for n in saida.negocios}


def test_nome_bem_formado_vence_variacoes_de_caixa(saida):
    nomes = {c.cpf: c.nome for c in saida.clientes}
    assert nomes["44771278202"] == "Amélia Mascarenhas Macedo"
    assert nomes["26197306948"] == "Paula Silva Santos"


def test_tribunal_do_cnj_corrige_sigla_desconhecida(saida):
    processo = next(p for p in saida.processos if p.numero_cnj == "36020383720218130089")
    assert processo.tribunal_sigla == "TJMG"
    assert any(a.legado_id == 1005 and a.campo == "tribunal" for a in saida.avisos)


def test_classe_vazia_nao_apaga_a_conhecida(saida):
    processo = next(p for p in saida.processos if p.numero_cnj == "97775615820218190520")
    assert processo.classe == "Cumprimento de sentença"


def _linha(**campos):
    base = dict(
        id="2001", processo="8990609-72.2021.8.26.0375", tribunal="TJSP", classe="Procedimento comum",
        cliente_nome="Amélia Mascarenhas Macedo", cliente_cpf="447.712.782-02", valor_bruto="R$ 1.000,00",
        desagio="30%", status="Em andamento", data_compra="2025-09-01", atualizado_em="2025-09-01 10:00:00",
    )
    base.update(campos)
    return LinhaLegado(**base)


def test_linha_rejeitada_nao_deixa_aviso():
    # Gera avisos (tribunal TJXX, valor vazio, data inválida) e depois cai no CPF.
    linha = _linha(tribunal="TJXX", valor_bruto="", data_compra="31/02/2025", cliente_cpf="111.111.111-11")
    resultado = transformar([linha])
    assert [r.legado_id for r in resultado.rejeitados] == ["2001"]
    assert resultado.negocios == [] and resultado.avisos == []


def test_avisos_so_de_linhas_migradas(saida):
    migrados = {n.legado_id for n in saida.negocios}
    assert {a.legado_id for a in saida.avisos} <= migrados


def test_atualizado_em_ilegivel_vira_aviso_e_nao_rejeita():
    resultado = transformar([_linha(atualizado_em="ontem")])
    assert [n.legado_id for n in resultado.negocios] == [2001]
    assert [(a.campo, a.legado_id) for a in resultado.avisos] == [("atualizado_em", 2001)]


def test_saida_tem_as_chaves_pedidas(saida):
    assert {"clientes", "processos", "negocios", "rejeitados"} <= saida.para_dict().keys()
