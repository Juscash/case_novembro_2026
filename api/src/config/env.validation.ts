export interface Env {
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  CORS_ORIGIN: string;
  PORT: number;
  /** Opcional: com a chave, o resumo usa o Claude; sem ela, o extrativo. */
  ANTHROPIC_API_KEY: string;
  RESUMO_MODELO: string;
}

const MIN_JWT_SECRET_LENGTH = 32;

export function validateEnv(config: Record<string, unknown>): Env {
  const errors: string[] = [];
  const str = (key: string): string => {
    const value = config[key];
    return typeof value === 'string' ? value.trim() : '';
  };

  const databaseUrl = str('DATABASE_URL');
  if (!databaseUrl) errors.push('DATABASE_URL é obrigatória');

  const jwtSecret = str('JWT_SECRET');
  if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    errors.push(
      `JWT_SECRET é obrigatória e deve ter no mínimo ${MIN_JWT_SECRET_LENGTH} caracteres`,
    );
  }

  const port = Number(str('PORT') || 3000);
  if (!Number.isInteger(port) || port <= 0) errors.push('PORT inválida');

  if (errors.length > 0) {
    throw new Error(`Configuração inválida: ${errors.join('; ')}`);
  }

  return {
    DATABASE_URL: databaseUrl,
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: str('JWT_EXPIRES_IN') || '8h',
    CORS_ORIGIN: str('CORS_ORIGIN'),
    PORT: port,
    ANTHROPIC_API_KEY: str('ANTHROPIC_API_KEY'),
    RESUMO_MODELO: str('RESUMO_MODELO') || 'claude-opus-5-5',
  };
}
