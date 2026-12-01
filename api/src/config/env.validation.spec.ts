import { validateEnv } from './env.validation';

const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica valores padrão', () => {
    expect(validateEnv(BASE)).toEqual({
      ...BASE,
      JWT_EXPIRES_IN: '8h',
      CORS_ORIGIN: '',
      PORT: 3000,
      ANTHROPIC_API_KEY: '',
      RESUMO_MODELO: 'claude-opus-5-5',
    });
  });

  it('recusa JWT_SECRET ausente ou curto', () => {
    expect(() => validateEnv({ ...BASE, JWT_SECRET: undefined })).toThrow(
      'JWT_SECRET',
    );
    expect(() => validateEnv({ ...BASE, JWT_SECRET: 'curto' })).toThrow(
      'JWT_SECRET',
    );
  });

  it('recusa DATABASE_URL ausente sem expor valores', () => {
    expect(() => validateEnv({ JWT_SECRET: BASE.JWT_SECRET })).toThrow(
      /^Configuração inválida: DATABASE_URL é obrigatória$/,
    );
  });
});
