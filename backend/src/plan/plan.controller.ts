import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { PlanService } from './plan.service.js';
import type { PlanConfig, PlanSummary, StudyLog } from './plan.service.js';

@Controller('plan')
@UseGuards(AuthGuard)
export class PlanController {
  constructor(private readonly planService: PlanService) {}

  @Get('config')
  getConfig(): PlanConfig {
    return this.planService.getConfig();
  }

  @Put('config')
  setConfig(@Body() dto: { examDate?: string; dailyHours?: number }): PlanConfig {
    return this.planService.setConfig(dto);
  }

  @Get('summary')
  getSummary(): PlanSummary {
    return this.planService.getSummary();
  }

  @Post('generate')
  generate(@Req() req: {userId:number}): { created: number; days: number; examDate: string } {
    return this.planService.generatePlan(req.userId);
  }

  @Get('study-logs')
  getStudyLogs(@Query('from') from: string, @Query('to') to: string): StudyLog[] {
    return this.planService.getStudyLogs(from, to);
  }

  @Post('study-logs')
  createStudyLog(
    @Body()
    dto: {
      date: string;
      subjectId: number;
      chapterId?: number | null;
      minutes: number;
      note?: string;
    },
  ): StudyLog {
    return this.planService.createStudyLog(dto);
  }

  @Delete('study-logs/:id')
  deleteStudyLog(@Param('id', ParseIntPipe) id: number): void {
    this.planService.deleteStudyLog(id);
  }
}
