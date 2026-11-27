import { PdfService, PdfWeddingData } from './pdf.service';
import { BadRequestError } from '../common/errors';
import puppeteer from 'puppeteer';

jest.mock('puppeteer', () => ({
  launch: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      setContent: jest.fn(),
      evaluate: jest.fn(),
      pdf: jest.fn().mockResolvedValue(Buffer.from('pdf-content')),
    }),
    close: jest.fn(),
  }),
}));

function completeWedding(overrides: Partial<PdfWeddingData> = {}): PdfWeddingData {
  return {
    brideName: 'Alice',
    groomName: 'Bob',
    weddingDate: '2026-12-25T10:00:00.000Z',
    venueName: 'Winter Wonderland',
    primaryColor: '#ff0000',
    accentColor: '#00ff00',
    pdfFont: 'Great Vibes',
    pdfWeddingDay: 'Friday',
    pdfStartTime: '18:00',
    pdfEndTime: '22:00',
    rsvpDeadline: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('PdfService', () => {
  const service = new PdfService();

  it('rejects wedding data missing a mandatory PDF field', async () => {
    const { pdfFont, ...incomplete } = completeWedding();
    await expect(
      service.generateInvitationPdf(incomplete as PdfWeddingData, { title: 'MR', firstName: 'John', lastName: 'Doe' }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it('renders the couple, venue, and theme colours into the page HTML', async () => {
    const pdfBuffer = await service.generateInvitationPdf(completeWedding(), {
      title: 'MR',
      firstName: 'John',
      lastName: 'Doe',
    });

    expect(pdfBuffer.toString()).toBe('pdf-content');

    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    const html = (page.setContent as jest.Mock).mock.calls[0][0];

    expect(html).toContain('Alice');
    expect(html).toContain('Bob');
    expect(html).toContain('Winter Wonderland');
    expect(html).toContain('#ff0000');
    expect(html).toContain('#00ff00');
    expect(html).toContain('JOHN DOE');
  });
});
