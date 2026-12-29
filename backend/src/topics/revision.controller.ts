import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { AuthGuard } from '../auth/auth.guard.js';
import * as schema from '../database/schema.js';

const sheets = schema.revisionSheets;
const date = (s: unknown) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
const count = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

@Controller('revision')
@UseGuards(AuthGuard)
export class RevisionController {
  constructor(
    @InjectDrizzle() private readonly db: BetterSQLite3Database<typeof schema>,
  ) {}

  @Get()
  list(@Req() { userId }: { userId: number }) {
    const rows = this.db
      .select()
      .from(sheets)
      .where(eq(sheets.userId, userId))
      .all();
    return Object.fromEntries(rows.map((row) => [row.topic, row.progress]));
  }

  @Put(':topic')
  @HttpCode(204)
  save(
    @Req() { userId }: { userId: number },
    @Param('topic') topic: string,
    @Body() body: Record<string, unknown>,
  ) {
    const {
      status,
      difficulty,
      priority,
      notes,
      mistakes,
      minutes,
      started,
      reviews,
      correct,
      attempts,
      wrong,
    } = body ?? {};
    if (
      !/^(keph|leph|kech|lech|kebo|lebo|extra)-\d{1,2}-\d{1,2}$/.test(topic) ||
      !['New', 'Learning', 'Needs revision', 'Completed'].some(
        (v) => v === status,
      ) ||
      !['Unset', 'Easy', 'Medium', 'Hard'].some((v) => v === difficulty) ||
      !['Normal', 'High', 'Low'].some((v) => v === priority) ||
      typeof notes !== 'string' ||
      notes.length > 5000 ||
      typeof mistakes !== 'string' ||
      mistakes.length > 5000 ||
      !count(minutes) ||
      !count(correct) ||
      !count(attempts) ||
      correct > attempts ||
      !(started === '' || date(started)) ||
      !Array.isArray(reviews) ||
      reviews.length > 5 ||
      !reviews.every(date) ||
      (!started && reviews.length) ||
      !Array.isArray(wrong) ||
      wrong.length > 10 ||
      !wrong.every(count)
    ) {
      throw new BadRequestException('Invalid revision sheet');
    }
    const progress = {
      status,
      difficulty,
      priority,
      notes,
      mistakes,
      minutes,
      started,
      reviews,
      correct,
      attempts,
      wrong,
    };
    this.db
      .insert(sheets)
      .values({ userId, topic, progress })
      .onConflictDoUpdate({
        target: [sheets.userId, sheets.topic],
        set: { progress },
      })
      .run();
  }
}
