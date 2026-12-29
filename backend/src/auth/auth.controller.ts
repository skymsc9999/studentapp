import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import type { LoginDto, LoginResponse } from './auth.types.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto): LoginResponse {
    return this.authService.login(dto);
  }
}
