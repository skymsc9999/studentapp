import { Body, Controller, Get, Param, ParseIntPipe, Patch } from '@nestjs/common';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { SyllabusService } from './syllabus.service.js';
import type { SyllabusChapter, SyllabusSubject } from './syllabus.service.js';

@Controller()
@UseGuards(AuthGuard)
export class SyllabusController {
  constructor(private readonly syllabusService: SyllabusService) {}

  @Get('syllabus')
  getSyllabus(): SyllabusSubject[] {
    return this.syllabusService.getSyllabus();
  }

  @Patch('chapters/:id')
  setChapterCompleted(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { completed: boolean },
  ): SyllabusChapter {
    return this.syllabusService.setChapterCompleted(id, body.completed === true);
  }

  @Patch('chapters/:id/state')
  setChapterState(
    @Param('id', ParseIntPipe) id: number,
    @Body()
    body: { status?: string; notes?: string | null; revise?: boolean },
  ): SyllabusChapter {
    return this.syllabusService.setChapterState(id, body);
  }
}
