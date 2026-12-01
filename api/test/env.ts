process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://juscash:juscash@localhost:5433/juscash_test?schema=public';
process.env.JWT_SECRET =
  process.env.TEST_JWT_SECRET ?? 'segredo-apenas-para-testes-e2e-0123456789';
process.env.JWT_EXPIRES_IN = '1h';
process.env.CORS_ORIGIN = '';
// Os e2e nunca chamam a IA de verdade, mesmo com uma chave no ambiente.
process.env.ANTHROPIC_API_KEY = '';
