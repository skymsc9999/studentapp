import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PlanController } from './plan.controller.js';
import { PlanService } from './plan.service.js';
import { StudyService } from './study.service.js';
import { StudyController } from './study.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [PlanController, StudyController],
  providers: [PlanService, StudyService],
})
export class PlanModule {}
