"""DTOs do modelo novo (schema-novo.sql) e da saída da migração."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Optional


@dataclass(frozen=True)
class LinhaLegado:
    """Uma linha da tabela `transacao`, como texto cru do CSV."""

    id: str
    processo: str
    tribunal: str
    classe: str
    cliente_nome: str
    cliente_cpf: str
    valor_bruto: str
    desagio: str
    status: str
    data_compra: str
    atualizado_em: str
    problema: str = ""  # linha com colunas a mais ou a menos que o cabeçalho


@dataclass(frozen=True)
class Cliente:
    cpf: str  # 11 dígitos
    nome: str


@dataclass(frozen=True)
class Processo:
    numero_cnj: str  # 20 dígitos
    tribunal_sigla: str
    classe: Optional[str]


@dataclass(frozen=True)
class Negocio:
    legado_id: int
    numero_cnj: str  # chave natural do processo
    cliente_cpf: str  # chave natural do cliente
    valor_bruto_centavos: Optional[int]
    desagio_percentual: Optional[str]  # NUMERIC(5,2) como texto: "30.00"
    status: str
    data_compra: Optional[str]  # AAAA-MM-DD


@dataclass(frozen=True)
class Rejeitado:
    legado_id: str
    motivo: str


@dataclass(frozen=True)
class Aviso:
    legado_id: int
    campo: str
    valor_original: str
    decisao: str


@dataclass
class Saida:
    clientes: list[Cliente] = field(default_factory=list)
    processos: list[Processo] = field(default_factory=list)
    negocios: list[Negocio] = field(default_factory=list)
    rejeitados: list[Rejeitado] = field(default_factory=list)
    avisos: list[Aviso] = field(default_factory=list)

    def para_dict(self) -> dict:
        return {
            "clientes": [asdict(c) for c in self.clientes],
            "processos": [asdict(p) for p in self.processos],
            "negocios": [asdict(n) for n in self.negocios],
            "rejeitados": [asdict(r) for r in self.rejeitados],
            "avisos": [asdict(a) for a in self.avisos],
        }
