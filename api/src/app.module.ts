import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { ComunicacoesModule } from './comunicacoes/comunicacoes.module';
import { validateEnv } from './config/env.validation';
import { PrismaModule } from './prisma/prisma.module';
import { ProcessosModule } from './processos/processos.module';
import { TribunaisModule } from './tribunais/tribunais.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuthModule,
    TribunaisModule,
    ComunicacoesModule,
    ProcessosModule,
  ],
})
export class AppModule {}
