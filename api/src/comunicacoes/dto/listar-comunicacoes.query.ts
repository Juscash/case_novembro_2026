import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const PAGE_SIZE_PADRAO = 10;
export const PAGE_SIZE_MAXIMO = 50;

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
}
