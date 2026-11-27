import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res, UseGuards, UsePipes } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from 'nestjs-zod';
import { Response } from 'express';
import { GuestService } from './guest.service';
import { CreateGuestDto, UpdateGuestDto } from './dto/guest.dto';
import { BulkGuestsDto, bulkGuestsSchema } from './dto/bulk-guests.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';

@ApiTags('guests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, SubscriptionGuard)
@Roles('ADMIN')
@Controller('admin/guests')
export class GuestController {
  constructor(private readonly guestService: GuestService) {}

  @Get()
  async listGuests(
    @CurrentUser() user: JwtPayload,
    @Query('rsvpStatus') rsvpStatus?: string,
    @Query('search') search?: string,
  ) {
    const { guests, total } = await this.guestService.listGuests(user.id, rsvpStatus, search);
    return { success: true, data: guests, total };
  }

  @Post()
  async createGuest(@CurrentUser() user: JwtPayload, @Body() body: CreateGuestDto) {
    const data = await this.guestService.createGuest(user.id, body);
    return { success: true, data };
  }

  @Post('bulk')
  @UsePipes(new ZodValidationPipe(bulkGuestsSchema))
  async bulkCreateGuests(@CurrentUser() user: JwtPayload, @Body() body: BulkGuestsDto) {
    const data = await this.guestService.bulkCreateGuests(user.id, body);
    return { success: true, data };
  }

  @Get('rsvp-summary')
  async getRsvpSummary(@CurrentUser() user: JwtPayload) {
    const data = await this.guestService.getRsvpSummary(user.id);
    return { success: true, data };
  }

  @Get('csv-template')
  downloadCsvTemplate(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="guest-import-template.csv"');
    res.send(this.guestService.downloadCsvTemplate());
  }

  @Get(':id')
  async getGuest(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const data = await this.guestService.getGuest(user.id, id);
    return { success: true, data };
  }

  @Patch(':id')
  async updateGuest(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() body: UpdateGuestDto) {
    const data = await this.guestService.updateGuest(user.id, id, body);
    return { success: true, data };
  }

  @Delete(':id')
  async deleteGuest(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    await this.guestService.deleteGuest(user.id, id);
    return { success: true, message: 'Guest deleted' };
  }

  @Get(':id/whatsapp-link')
  async getWhatsAppLink(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const data = await this.guestService.getWhatsAppLink(user.id, id);
    return { success: true, data };
  }

  @Post(':id/regenerate-token')
  async regenerateToken(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const data = await this.guestService.regenerateToken(user.id, id);
    return { success: true, data };
  }
}
