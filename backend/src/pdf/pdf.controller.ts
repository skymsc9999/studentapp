import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { PdfService } from './pdf.service.js';
import type { PdfFileEntry } from './pdf.service.js';

@Controller('pdf')
@UseGuards(AuthGuard)
export class PdfController {
  constructor(private readonly pdfService: PdfService) {}

  @Get('files')
  listFiles(): Promise<PdfFileEntry[]> {
    return this.pdfService.listFiles();
  }

  @Get('file/:name')
  async getFile(@Param('name') name: string, @Res() res: Response): Promise<void> {
    const path = await this.pdfService.getFilePath(name);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${name}"`);
    createReadStream(path).pipe(res);
  }
}
