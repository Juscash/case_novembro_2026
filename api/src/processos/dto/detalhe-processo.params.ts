import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import {
  CNJ_DIGITOS,
  mensagemCnjInvalido,
  normalizarNumeroCnj,
  PADRAO_CNJ_ENTRADA,
} from '../../comum/numero-cnj';

export class DetalheProcessoParams {
  @ApiProperty({
    description:
      'Número CNJ completo, com máscara (0000000-00.0000.0.00.0000) ou com 20 dígitos.',
    example: '5449024-33.2021.8.12.0119',
    pattern: PADRAO_CNJ_ENTRADA,
  })
  @Transform(({ value }: { value: unknown }) => normalizarNumeroCnj(value))
  @Matches(CNJ_DIGITOS, { message: mensagemCnjInvalido('numero') })
  numero!: string;
}
