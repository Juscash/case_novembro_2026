import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const ESQUEMA_BEARER = 'bearer';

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

  configurarDocumentacao(app);

  app.enableShutdownHooks();
}

function configurarDocumentacao(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('JusCash Comunicações API')
    .setDescription(
      'API de consulta de comunicações processuais. ' +
        'Autentique-se em POST /auth/login e envie o token no cabeçalho ' +
        '`Authorization: Bearer <token>` nas rotas protegidas. ' +
        'Erros seguem o formato `{ statusCode, message, error }`, com mensagens em português.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Token obtido em POST /auth/login.',
      },
      ESQUEMA_BEARER,
    )
    .build();

  const documento = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, documento, {
    jsonDocumentUrl: 'docs-json',
  });
}
