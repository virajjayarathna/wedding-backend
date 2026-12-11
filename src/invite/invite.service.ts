import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { BadRequestError, NotFoundError } from '../common/errors';
import { MEDIA_STORAGE_ADAPTER, MediaStorageAdapter } from '../storage/media-storage-adapter.interface';
import { PdfService } from '../pdf/pdf.service';
import { resolvePdfTheme } from '../pdf/theme.util';
import { assertInviteAccessible } from './invite-access.util';
import { verifyPreviewToken } from '../common/preview-token.util';
import { RsvpDto } from './dto/rsvp.dto';

export interface ResolvedRsvpContact {
  id: string;
  name: string;
  phone: string;
}

@Injectable()
export class InviteService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MEDIA_STORAGE_ADAPTER) private readonly storage: MediaStorageAdapter,
    private readonly pdfService: PdfService,
  ) {}

  private toProxyUrl(url: string | null | undefined): string | null {
    if (!url) return null;
    const key = this.storage.extractKeyFromUrl(url);
    if (!key) return url;
    return this.storage.buildPublicUrl(key);
  }

  /**
   * Look up a guest's assigned RSVP contact id in the wedding's configured
   * rsvpContacts list and return the public-safe {id, name, phone} record.
   * Only the two contacts a guest is actually assigned to are ever exposed
   * — the full contact list (and other guests' contacts) is never sent to
   * a guest.
   */
  private resolveRsvpContact(rsvpContacts: unknown, contactId: string | null | undefined): ResolvedRsvpContact | null {
    if (!contactId) return null;
    const contacts = Array.isArray(rsvpContacts) ? (rsvpContacts as ResolvedRsvpContact[]) : [];
    const match = contacts.find((c) => c && c.id === contactId);
    return match ? { id: match.id, name: match.name, phone: match.phone } : null;
  }

  /**
   * Resolves an invite token to a guest. Three kinds of token are accepted:
   *  - a real guest token;
   *  - an admin preview token (see preview-token.util) — signed and
   *    short-lived, so it may show a wedding that isn't published yet;
   *  - the wedding slug — public and guessable, so it still needs the
   *    wedding to be published.
   * Both preview kinds get a synthetic "Preview Guest" that can't RSVP.
   */
  private async resolveGuestByToken(token: string) {
    const guest = await this.prisma.guest.findUnique({ where: { token }, include: { wedding: true } });
    if (guest) return { guest, requirePublished: true };

    const previewWeddingId = verifyPreviewToken(token);
    const wedding = previewWeddingId
      ? await this.prisma.weddingDetails.findUnique({ where: { id: previewWeddingId } })
      : await this.prisma.weddingDetails.findUnique({ where: { weddingSlug: token } });
    if (!wedding) return null;

    return {
      guest: {
        id: 'preview',
        weddingId: wedding.id,
        title: 'MR' as const,
        firstName: 'Preview',
        lastName: 'Guest',
        isFamily: false,
        maxAttendants: 2,
        rsvpStatus: 'PENDING' as const,
        attendingCount: null,
        dietaryNotes: null,
        rsvpSubmittedAt: null,
        firstRsvpContactId: null,
        secondRsvpContactId: null,
        wedding,
      },
      requirePublished: !previewWeddingId,
    };
  }

  async resolveInvite(token: string) {
    const resolved = await this.resolveGuestByToken(token);
    if (!resolved) throw new NotFoundError('This invitation link is invalid or has expired.');

    const { guest } = resolved;
    const weddingDetails = guest.wedding;
    if (resolved.requirePublished && !weddingDetails.isPublished) {
      throw new NotFoundError('This invitation is not yet available.');
    }

    const admin = await this.prisma.admin.findUnique({
      where: { id: weddingDetails.adminId },
      select: { status: true, subscriptionEnd: true, ceremonyType: true },
    });
    if (!admin) throw new NotFoundError('This invitation link is no longer active.');
    assertInviteAccessible(admin, weddingDetails.weddingDate);

    return {
      guest: {
        id: guest.id,
        title: guest.title,
        isFamily: guest.isFamily,
        firstName: guest.firstName,
        lastName: guest.lastName,
        maxAttendants: guest.maxAttendants,
        rsvpStatus: guest.rsvpStatus,
        attendingCount: guest.attendingCount,
        dietaryNotes: guest.dietaryNotes,
        rsvpSubmittedAt: guest.rsvpSubmittedAt,
        firstRsvpContact: this.resolveRsvpContact(weddingDetails.rsvpContacts, guest.firstRsvpContactId),
        secondRsvpContact: this.resolveRsvpContact(weddingDetails.rsvpContacts, guest.secondRsvpContactId),
      },
      wedding: {
        brideName: weddingDetails.brideName,
        groomName: weddingDetails.groomName,
        // Chosen by the superadmin on the admin account. Drives which card
        // template the client renders (bride-first vs. groom-first wording).
        ceremonyType: admin.ceremonyType,
        weddingDate: weddingDetails.weddingDate,
        weddingSlug: weddingDetails.weddingSlug,
        loveStory: weddingDetails.loveStory,
        coverPhotoUrl: this.toProxyUrl(weddingDetails.coverPhotoUrl),
        heroPhotoUrl: this.toProxyUrl(weddingDetails.heroPhotoUrl),
        // Dedicated 1200x630 og:image for WhatsApp / social link previews.
        // Read server-side by the invite page's generateMetadata().
        sharePreviewUrl: this.toProxyUrl(weddingDetails.sharePreviewUrl),
        galleryUrls: weddingDetails.galleryUrls.map((u) => this.toProxyUrl(u) ?? u),
        venueName: weddingDetails.venueName,
        venueAddress: weddingDetails.venueAddress,
        venueMapsUrl: weddingDetails.venueMapsUrl,
        brideFatherName: weddingDetails.brideFatherName,
        groomFatherName: weddingDetails.groomFatherName,
        dressCode: weddingDetails.dressCode,
        dressCodeNote: weddingDetails.dressCodeNote,
        dressCodeColors: weddingDetails.dressCodeColors,
        timeline: weddingDetails.timeline,
        musicUrl: this.toProxyUrl(weddingDetails.musicUrl),
        musicType: weddingDetails.musicType,
        // Theme. Consumed by the client's resolveTheme() — sent whole,
        // including nulls, because "unset" is meaningful there (fall back
        // to the preset).
        themePreset: weddingDetails.themePreset,
        primaryColor: weddingDetails.primaryColor,
        accentColor: weddingDetails.accentColor,
        bgColor: weddingDetails.bgColor,
        surfaceColor: weddingDetails.surfaceColor,
        cardColor: weddingDetails.cardColor,
        textColor: weddingDetails.textColor,
        mutedColor: weddingDetails.mutedColor,
        fontFamily: weddingDetails.fontFamily,
        bodyFont: weddingDetails.bodyFont,
        // Custom logo uploaded in the admin PDF tab — shown on the invite
        // card in place of the bride/groom initials monogram when set.
        pdfLogoUrl: this.toProxyUrl(weddingDetails.pdfLogoUrl),
        pdfFont: weddingDetails.pdfFont,
        // Opening screen (envelope | garden | heirloom | pavilion | crimson | lantern | snowglobe); null lets the guest app decide.
        welcomeTemplate: weddingDetails.welcomeTemplate,
      },
    };
  }

  async submitRsvp(token: string, body: RsvpDto) {
    const guest = await this.prisma.guest.findUnique({ where: { token }, include: { wedding: { select: { isPublished: true } } } });

    if (!guest) {
      const isPreview =
        verifyPreviewToken(token) !== null ||
        (await this.prisma.weddingDetails.findUnique({ where: { weddingSlug: token } })) !== null;
      if (isPreview) {
        throw new BadRequestError('This is a preview link. RSVPs cannot be submitted here.');
      }
      throw new NotFoundError('Invalid invitation token.');
    }

    if (!guest.wedding.isPublished) throw new BadRequestError('This invitation is not active.');

    if (body.rsvpStatus === 'ATTENDING' && body.attendingCount && body.attendingCount > guest.maxAttendants) {
      throw new BadRequestError(`Maximum allowed attendants is ${guest.maxAttendants}. You entered ${body.attendingCount}.`);
    }

    return this.prisma.guest.update({
      where: { token },
      data: {
        rsvpStatus: body.rsvpStatus,
        attendingCount: body.rsvpStatus === 'ATTENDING' ? body.attendingCount ?? 1 : null,
        dietaryNotes: body.dietaryNotes,
        notes: body.notes,
        rsvpSubmittedAt: new Date(),
        rsvpUpdatedBy: 'GUEST',
      },
      select: { id: true, rsvpStatus: true, attendingCount: true, rsvpSubmittedAt: true },
    });
  }

  private async loadCustomPdf(url: string, brideName: string, groomName: string) {
    const key = this.storage.extractKeyFromUrl(url);
    if (!key) throw new NotFoundError('The invitation PDF is not available right now.');
    try {
      const { stream } = await this.storage.getObjectStream(key);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return { buffer: Buffer.concat(chunks), filename: this.pdfFilename(brideName, groomName) };
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === 'NoSuchKey' || name === 'NotFound') throw new NotFoundError('The invitation PDF is not available right now.');
      throw err;
    }
  }

  private pdfFilename(brideName: string, groomName: string): string {
    return `invitation-${brideName}-${groomName}.pdf`.toLowerCase().replace(/[^a-z0-9.-]/g, '-');
  }

  async generateInvitePdf(token: string): Promise<{ buffer: Buffer; filename: string }> {
    // Same resolution as the invite page, so the admin's preview can also
    // download a sample card (addressed to "Preview Guest").
    const resolved = await this.resolveGuestByToken(token);
    if (!resolved) throw new NotFoundError('Invalid invitation token.');

    const { guest } = resolved;
    const weddingDetails = guest.wedding;
    if (resolved.requirePublished && !weddingDetails.isPublished) {
      throw new NotFoundError('This invitation is not yet available.');
    }

    const admin = await this.prisma.admin.findUnique({
      where: { id: weddingDetails.adminId },
      select: { status: true, subscriptionEnd: true, ceremonyType: true },
    });
    if (!admin) throw new NotFoundError('This invitation link is no longer active.');
    assertInviteAccessible(admin, weddingDetails.weddingDate);

    // The admin can upload their own finished invitation and choose it over
    // the generated card. It is the same file for every guest.
    if (weddingDetails.pdfSource === 'CUSTOM' && weddingDetails.customPdfUrl) {
      return this.loadCustomPdf(weddingDetails.customPdfUrl, weddingDetails.brideName, weddingDetails.groomName);
    }

    // Resolve the couple's theme the same way the web invitation does, so
    // the downloadable PDF isn't stuck on gold when they've picked another
    // palette.
    const pdfTheme = resolvePdfTheme(weddingDetails);

    const buffer = await this.pdfService.generateInvitationPdf(
      {
        brideName: weddingDetails.brideName,
        groomName: weddingDetails.groomName,
        ceremonyType: admin.ceremonyType,
        weddingDate: weddingDetails.weddingDate,
        venueName: weddingDetails.venueName,
        venueAddress: weddingDetails.venueAddress,
        primaryColor: pdfTheme.primary,
        accentColor: pdfTheme.primaryLight,
        textColor: pdfTheme.text,
        cardColor: pdfTheme.card,
        pdfLogoUrl: weddingDetails.pdfLogoUrl,
        pdfFont: weddingDetails.pdfFont,
        pdfWeddingDay: weddingDetails.pdfWeddingDay,
        pdfStartTime: weddingDetails.pdfStartTime,
        pdfEndTime: weddingDetails.pdfEndTime,
        pdfCeremonyName: weddingDetails.pdfCeremonyName,
        pdfCeremonyTime: weddingDetails.pdfCeremonyTime,
        rsvpDeadline: weddingDetails.rsvpDeadline,
        brideFatherName: weddingDetails.brideFatherName,
        groomFatherName: weddingDetails.groomFatherName,
        // RSVP contacts printed on the card are this guest's assigned
        // contacts from WeddingDetails.rsvpContacts (configured in the
        // Venue & RSVP tab), same source used for the "First/Second RSVP
        // Contact" selects on /guests.
        firstRsvpContact: this.resolveRsvpContact(weddingDetails.rsvpContacts, guest.firstRsvpContactId),
        secondRsvpContact: this.resolveRsvpContact(weddingDetails.rsvpContacts, guest.secondRsvpContactId),
      },
      { title: guest.title, firstName: guest.firstName, lastName: guest.lastName, isFamily: guest.isFamily },
    );

    const filename = this.pdfFilename(weddingDetails.brideName, weddingDetails.groomName);

    return { buffer, filename };
  }
}
