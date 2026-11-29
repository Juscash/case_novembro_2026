import { Transform } from 'class-transformer';
import {
  IsOptional,
  Matches,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import {
  CNJ_DIGITOS,
  mensagemCnjInvalido,
  normalizarNumeroCnj,
} from '../../comum/numero-cnj';
import { PaginacaoQuery } from '../../comum/paginacao.query';
import { parseDataIso } from '../../database/importacao';

const SIGLA_TRIBUNAL = /^[A-Z0-9]{2,10}$/;

@ValidatorConstraint({ name: 'dataIso' })
class DataIsoConstraint implements ValidatorConstraintInterface {
  validate(valor: unknown): boolean {
    return parseDataIso(valor) !== null;
  }

  defaultMessage(args: ValidationArguments): string {
    return `${args.property} deve estar no formato YYYY-MM-DD.`;
  }
}

@ValidatorConstraint({ name: 'periodoOrdenado' })
class PeriodoOrdenadoConstraint implements ValidatorConstraintInterface {
  validate(dataFim: unknown, args: ValidationArguments): boolean {
    const { dataInicio } = args.object as { dataInicio?: unknown };
    if (parseDataIso(dataInicio) === null || parseDataIso(dataFim) === null) {
      return true;
    }
    return (dataInicio as string) <= (dataFim as string);
  }

  defaultMessage(): string {
    return 'dataInicio não pode ser posterior a dataFim.';
  }
}

export class ListarComunicacoesQuery extends PaginacaoQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => normalizarNumeroCnj(value))
  @Matches(CNJ_DIGITOS, { message: mensagemCnjInvalido('numeroProcesso') })
  numeroProcesso?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const v = typeof value === 'string' ? value.trim() : value;
    return typeof v === 'string' && /^[A-Za-z0-9]+$/.test(v)
      ? v.toUpperCase()
      : v;
  })
  @Matches(SIGLA_TRIBUNAL, {
    message: 'tribunal deve ser uma sigla válida (ex.: TJSP).',
  })
  tribunal?: string;

  @IsOptional()
  @Validate(DataIsoConstraint)
  dataInicio?: string;

  @IsOptional()
  @Validate(DataIsoConstraint)
  @Validate(PeriodoOrdenadoConstraint)
  dataFim?: string;
}
