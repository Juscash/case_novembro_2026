from __future__ import annotations

import re
import unicodedata
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Optional


class ErroCampo(ValueError):
    pass


TRIBUNAIS = {
    "TJSP": "Tribunal de Justiça de São Paulo",
    "TJRJ": "Tribunal de Justiça do Rio de Janeiro",
    "TJMG": "Tribunal de Justiça de Minas Gerais",
    "TJMS": "Tribunal de Justiça de Mato Grosso do Sul",
    "TJPR": "Tribunal de Justiça do Paraná",
    "TRF3": "Tribunal Regional Federal da 3ª Região",
    "TRT2": "Tribunal Regional do Trabalho da 2ª Região",
}

TRIBUNAL_POR_SEGMENTO = {
    ("8", "26"): "TJSP",
    ("8", "19"): "TJRJ",
    ("8", "13"): "TJMG",
    ("8", "12"): "TJMS",
    ("8", "16"): "TJPR",
    ("4", "03"): "TRF3",
    ("5", "02"): "TRT2",
}

STATUS = {
    "em andamento": "EM_ANDAMENTO",
    "concluida": "CONCLUIDO",
    "cancelada": "CANCELADO",
    "cancelada apos assinatura": "CANCELADO",
    "perdida": "PERDIDO",
}


def sem_acento(texto: str) -> str:
    decomposto = unicodedata.normalize("NFD", texto)
    return "".join(c for c in decomposto if unicodedata.category(c) != "Mn")


def espacos(texto: str) -> str:
    return " ".join(texto.split())


def numero_cnj(bruto: str) -> str:
    texto = bruto.strip()
    if not re.fullmatch(r"\d{20}|\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}", texto, flags=re.ASCII):
        raise ErroCampo(f"número CNJ inválido: {bruto!r}")
    digitos = re.sub(r"\D", "", texto)
    n, dv, ano, j, tr, origem = (
        digitos[:7], digitos[7:9], digitos[9:13], digitos[13], digitos[14:16], digitos[16:],
    )
    esperado = 98 - int(n + ano + j + tr + origem + "00") % 97
    if int(dv) != esperado:
        raise ErroCampo(f"dígito verificador do CNJ não confere: {bruto!r}")
    return digitos


def tribunal_do_cnj(cnj: str) -> str:
    sigla = TRIBUNAL_POR_SEGMENTO.get((cnj[13], cnj[14:16]))
    if sigla is None:
        raise ErroCampo(f"tribunal do CNJ ({cnj[13]}.{cnj[14:16]}) não é aceito")
    return sigla


def tribunal_da_coluna(bruto: str) -> Optional[str]:
    texto = espacos(bruto)
    sigla = re.sub(r"[^A-Z0-9]", "", texto.upper())
    if sigla in TRIBUNAIS:
        return sigla
    por_nome = {sem_acento(nome).lower(): s for s, nome in TRIBUNAIS.items()}
    return por_nome.get(sem_acento(texto).lower())


def classe(bruto: str) -> Optional[str]:
    texto = espacos(bruto)
    if not texto or sem_acento(texto).lower() in {"nao se aplica", "n/a", "-"}:
        return None
    return texto


def cpf(bruto: str) -> str:
    texto = bruto.strip()
    if not re.fullmatch(r"\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2}", texto, flags=re.ASCII):
        raise ErroCampo(f"CPF em formato inválido: {bruto!r}")
    digitos = re.sub(r"\D", "", texto)
    if len(set(digitos)) == 1:
        raise ErroCampo(f"CPF inválido (dígitos repetidos): {bruto!r}")
    for tamanho in (9, 10):
        soma = sum(int(d) * (tamanho + 1 - i) for i, d in enumerate(digitos[:tamanho]))
        dv = (soma * 10) % 11 % 10
        if dv != int(digitos[tamanho]):
            raise ErroCampo(f"dígito verificador do CPF não confere: {bruto!r}")
    return digitos


def nome(bruto: str) -> str:
    texto = espacos(bruto)
    if not texto:
        raise ErroCampo("nome do cliente vazio")
    return texto


def nome_bem_formado(texto: str) -> bool:
    return texto != texto.upper() and texto != texto.lower()


PARTICULAS = {"de", "da", "do", "das", "dos", "e"}


def capitalizar(texto: str) -> str:
    palavras = texto.lower().split()
    return " ".join(
        p if (p in PARTICULAS and i > 0) else p[:1].upper() + p[1:]
        for i, p in enumerate(palavras)
    )


def valor_centavos(bruto: str) -> Optional[int]:
    texto = _texto_valor(bruto)
    if not texto:
        return None
    if not re.fullmatch(r"[0-9.,]+", texto, flags=re.ASCII):
        raise ErroCampo(f"valor bruto ilegível: {bruto!r}")
    if "," in texto:
        if "." in texto and texto.rfind(".") > texto.rfind(","):
            raise ErroCampo(f"valor bruto em formato ambíguo (vírgula de milhar?): {bruto!r}")
        normalizado = texto.replace(".", "").replace(",", ".")
    elif valor_so_com_milhar(bruto):
        normalizado = texto.replace(".", "")
    else:
        normalizado = texto
    if not re.fullmatch(r"\d+(\.\d{1,2})?", normalizado, flags=re.ASCII):
        raise ErroCampo(f"valor bruto ilegível (mais de 2 casas ou separadores demais): {bruto!r}")
    return int(Decimal(normalizado) * 100)


def _texto_valor(bruto: str) -> str:
    return bruto.replace("R$", "").strip().replace(" ", "")


def valor_so_com_milhar(bruto: str) -> bool:
    return bool(re.fullmatch(r"\d{1,3}(\.\d{3})+", _texto_valor(bruto), flags=re.ASCII))


def valor_com_ponto_decimal(bruto: str) -> bool:
    return bool(re.fullmatch(r"\d+\.\d{1,2}", _texto_valor(bruto), flags=re.ASCII))


DESAGIO = re.compile(r"\d+([.,]\d+)?%?", flags=re.ASCII)


def desagio_em_fracao(bruto: str) -> bool:
    texto = bruto.strip()
    if not DESAGIO.fullmatch(texto) or texto.endswith("%"):
        return False
    return 0 < Decimal(texto.replace(",", ".")) < 1


def desagio(bruto: str) -> Optional[str]:
    texto = bruto.strip()
    if not texto:
        return None
    if not DESAGIO.fullmatch(texto):
        raise ErroCampo(f"deságio ilegível: {bruto!r}")
    tem_porcento = texto.endswith("%")
    valor = Decimal(texto.rstrip("%").replace(",", "."))
    if not tem_porcento and 0 < valor < 1:
        valor *= 100
    valor = valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if not 0 <= valor < 100:
        raise ErroCampo(f"deságio fora de 0–100%: {bruto!r}")
    return str(valor)


def status(bruto: str) -> str:
    chave = sem_acento(espacos(bruto)).lower()
    if chave == "concluido":
        chave = "concluida"
    if chave not in STATUS:
        raise ErroCampo(f"status sem de-para: {bruto!r}")
    return STATUS[chave]


def data(bruto: str) -> Optional[date]:
    texto = bruto.strip()
    for formato in ("%d/%m/%Y", "%Y-%m-%d") + FORMATOS_DATA_HORA:
        try:
            return datetime.strptime(texto, formato).date()
        except ValueError:
            continue
    return None


FORMATOS_DATA_HORA = ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M:%S")


def data_hora(bruto: str) -> datetime:
    for formato in FORMATOS_DATA_HORA:
        try:
            return datetime.strptime(bruto.strip(), formato)
        except ValueError:
            continue
    raise ErroCampo(f"atualizado_em ilegível: {bruto!r}")
