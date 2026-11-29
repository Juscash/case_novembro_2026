import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const PAGE_SIZE_PADRAO = 10;
export const PAGE_SIZE_MAXIMO = 50;

export class PaginacaoQuery {
  @ApiPropertyOptional({
    description: 'Número da página, a partir de 1.',
    type: 'integer',
    minimum: 1,
    default: 1,
    example: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page deve ser um número inteiro.' })
  @Min(1, { message: 'page deve ser maior ou igual a 1.' })
  page: number = 1;

  @ApiPropertyOptional({
    description: `Itens por página, no máximo ${PAGE_SIZE_MAXIMO}.`,
    type: 'integer',
    minimum: 1,
    maximum: PAGE_SIZE_MAXIMO,
    default: PAGE_SIZE_PADRAO,
    example: PAGE_SIZE_PADRAO,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize deve ser um número inteiro.' })
  @Min(1, { message: 'pageSize deve ser maior ou igual a 1.' })
  @Max(PAGE_SIZE_MAXIMO, {
    message: `pageSize deve ser no máximo ${PAGE_SIZE_MAXIMO}.`,
  })
  pageSize: number = PAGE_SIZE_PADRAO;
}
