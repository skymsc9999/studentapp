import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TopicsController } from './topics.controller.js';
import { TopicsService } from './topics.service.js';
import { RevisionController } from './revision.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [TopicsController, RevisionController],
  providers: [TopicsService],
  exports: [TopicsService],
})
export class TopicsModule {}
