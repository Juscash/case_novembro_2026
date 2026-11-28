import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { parseDataIso } from '../../database/importacao';

export const PAGE_SIZE_PADRAO = 10;
export const PAGE_SIZE_MAXIMO = 50;

const MASCARA_CNJ = /^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
const CNJ_DIGITOS = /^\d{20}$/;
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

export class ListarComunicacoesQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page deve ser um número inteiro.' })
  @Min(1, { message: 'page deve ser maior ou igual a 1.' })
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize deve ser um número inteiro.' })
  @Min(1, { message: 'pageSize deve ser maior ou igual a 1.' })
  @Max(PAGE_SIZE_MAXIMO, {
    message: `pageSize deve ser no máximo ${PAGE_SIZE_MAXIMO}.`,
  })
  pageSize: number = PAGE_SIZE_PADRAO;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const v = typeof value === 'string' ? value.trim() : value;
    return typeof v === 'string' && (MASCARA_CNJ.test(v) || CNJ_DIGITOS.test(v))
      ? v.replace(/\D/g, '')
      : v;
  })
  @Matches(CNJ_DIGITOS, {
    message:
      'numeroProcesso deve ser um número CNJ completo, com máscara (0000000-00.0000.0.00.0000) ou com 20 dígitos.',
  })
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
