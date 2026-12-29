import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { TimetableService } from './timetable.service.js';
import type { GeneratePlanDto, TimetableEntry } from './timetable.service.js';

@Controller('timetable')
@UseGuards(AuthGuard)
export class TimetableController {
  constructor(private readonly timetableService: TimetableService) {}

  @Get()
  getRange(
    @Query('from') from: string,
    @Query('to') to: string,
  ): TimetableEntry[] {
    return this.timetableService.getRange(from, to);
  }

  @Post('generate')
  generate(@Body() dto: GeneratePlanDto,@Req() req:{userId:number}): { created: number } {
    return this.timetableService.generatePlan(dto,req.userId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() patch: { status?: string; minutes?: number; note?: string },
  ): TimetableEntry {
    return this.timetableService.updateEntry(id, patch);
  }
}
