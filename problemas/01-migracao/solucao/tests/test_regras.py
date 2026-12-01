"""Regras mais arriscadas: dinheiro, identificadores, status e datas."""

import pytest

import regras
from regras import ErroCampo


@pytest.mark.parametrize(
    ("bruto", "centavos"),
    [
        ("R$ 15.000,00", 1500000),
        ("4.750,00", 475000),
        ("R$ 42.300,10", 4230010),
        ("15.000", 1500000),  # ponto de milhar, sem vírgula
        ("1234.5", 123450),  # ponto decimal
        ("", None),
    ],
)
def test_valor_em_centavos_nos_formatos_do_legado(bruto, centavos):
    assert regras.valor_centavos(bruto) == centavos


@pytest.mark.parametrize(
    ("bruto", "percentual"),
    [("30%", "30.00"), ("25", "25.00"), ("0,3", "30.00"), ("1", "1.00"), ("30,5%", "30.50"), ("", None)],
)
def test_desagio_normalizado_para_duas_casas(bruto, percentual):
    assert regras.desagio(bruto) == percentual


@pytest.mark.parametrize("bruto", ["150%", "-5%", "abc"])
def test_desagio_invalido_rejeita(bruto):
    with pytest.raises(ErroCampo):
        regras.desagio(bruto)


def test_cnj_com_e_sem_mascara_vira_o_mesmo_numero():
    assert (
        regras.numero_cnj(" 8990609-72.2021.8.26.0375 ")
        == regras.numero_cnj("89906097220218260375")
        == "89906097220218260375"
    )


@pytest.mark.parametrize(
    "bruto",
    ["ver anexo", "0001234-56.2021.8.26", "8990609-73.2021.8.26.0375"],  # o último: DV errado
)
def test_cnj_invalido_rejeita(bruto):
    with pytest.raises(ErroCampo):
        regras.numero_cnj(bruto)


def test_tribunal_vem_do_numero_cnj():
    assert regras.tribunal_do_cnj("36020383720218130089") == "TJMG"
    assert regras.tribunal_do_cnj("40376561720214030565") == "TRF3"


@pytest.mark.parametrize(
    ("bruto", "sigla"),
    [("TJ-SP", "TJSP"), ("tjsp", "TJSP"), ("Tribunal de Justiça do Rio de Janeiro", "TJRJ"), ("TJXX", None)],
)
def test_tribunal_da_coluna(bruto, sigla):
    assert regras.tribunal_da_coluna(bruto) == sigla


def test_cpf_com_e_sem_mascara():
    assert regras.cpf("447.712.782-02") == regras.cpf("44771278202") == "44771278202"


@pytest.mark.parametrize("bruto", ["111.111.111-11", "447.712.782-03", "4477127820"])
def test_cpf_invalido_rejeita(bruto):
    with pytest.raises(ErroCampo):
        regras.cpf(bruto)


@pytest.mark.parametrize(
    ("bruto", "enum"),
    [
        ("Concluída", "CONCLUIDO"),
        ("concluido", "CONCLUIDO"),
        ("CANCELADA após assinatura", "CANCELADO"),
        ("perdida", "PERDIDO"),
        (" Em andamento ", "EM_ANDAMENTO"),
    ],
)
def test_status_pelo_de_para(bruto, enum):
    assert regras.status(bruto) == enum


def test_status_fora_do_de_para_rejeita():
    with pytest.raises(ErroCampo):
        regras.status("Aguardando assistente")


@pytest.mark.parametrize(
    ("bruto", "esperado"),
    [
        ("15/08/2025", "2025-08-15"),
        ("2025-09-02", "2025-09-02"),
        ("2025-08-15 23:40:00", "2025-08-15"),
        ("0000-00-00", None),
        ("31/02/2025", None),
    ],
)
def test_datas(bruto, esperado):
    resultado = regras.data(bruto)
    assert (resultado.isoformat() if resultado else None) == esperado
