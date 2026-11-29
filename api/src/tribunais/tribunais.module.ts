import { Module } from '@nestjs/common';
import { TribunaisController } from './tribunais.controller';
import { TribunaisService } from './tribunais.service';

@Module({
  controllers: [TribunaisController],
  providers: [TribunaisService],
})
export class TribunaisModule {}
