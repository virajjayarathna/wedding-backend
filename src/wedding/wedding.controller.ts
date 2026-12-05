import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WeddingService } from './wedding.service';
import { UpsertWeddingDto } from './dto/upsert-wedding.dto';
import { TimelineDto } from './dto/timeline.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';
import { BadRequestError } from '../common/errors';

@ApiTags('wedding')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, SubscriptionGuard)
@Roles('ADMIN')
@Controller('admin/wedding')
export class WeddingController {
  constructor(private readonly weddingService: WeddingService) {}

  @Get()
  async getWedding(@CurrentUser() user: JwtPayload) {
    const data = await this.weddingService.getWedding(user.id);
    return { success: true, data };
  }

  @Put()
  async upsertWedding(@CurrentUser() user: JwtPayload, @Body() body: UpsertWeddingDto) {
    const data = await this.weddingService.upsertWedding(user.id, body);
    return { success: true, data };
  }

  @Patch('timeline')
  async updateTimeline(@CurrentUser() user: JwtPayload, @Body() body: TimelineDto) {
    const data = await this.weddingService.updateTimeline(user.id, body);
    return { success: true, data };
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB (supports MP3 audio files)
    }),
  )
  async uploadPhoto(
    @CurrentUser() user: JwtPayload,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('purpose') purpose: string,
  ) {
    if (!file) throw new BadRequestError('No file provided');
    const data = await this.weddingService.uploadPhoto(user.id, purpose, file.mimetype, file.buffer);
    return { success: true, data };
  }

  // Key as a query param (?key=assets/weddings/...): it contains "/", which
  // a path param can't carry reliably through proxies.
  @Delete('gallery')
  async deleteGalleryPhoto(@CurrentUser() user: JwtPayload, @Query('key') key: unknown) {
    if (typeof key !== 'string' || !key.trim()) throw new BadRequestError('No photo was specified to delete.');
    await this.weddingService.deleteGalleryPhoto(user.id, key);
    return { success: true, message: 'Photo removed from gallery' };
  }

  @Get('preview-token')
  async getPreviewToken(@CurrentUser() user: JwtPayload) {
    const data = await this.weddingService.createPreviewToken(user.id);
    return { success: true, data };
  }

  @Patch('publish')
  async togglePublish(@CurrentUser() user: JwtPayload) {
    const data = await this.weddingService.togglePublish(user.id);
    return { success: true, data };
  }

  @Delete('pdf')
  async deleteCustomPdf(@CurrentUser() user: JwtPayload) {
    await this.weddingService.deleteCustomPdf(user.id);
    return { success: true, message: 'Custom invitation PDF removed' };
  }

  @Delete('music')
  async deleteMusic(@CurrentUser() user: JwtPayload) {
    await this.weddingService.deleteMusic(user.id);
    return { success: true, message: 'Background music removed' };
  }
}
