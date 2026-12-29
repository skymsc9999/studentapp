import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { StudentsModule } from './students/students.module.js';
import { AuthModule } from './auth/auth.module.js';
import { TopicsModule } from './topics/topics.module.js';
import { PdfModule } from './pdf/pdf.module.js';
import { DatabaseModule } from './database/database.module.js';
import { SyllabusModule } from './syllabus/syllabus.module.js';
import { TimetableModule } from './timetable/timetable.module.js';
import { PlanModule } from './plan/plan.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    StudentsModule,
    AuthModule,
    TopicsModule,
    PdfModule,
    DatabaseModule,
    SyllabusModule,
    TimetableModule,
    PlanModule,
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
