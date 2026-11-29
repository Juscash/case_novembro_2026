import { ApiProperty } from '@nestjs/swagger';

export class ErroResponse {
  @ApiProperty({ type: 'integer', description: 'Status HTTP.' })
  statusCode!: number;

  @ApiProperty({
    description:
      'Mensagem em português. Em erros de validação (400), é uma lista de mensagens.',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  })
  message!: string | string[];

  @ApiProperty({ description: 'Nome do status HTTP.' })
  error!: string;
}

export function exemploErro(
  statusCode: number,
  error: string,
  message: string | string[],
): { statusCode: number; message: string | string[]; error: string } {
  return { statusCode, message, error };
}

export const EXEMPLO_401_TOKEN = exemploErro(
  401,
  'Unauthorized',
  'Token de acesso ausente.',
);
