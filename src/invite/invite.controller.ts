import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { InviteService } from './invite.service';
import { RsvpDto } from './dto/rsvp.dto';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

@ApiTags('invite')
@Controller('invite')
export class InviteController {
  constructor(private readonly inviteService: InviteService) {}

  @Get(':token')
  async resolveInvite(@Param('token') token: string) {
    const data = await this.inviteService.resolveInvite(token);
    return { success: true, data };
  }

  // 5 per 15 min per IP — PDF generation launches a full headless browser.
  @Throttle({ default: { limit: 5, ttl: FIFTEEN_MINUTES_MS } })
  @Get(':token/pdf')
  async generateInvitePdf(@Param('token') token: string, @Res() res: Response) {
    const { buffer, filename } = await this.inviteService.generateInvitePdf(token);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  // 10 per 15 min per IP.
  @Throttle({ default: { limit: 10, ttl: FIFTEEN_MINUTES_MS } })
  @Post(':token/rsvp')
  async submitRsvp(@Param('token') token: string, @Body() body: RsvpDto) {
    const data = await this.inviteService.submitRsvp(token, body);
    return { success: true, data, message: 'RSVP submitted successfully!' };
  }
}
