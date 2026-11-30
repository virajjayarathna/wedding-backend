import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { format } from 'date-fns';
import { config } from '../config/env';

const CEREMONY_TYPE_LABELS: Record<string, string> = {
  WEDDING: 'Wedding',
  HOME_COMING: 'Home-coming',
};

export interface AdminWelcomeEmailInput {
  email: string;
  displayName: string;
  temporaryPassword: string;
  phone?: string | null;
  ceremonyType: string;
  status: string;
  subscriptionEnd?: Date | null;
}

/**
 * Sends the one-time "your admin account was created" email. Gated behind
 * config.email.enabled so nothing goes out — not even an error — unless a
 * superadmin has deliberately turned it on and filled in SMTP credentials.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  private getTransporter(): nodemailer.Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: config.email.smtp.host,
        port: config.email.smtp.port,
        secure: config.email.smtp.secure,
        auth: { user: config.email.smtp.user, pass: config.email.smtp.password },
      });
    }
    return this.transporter;
  }

  async sendAdminWelcomeEmail(input: AdminWelcomeEmailInput): Promise<void> {
    if (!config.email.enabled) {
      this.logger.log(`EMAIL_ENABLED is false — skipping welcome email to ${input.email}`);
      return;
    }

    const subject = 'Your wedding admin account is ready';
    await this.getTransporter().sendMail({
      from: config.email.from,
      to: input.email,
      subject,
      html: renderAdminWelcomeEmail(input),
      text: renderAdminWelcomeEmailText(input),
    });
    this.logger.log(`Sent welcome email to ${input.email}`);
  }
}

function renderAdminWelcomeEmail(input: AdminWelcomeEmailInput): string {
  const ceremonyLabel = CEREMONY_TYPE_LABELS[input.ceremonyType] ?? input.ceremonyType;
  const subscriptionEndLabel = input.subscriptionEnd ? format(input.subscriptionEnd, 'MMMM d, yyyy') : 'Not set';

  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #1e293b;">
      <h2 style="color: #b45309;">Welcome, ${escapeHtml(input.displayName)}!</h2>
      <p>An admin account for your wedding invitation site has been created. Here are your details:</p>
      <table style="width: 100%; border-collapse: collapse;">
        <tr><td style="padding: 6px 0; color: #64748b;">Display name</td><td style="padding: 6px 0;"><strong>${escapeHtml(input.displayName)}</strong></td></tr>
        <tr><td style="padding: 6px 0; color: #64748b;">Email</td><td style="padding: 6px 0;"><strong>${escapeHtml(input.email)}</strong></td></tr>
        <tr><td style="padding: 6px 0; color: #64748b;">Temporary password</td><td style="padding: 6px 0;"><strong>${escapeHtml(input.temporaryPassword)}</strong></td></tr>
        ${input.phone ? `<tr><td style="padding: 6px 0; color: #64748b;">Phone</td><td style="padding: 6px 0;">${escapeHtml(input.phone)}</td></tr>` : ''}
        <tr><td style="padding: 6px 0; color: #64748b;">Ceremony type</td><td style="padding: 6px 0;">${escapeHtml(ceremonyLabel)}</td></tr>
        <tr><td style="padding: 6px 0; color: #64748b;">Subscription status</td><td style="padding: 6px 0;">${escapeHtml(input.status)}</td></tr>
        <tr><td style="padding: 6px 0; color: #64748b;">Subscription end</td><td style="padding: 6px 0;">${escapeHtml(subscriptionEndLabel)}</td></tr>
      </table>
      <p style="margin-top: 20px;">
        <strong>To log in:</strong><br />
        1. Go to <a href="${config.adminPanelLoginUrl}">${config.adminPanelLoginUrl}</a><br />
        2. Sign in with the email and temporary password above<br />
        3. Your temporary password expires ${config.tempPassword.expiryMinutes} minutes after this email is sent — if it's expired, ask your superadmin to reset it
      </p>
    </div>
  `.trim();
}

function renderAdminWelcomeEmailText(input: AdminWelcomeEmailInput): string {
  const ceremonyLabel = CEREMONY_TYPE_LABELS[input.ceremonyType] ?? input.ceremonyType;
  const subscriptionEndLabel = input.subscriptionEnd ? format(input.subscriptionEnd, 'MMMM d, yyyy') : 'Not set';

  const lines = [
    `Welcome, ${input.displayName}!`,
    '',
    'An admin account for your wedding invitation site has been created. Here are your details:',
    `Display name: ${input.displayName}`,
    `Email: ${input.email}`,
    `Temporary password: ${input.temporaryPassword}`,
    ...(input.phone ? [`Phone: ${input.phone}`] : []),
    `Ceremony type: ${ceremonyLabel}`,
    `Subscription status: ${input.status}`,
    `Subscription end: ${subscriptionEndLabel}`,
    '',
    'To log in:',
    `1. Go to ${config.adminPanelLoginUrl}`,
    '2. Sign in with the email and temporary password above',
    `3. Your temporary password expires ${config.tempPassword.expiryMinutes} minutes after this email is sent — if it's expired, ask your superadmin to reset it`,
  ];
  return lines.join('\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
