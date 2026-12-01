"""Entradas sujas que não podem derrubar a execução nem passar sem aviso."""

import json
from pathlib import Path

import pytest

import regras
from dtos import LinhaLegado
from regras import ErroCampo
from transformar import ler_csv, transformar

AQUI = Path(__file__).resolve().parents[1]
CABECALHO = "id,processo,tribunal,classe,cliente_nome,cliente_cpf,valor_bruto,desagio,status,data_compra,atualizado_em"
BOA = '2001,8990609-72.2021.8.26.0375,TJSP,Procedimento comum,Ana Lima,447.712.782-02,"R$ 1.000,00",30%,Em andamento,2025-09-01,2025-09-01 10:00:00'


def _linha(**campos):
    base = dict(
        id="2001", processo="8990609-72.2021.8.26.0375", tribunal="TJSP", classe="Procedimento comum",
        cliente_nome="Ana Lima", cliente_cpf="447.712.782-02", valor_bruto="R$ 1.000,00",
        desagio="30%", status="Em andamento", data_compra="2025-09-01", atualizado_em="2025-09-01 10:00:00",
    )
    base.update(campos)
    return LinhaLegado(**base)


# --- leitura do CSV ------------------------------------------------------------

def test_csv_com_bom_e_lido(tmp_path):
    arquivo = tmp_path / "legado.csv"
    arquivo.write_text(CABECALHO + "\n" + BOA + "\n", encoding="utf-8-sig")
    assert [l.id for l in ler_csv(arquivo)] == ["2001"]


def test_linha_com_colunas_a_mais_ou_a_menos_e_rejeitada_sem_derrubar(tmp_path):
    arquivo = tmp_path / "legado.csv"
    curta = "2002,8990609-72.2021.8.26.0375,TJSP"
    longa = BOA.replace("2001,", "2003,", 1) + ",sobra"
    arquivo.write_text("\n".join([CABECALHO, BOA, curta, longa]) + "\n", encoding="utf-8")
    saida = transformar(ler_csv(arquivo))
    assert [n.legado_id for n in saida.negocios] == [2001]
    assert {r.legado_id: r.motivo for r in saida.rejeitados}.keys() == {"2002", "2003"}


def test_id_repetido_migra_so_a_primeira_linha():
    saida = transformar([_linha(), _linha(cliente_nome="Outra Pessoa")])
    assert [n.legado_id for n in saida.negocios] == [2001]
    assert [r.motivo for r in saida.rejeitados] == ["id repetido no legado: só a primeira linha migra"]


# --- dinheiro e percentuais ------------------------------------------------------

@pytest.mark.parametrize("bruto", ["NaN", "Infinity", "1e3", "-100,00", "1,234.56", "1234,567", "1.234.56"])
def test_valor_ilegivel_ou_ambiguo_rejeita(bruto):
    with pytest.raises(ErroCampo):
        regras.valor_centavos(bruto)


@pytest.mark.parametrize("bruto", ["NaN", "99,999%", "0,99999", "100%"])
def test_desagio_que_arredonda_para_100_ou_ilegivel_rejeita(bruto):
    with pytest.raises(ErroCampo):
        regras.desagio(bruto)


def test_digitos_nao_ascii_sao_recusados():
    with pytest.raises(ErroCampo):
        regras.cpf("４４７７１２７８２０２")  # dígitos de largura total


@pytest.mark.parametrize(("bruto", "esperado"), [("2025-09-01T10:00:00", "2025-09-01"), ("2025-09-01 10:00", "2025-09-01")])
def test_data_iso_com_hora(bruto, esperado):
    assert regras.data(bruto).isoformat() == esperado


# --- escolhas entre linhas do mesmo cliente/processo ------------------------------

def test_nome_bem_formado_mais_recente_vence_e_gera_aviso():
    saida = transformar([
        _linha(id="2001", cliente_nome="Ana Lima", atualizado_em="2025-01-01 00:00:00"),
        _linha(id="2002", cliente_nome="Ana Lima Souza", atualizado_em="2025-06-01 00:00:00", valor_bruto="1,00"),
    ])
    assert [c.nome for c in saida.clientes] == ["Ana Lima Souza"]
    assert [a.campo for a in saida.avisos] == ["cliente_nome"]


def test_nome_so_em_caixa_unica_e_capitalizado_sem_aviso():
    saida = transformar([_linha(cliente_nome="ANA DA LIMA"), _linha(id="2002", cliente_nome="ana da lima", valor_bruto="1,00")])
    assert [c.nome for c in saida.clientes] == ["Ana da Lima"]
    assert saida.avisos == []


def test_classe_preenchida_mais_recente_vence_e_gera_aviso():
    saida = transformar([
        _linha(id="2001", classe="Procedimento comum", atualizado_em="2025-01-01 00:00:00"),
        _linha(id="2002", classe="Cumprimento de sentença", atualizado_em="2025-06-01 00:00:00", valor_bruto="1,00"),
    ])
    assert [p.classe for p in saida.processos] == ["Cumprimento de sentença"]
    assert [a.campo for a in saida.avisos] == ["classe"]


# --- o entregável --------------------------------------------------------------

def test_avisos_esperados_no_legado():
    saida = transformar(ler_csv(AQUI.parent / "legado.csv"))
    assert sorted((a.legado_id, a.campo) for a in saida.avisos) == [
        (1001, "negocio"), (1002, "valor_bruto"), (1003, "desagio"), (1003, "valor_bruto"),
        (1005, "tribunal"), (1007, "data_compra"), (1008, "data_compra"), (1008, "valor_bruto"),
        (1010, "negocio"),
    ]


def test_saida_json_versionada_bate_com_a_transformacao():
    gerada = transformar(ler_csv(AQUI.parent / "legado.csv")).para_dict()
    assert json.loads((AQUI / "saida.json").read_text(encoding="utf-8")) == gerada
