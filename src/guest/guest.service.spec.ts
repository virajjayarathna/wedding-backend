import { GuestService } from './guest.service';
import { BadRequestError, NotFoundError } from '../common/errors';

function prismaStub() {
  return {
    weddingDetails: { findUnique: jest.fn() },
    guest: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    admin: { findUnique: jest.fn() },
  } as any;
}

describe('GuestService', () => {
  describe('createGuest', () => {
    it('throws NotFoundError when the admin has no wedding yet', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue(null);
      const service = new GuestService(prisma);
      await expect(service.createGuest('admin_1', { firstRsvpContactId: null } as any)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('rejects first and second RSVP contact being the same id', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1', rsvpContacts: [{ id: 'c1' }] });
      const service = new GuestService(prisma);
      await expect(
        service.createGuest('admin_1', { firstRsvpContactId: 'c1', secondRsvpContactId: 'c1' } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
    });

    it('rejects an RSVP contact id not present on the wedding', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1', rsvpContacts: [{ id: 'c1' }] });
      const service = new GuestService(prisma);
      await expect(
        service.createGuest('admin_1', { firstRsvpContactId: 'does-not-exist' } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
    });
  });

  describe('updateGuest', () => {
    it('caps attendingCount at the guest maxAttendants when marking ATTENDING', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1', rsvpContacts: [] });
      prisma.guest.findFirst.mockResolvedValue({
        id: 'g1',
        maxAttendants: 2,
        attendingCount: null,
        firstRsvpContactId: null,
        secondRsvpContactId: null,
      });
      const service = new GuestService(prisma);

      await expect(
        service.updateGuest('admin_1', 'g1', { rsvpStatus: 'ATTENDING', attendingCount: 5 } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
    });

    it('clears attendingCount when the status is not ATTENDING', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1', rsvpContacts: [] });
      prisma.guest.findFirst.mockResolvedValue({
        id: 'g1',
        maxAttendants: 2,
        attendingCount: 1,
        firstRsvpContactId: null,
        secondRsvpContactId: null,
      });
      const service = new GuestService(prisma);

      await service.updateGuest('admin_1', 'g1', { rsvpStatus: 'DECLINING' } as any);
      expect(prisma.guest.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ attendingCount: null, rsvpUpdatedBy: 'ADMIN' }),
        }),
      );
    });
  });

  describe('bulkCreateGuests', () => {
    it('rejects CSV rows missing a title', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1' });
      const service = new GuestService(prisma);
      await expect(
        service.bulkCreateGuests('admin_1', { csv: 'title,firstname,lastname\n,John,Smith' } as any),
      ).rejects.toBeInstanceOf(BadRequestError);
    });

    it('imports a JSON guest array', async () => {
      const prisma = prismaStub();
      prisma.weddingDetails.findUnique.mockResolvedValue({ id: 'w1' });
      prisma.guest.createMany.mockResolvedValue({ count: 2 });
      const service = new GuestService(prisma);
      const result = await service.bulkCreateGuests('admin_1', {
        guests: [
          { title: 'MR', firstName: 'A', lastName: 'B', maxAttendants: 1 },
          { title: 'MS', firstName: 'C', lastName: 'D', maxAttendants: 1 },
        ],
      } as any);
      expect(result).toEqual({ created: 2 });
    });
  });
});
