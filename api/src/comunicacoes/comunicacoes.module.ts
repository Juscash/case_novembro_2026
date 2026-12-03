import { Module } from '@nestjs/common';
import { ComunicacoesController } from './comunicacoes.controller';
import { ComunicacoesService } from './comunicacoes.service';
import { ResumoService } from './resumo/resumo.service';

@Module({
  controllers: [ComunicacoesController],
  providers: [ComunicacoesService, ResumoService],
})
export class ComunicacoesModule {}
