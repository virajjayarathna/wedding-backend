import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { BadRequestError, NotFoundError } from '../common/errors';
import { config } from '../config/env';
import { parseCsv } from './csv-parser.util';
import { CreateGuestDto, UpdateGuestDto } from './dto/guest.dto';
import { BulkGuestsDto } from './dto/bulk-guests.dto';

const TITLE_LABELS: Record<string, string> = {
  MR: 'Mr.',
  MRS: 'Mrs.',
  MR_AND_MRS: 'Mr. & Mrs.',
  MS: 'Ms.',
  DR: 'Dr.',
  FAMILY: 'Family',
  MASTER: 'Master',
  BRIG: 'Brig.',
  BRIG_AND_MRS: 'Brig. and Mrs.',
  MAJ: 'Maj.',
};

@Injectable()
export class GuestService {
  constructor(private readonly prisma: PrismaService) {}

  private async getWeddingForAdmin(adminId: string) {
    const wedding = await this.prisma.weddingDetails.findUnique({ where: { adminId } });
    if (!wedding) {
      throw new NotFoundError('Wedding details not found. Please set up your wedding page first.');
    }
    return wedding;
  }

  /**
   * Ensure the chosen RSVP contact id(s) are distinct and actually exist in
   * the wedding's configured rsvpContacts list (set in the admin "Venue &
   * RSVP" tab).
   */
  private validateRsvpContactSelection(
    wedding: { rsvpContacts: unknown },
    firstId: string | null | undefined,
    secondId: string | null | undefined,
  ): void {
    if (firstId && secondId && firstId === secondId) {
      throw new BadRequestError('First and Second RSVP contact must be different.');
    }
    if (!firstId && !secondId) return;
    const contacts = Array.isArray(wedding.rsvpContacts) ? (wedding.rsvpContacts as Array<{ id: string }>) : [];
    const ids = new Set(contacts.map((c) => c.id));
    if (firstId && !ids.has(firstId)) throw new BadRequestError('Invalid First RSVP contact selected.');
    if (secondId && !ids.has(secondId)) throw new BadRequestError('Invalid Second RSVP contact selected.');
  }

  async listGuests(adminId: string, rsvpStatus?: string, search?: string) {
    const wedding = await this.getWeddingForAdmin(adminId);

    const guests = await this.prisma.guest.findMany({
      where: {
        weddingId: wedding.id,
        ...(rsvpStatus && { rsvpStatus: rsvpStatus as any }),
        ...(search && {
          OR: [
            { firstName: { contains: search, mode: 'insensitive' as const } },
            { lastName: { contains: search, mode: 'insensitive' as const } },
            { phone: { contains: search } },
          ],
        }),
      },
      orderBy: { createdAt: 'desc' },
    });

    return { guests, total: guests.length };
  }

  async createGuest(adminId: string, body: CreateGuestDto) {
    const wedding = await this.getWeddingForAdmin(adminId);
    this.validateRsvpContactSelection(wedding, body.firstRsvpContactId, body.secondRsvpContactId);

    return this.prisma.guest.create({ data: { ...body, weddingId: wedding.id } });
  }

  /** Bulk import guests via JSON array OR raw CSV text. */
  async bulkCreateGuests(adminId: string, body: BulkGuestsDto) {
    const wedding = await this.getWeddingForAdmin(adminId);

    let guestsData: Array<{
      title: string;
      firstName: string;
      lastName: string;
      phone?: string;
      maxAttendants: number;
    }>;

    if ('csv' in body) {
      const rows = parseCsv(body.csv);
      if (rows.length === 0) throw new BadRequestError('No valid rows found in CSV.');
      if (rows.length > 500) throw new BadRequestError('Maximum 500 guests per bulk import.');

      guestsData = rows.map((r) => ({
        title: r.title,
        firstName: r.firstName,
        lastName: r.lastName,
        phone: r.phone,
        maxAttendants: r.maxAttendants ?? 1,
      }));
    } else {
      guestsData = body.guests;
    }

    const missingTitles = guestsData.filter((g) => !g.title || !String(g.title).trim());
    if (missingTitles.length > 0) {
      throw new BadRequestError('Every guest row must have a title.');
    }

    const result = await this.prisma.guest.createMany({
      data: guestsData.map((g) => ({ ...g, weddingId: wedding.id })),
      skipDuplicates: false,
    });

    return { created: result.count };
  }

  async getGuest(adminId: string, id: string) {
    const wedding = await this.getWeddingForAdmin(adminId);
    const guest = await this.prisma.guest.findFirst({ where: { id, weddingId: wedding.id } });
    if (!guest) throw new NotFoundError('Guest not found');
    return guest;
  }

  async updateGuest(adminId: string, id: string, body: UpdateGuestDto) {
    const wedding = await this.getWeddingForAdmin(adminId);

    const guest = await this.prisma.guest.findFirst({ where: { id, weddingId: wedding.id } });
    if (!guest) throw new NotFoundError('Guest not found');

    const nextFirstId = 'firstRsvpContactId' in body ? body.firstRsvpContactId : guest.firstRsvpContactId;
    const nextSecondId = 'secondRsvpContactId' in body ? body.secondRsvpContactId : guest.secondRsvpContactId;
    this.validateRsvpContactSelection(wedding, nextFirstId, nextSecondId);

    const data: Record<string, unknown> = { ...body };

    // Admin manually setting/changing the RSVP status — stamp who did it,
    // same as the guest-facing submitRsvp does for their own submissions.
    // Whichever side writes last wins; there's no locking, so a guest
    // visiting their invite link after an admin edit will still overwrite
    // it via submitRsvp as normal.
    if (body.rsvpStatus) {
      const nextMaxAttendants =
        'maxAttendants' in body && body.maxAttendants !== undefined ? body.maxAttendants : guest.maxAttendants;
      if (body.rsvpStatus === 'ATTENDING') {
        const count = body.attendingCount ?? guest.attendingCount ?? 1;
        if (count > nextMaxAttendants) {
          throw new BadRequestError(`Maximum allowed attendants is ${nextMaxAttendants}. You entered ${count}.`);
        }
        data.attendingCount = count;
      } else {
        data.attendingCount = null;
      }
      data.rsvpUpdatedBy = 'ADMIN';
      data.rsvpSubmittedAt = new Date();
    }

    return this.prisma.guest.update({ where: { id }, data });
  }

  async deleteGuest(adminId: string, id: string) {
    const wedding = await this.getWeddingForAdmin(adminId);
    const guest = await this.prisma.guest.findFirst({ where: { id, weddingId: wedding.id } });
    if (!guest) throw new NotFoundError('Guest not found');

    await this.prisma.guest.delete({ where: { id } });
  }

  async getRsvpSummary(adminId: string) {
    const wedding = await this.getWeddingForAdmin(adminId);

    const [attending, declining, pending, maybe, headcountResult] = await Promise.all([
      this.prisma.guest.count({ where: { weddingId: wedding.id, rsvpStatus: 'ATTENDING' } }),
      this.prisma.guest.count({ where: { weddingId: wedding.id, rsvpStatus: 'DECLINING' } }),
      this.prisma.guest.count({ where: { weddingId: wedding.id, rsvpStatus: 'PENDING' } }),
      this.prisma.guest.count({ where: { weddingId: wedding.id, rsvpStatus: 'MAYBE' } }),
      this.prisma.guest.aggregate({ where: { weddingId: wedding.id, rsvpStatus: 'ATTENDING' }, _sum: { attendingCount: true } }),
    ]);

    return {
      attending,
      declining,
      pending,
      maybe,
      totalGuests: attending + declining + pending + maybe,
      totalConfirmedHeadcount: headcountResult._sum.attendingCount ?? 0,
    };
  }

  async getWhatsAppLink(adminId: string, id: string) {
    const wedding = await this.getWeddingForAdmin(adminId);
    const guest = await this.prisma.guest.findFirst({ where: { id, weddingId: wedding.id } });
    if (!guest) throw new NotFoundError('Guest not found');

    const weddingDetails = await this.prisma.weddingDetails.findUnique({ where: { id: wedding.id } });
    if (!weddingDetails) throw new NotFoundError('Wedding details not found');

    const admin = await this.prisma.admin.findUnique({ where: { id: wedding.adminId }, select: { ceremonyType: true } });
    const isHomeComing = admin?.ceremonyType === 'HOME_COMING';
    const coupleNames = isHomeComing
      ? `${weddingDetails.groomName} & ${weddingDetails.brideName}`
      : `${weddingDetails.brideName} & ${weddingDetails.groomName}`;

    const inviteUrl = `${config.guestInviteBaseUrl}/invite/${guest.token}`;
    const titleLabel = TITLE_LABELS[guest.title] || guest.title;
    const guestName = guest.isFamily
      ? `${titleLabel} ${guest.firstName} ${guest.lastName} and Family`
      : `${titleLabel} ${guest.firstName} ${guest.lastName}`;
    const weddingDate = weddingDetails.weddingDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const message =
      `Dear ${guestName},\n\n` +
      `You are cordially invited to the ${isHomeComing ? 'homecoming' : 'wedding'} of ${coupleNames} ` +
      `on ${weddingDate}.\n\n` +
      `Please view your personal invitation and kindly RSVP here:\n${inviteUrl}\n\n` +
      `We look forward to celebrating with you! \u{1F48D}`;

    // Strip non-numeric chars, keep + prefix
    const phone = guest.phone?.replace(/[^0-9+]/g, '').replace(/^\+/, '') || '';
    const whatsappUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    return { guestName, inviteUrl, whatsappUrl, message, hasPhone: !!phone };
  }

  async regenerateToken(adminId: string, id: string) {
    const wedding = await this.getWeddingForAdmin(adminId);
    const guest = await this.prisma.guest.findFirst({ where: { id, weddingId: wedding.id } });
    if (!guest) throw new NotFoundError('Guest not found');

    let newToken: string;
    let attempts = 0;
    do {
      newToken = randomUUID();
      attempts++;
      if (attempts > 10) throw new Error('Failed to generate unique token');
    } while (await this.prisma.guest.findUnique({ where: { token: newToken } }));

    return this.prisma.guest.update({ where: { id }, data: { token: newToken }, select: { id: true, token: true } });
  }

  downloadCsvTemplate(): string {
    return [
      'title,firstName,lastName,phone,maxAttendants',
      'MR,John,Smith,+94771234567,2',
      'MRS,Jane,Doe,+94777654321,1',
      'MS,Sarah,Johnson,+94711234567,1',
      'FAMILY,The,Johnsons,+94722345678,4',
      'DR,Alan,Brown,,1',
    ].join('\n');
  }
}
