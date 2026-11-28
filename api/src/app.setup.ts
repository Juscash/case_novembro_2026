import { INestApplication, ValidationPipe } from '@nestjs/common';

export function configureApp(app: INestApplication, corsOrigin = ''): void {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const origins = corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins.length > 0 ? origins : false });

  app.enableShutdownHooks();
}
