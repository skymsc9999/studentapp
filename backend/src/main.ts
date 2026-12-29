import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  });
  await app.listen(process.env.PORT ?? 3000);
}
// Hostinger loads this entry with require(), which cannot await an ESM module.
bootstrap().catch((error: unknown) => {
  console.error('Backend startup failed:', error);
  process.exit(1);
});
