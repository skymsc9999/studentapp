import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { TopicsService } from './topics.service.js';
import type { LibraryTopicsResult, TopicsResult } from './topics.service.js';

@Controller('topics')
@UseGuards(AuthGuard)
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  @Get()
  getTopics(): Promise<TopicsResult> {
    return this.topicsService.getTopics();
  }

  @Get('library')
  getLibraryTopics(): Promise<LibraryTopicsResult> {
    return this.topicsService.getLibraryTopics();
  }
}
