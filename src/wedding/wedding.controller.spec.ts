import { WeddingController } from './wedding.controller';
import { BadRequestError } from '../common/errors';

describe('WeddingController.deleteGalleryPhoto', () => {
  const user = { id: 'admin_1' } as any;

  it('passes the key from ?key= straight through (slashes intact)', async () => {
    const service = { deleteGalleryPhoto: jest.fn().mockResolvedValue(undefined) } as any;
    const controller = new WeddingController(service);
    await controller.deleteGalleryPhoto(user, 'assets/weddings/admin_1/gallery/1-a.jpg');
    expect(service.deleteGalleryPhoto).toHaveBeenCalledWith('admin_1', 'assets/weddings/admin_1/gallery/1-a.jpg');
  });

  it.each([undefined, '', '   ', ['a', 'b']])('rejects a missing or malformed key (%p)', async (key) => {
    const service = { deleteGalleryPhoto: jest.fn() } as any;
    const controller = new WeddingController(service);
    await expect(controller.deleteGalleryPhoto(user, key)).rejects.toBeInstanceOf(BadRequestError);
    expect(service.deleteGalleryPhoto).not.toHaveBeenCalled();
  });
});
