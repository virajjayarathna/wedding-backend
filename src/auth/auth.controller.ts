import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('superadmin/login')
  async loginSuperAdmin(@Body() body: LoginDto) {
    const result = await this.authService.loginSuperAdmin(body.email, body.password);
    return { success: true, ...result };
  }

  @Post('admin/login')
  async loginAdmin(@Body() body: LoginDto) {
    const result = await this.authService.loginAdmin(body.email, body.password);
    return { success: true, ...result };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('admin/me')
  async getAdminMe(@CurrentUser() user: JwtPayload) {
    const data = await this.authService.getAdminMe(user.id);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Patch('admin/change-password')
  async changeAdminPassword(@CurrentUser() user: JwtPayload, @Body() body: ChangePasswordDto) {
    await this.authService.changeAdminPassword(user.id, body.currentPassword, body.newPassword);
    return { success: true, message: 'Password changed successfully' };
  }
}
