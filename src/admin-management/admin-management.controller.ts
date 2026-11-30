import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminManagementService } from './admin-management.service';
import { CreateAdminDto } from './dto/create-admin.dto';
import { UpdateAdminDto } from './dto/update-admin.dto';
import { SubscriptionDto } from './dto/subscription.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('superadmin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Controller('superadmin')
export class AdminManagementController {
  constructor(private readonly adminManagementService: AdminManagementService) {}

  @Get('dashboard')
  async getDashboard() {
    const data = await this.adminManagementService.getDashboard();
    return { success: true, data };
  }

  @Get('admins')
  async listAdmins(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const { admins, total, page: p, limit: l, pages } = await this.adminManagementService.listAdmins({
      page: parseInt(page ?? '1', 10),
      limit: parseInt(limit ?? '20', 10),
      status,
      search,
    });
    return { success: true, data: admins, meta: { total, page: p, limit: l, pages } };
  }

  @Post('admins')
  async createAdmin(@Body() body: CreateAdminDto) {
    const data = await this.adminManagementService.createAdmin(body);
    return { success: true, data };
  }

  @Get('admins/:id')
  async getAdmin(@Param('id') id: string) {
    const data = await this.adminManagementService.getAdmin(id);
    return { success: true, data };
  }

  @Patch('admins/:id')
  async updateAdmin(@Param('id') id: string, @Body() body: UpdateAdminDto) {
    const data = await this.adminManagementService.updateAdmin(id, body);
    return { success: true, data };
  }

  @Delete('admins/:id')
  async deleteAdmin(@Param('id') id: string) {
    await this.adminManagementService.deleteAdmin(id);
    return { success: true, message: 'Admin deleted successfully' };
  }

  @Patch('admins/:id/subscription')
  async updateSubscription(@Param('id') id: string, @Body() body: SubscriptionDto) {
    const data = await this.adminManagementService.updateSubscription(id, body);
    return { success: true, data };
  }

  @Post('admins/:id/reset-password')
  async resetAdminPassword(@Param('id') id: string, @Body() body: ResetPasswordDto) {
    await this.adminManagementService.resetAdminPassword(id, body.newPassword);
    return { success: true, message: 'Password reset successfully' };
  }

  @Post('admins/:id/force-logout')
  async forceLogoutAdmin(@Param('id') id: string) {
    await this.adminManagementService.forceLogout(id);
    return { success: true, message: 'Admin has been logged out of all sessions' };
  }
}
