import * as nodemailer from 'nodemailer';
import { EmailService } from './email.service';
import { config } from '../config/env';

jest.mock('nodemailer');

describe('EmailService', () => {
  const baseInput = {
    email: 'couple@example.com',
    displayName: 'A & B',
    temporaryPassword: 'SecurePass123!',
    phone: '+94701234567',
    ceremonyType: 'WEDDING',
    status: 'TRIAL',
    subscriptionEnd: null,
  };

  afterEach(() => {
    jest.resetAllMocks();
    config.email.enabled = false;
  });

  it('does nothing when EMAIL_ENABLED is false', async () => {
    config.email.enabled = false;
    const service = new EmailService();
    await service.sendAdminWelcomeEmail(baseInput);
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it('sends the welcome email with the admin details when enabled', async () => {
    config.email.enabled = true;
    const sendMail = jest.fn().mockResolvedValue(undefined);
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });

    const service = new EmailService();
    await service.sendAdminWelcomeEmail(baseInput);

    expect(sendMail).toHaveBeenCalledTimes(1);
    const call = sendMail.mock.calls[0][0];
    expect(call.to).toBe('couple@example.com');
    expect(call.html).toContain('SecurePass123!');
    expect(call.html).toContain('A &amp; B');
    expect(call.text).toContain('SecurePass123!');
  });

  it('propagates a send failure to the caller', async () => {
    config.email.enabled = true;
    const sendMail = jest.fn().mockRejectedValue(new Error('smtp down'));
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });

    const service = new EmailService();
    await expect(service.sendAdminWelcomeEmail(baseInput)).rejects.toThrow('smtp down');
  });
});
