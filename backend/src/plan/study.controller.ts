import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.js';
import { StudyService } from './study.service.js';

type Owner = { userId: number };
type Payload = Record<string, unknown>;

@Controller('study')
@UseGuards(AuthGuard)
export class StudyController {
  constructor(private readonly study: StudyService) {}
  @Get()
  overview(@Req() { userId }: Owner) {
    return this.study.overview(userId);
  }

  @Patch('chapters/:id')
  chapter(
    @Req() { userId }: Owner,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Payload,
  ) {
    this.study.update(userId, id, body);
    return this.study.overview(userId);
  }
  @Post('sessions')
  session(@Req() { userId }: Owner, @Body() body: Payload) {
    this.study.session(userId, body);
    return this.study.overview(userId);
  }
  @Put('reviews/:id')
  review(@Req() { userId }: Owner, @Param('id', ParseIntPipe) id: number) {
    this.study.review(userId, id);
    return this.study.overview(userId);
  }
  @Put('goal')
  goal(@Req() { userId }: Owner, @Body() body: Payload) {
    this.study.goal(userId, body?.hours);
    return this.study.overview(userId);
  }
  @Post('mocks')
  mock(@Req() { userId }: Owner, @Body() body: Payload) {
    this.study.mock(userId, body);
    return this.study.overview(userId);
  }
  @Post('errors')
  error(@Req() { userId }: Owner, @Body() body: Payload) {
    this.study.mistake(userId, body);
    return this.study.overview(userId);
  }
  @Put('errors/:id')
  reviewed(@Req() { userId }: Owner, @Param('id', ParseIntPipe) id: number) {
    this.study.reviewed(userId, id);
    return this.study.overview(userId);
  }
}
