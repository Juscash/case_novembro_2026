import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';
import {
  CNJ_DIGITOS,
  mensagemCnjInvalido,
  normalizarNumeroCnj,
} from '../../comum/numero-cnj';

export class DetalheProcessoParams {
  @Transform(({ value }: { value: unknown }) => normalizarNumeroCnj(value))
  @Matches(CNJ_DIGITOS, { message: mensagemCnjInvalido('numero') })
  numero!: string;
}
