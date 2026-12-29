import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SyllabusController } from './syllabus.controller.js';
import { SyllabusService } from './syllabus.service.js';

@Module({
  imports: [AuthModule],
  controllers: [SyllabusController],
  providers: [SyllabusService],
})
export class SyllabusModule {}
