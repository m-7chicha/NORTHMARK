import nodemailer from 'nodemailer';
import { logger } from './logger.js';

/**
 * Outbound email via SMTP (SMTP_URL, e.g. smtps://user:pass@smtp.example.com:465, and MAIL_FROM).
 * Without SMTP_URL nothing is sent: the caller learns delivered=false and must not claim delivery.
 */
const url = process.env.SMTP_URL || null;
const from = process.env.MAIL_FROM || 'no-reply@localhost';
const transport = url ? nodemailer.createTransport(url) : null;

export const mailConfigured = () => !!transport;

export async function sendMail(to: string, subject: string, text: string): Promise<{ delivered: boolean; error?: string }> {
  if (!transport) { logger.warn('mail.not_configured', { subject }); return { delivered: false, error: 'SMTP_URL not configured' }; }
  try {
    await transport.sendMail({ from, to, subject, text });
    return { delivered: true };
  } catch (e) {
    logger.error('mail.failed', { subject, error: (e as Error).message });
    return { delivered: false, error: (e as Error).message };
  }
}
