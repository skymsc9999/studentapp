import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PdfController } from './pdf.controller.js';
import { PdfService } from './pdf.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PdfController],
  providers: [PdfService],
})
export class PdfModule {}
