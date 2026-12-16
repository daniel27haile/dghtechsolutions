import { appendFile } from 'node:fs/promises';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

/**
 * Outgoing email. One message per recipient (never a shared To/BCC list).
 *
 *   MAIL_FROM            "DGH Tech Solutions <news@dghtechsolutions.com>" — turns sending on.
 *   MAIL_POSTAL_ADDRESS  required in production: marketing email must show a postal address (CAN-SPAM).
 *   MAIL_TRANSPORT       ses (default) | console | file:/abs/path.jsonl — console and file are for local
 *                        testing only and are refused when NODE_ENV=production.
 *   SES_REGION           defaults to AWS_REGION.
 *   SES_ACCESS_KEY_ID / SES_SECRET_ACCESS_KEY  optional separate keys; otherwise the standard AWS
 *                        credential chain (AWS_ACCESS_KEY_ID …) is used, so that key needs ses:SendEmail.
 */
export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

export interface MailStatus {
  enabled: boolean;
  mode: 'ses' | 'console' | 'file' | 'off';
  /** Why sending is off, in words an admin can act on. */
  reason?: string;
}

export function mailStatus(env: NodeJS.ProcessEnv = process.env): MailStatus {
  const transport = (env.MAIL_TRANSPORT || 'ses').trim();
  const mode = transport === 'console' ? 'console' : transport.startsWith('file:') ? 'file' : transport === 'ses' ? 'ses' : null;
  if (!mode) return { enabled: false, mode: 'off', reason: `MAIL_TRANSPORT "${transport}" isn't recognized (use ses, console or file:/path).` };
  if (mode !== 'ses') {
    if (env.NODE_ENV === 'production') return { enabled: false, mode: 'off', reason: `MAIL_TRANSPORT=${mode} is for local testing only.` };
    return { enabled: true, mode };
  }
  if (!env.MAIL_FROM) return { enabled: false, mode: 'off', reason: 'Email sending isn\'t set up yet (MAIL_FROM is not set).' };
  if (!(env.SES_REGION || env.AWS_REGION)) return { enabled: false, mode: 'off', reason: 'SES_REGION (or AWS_REGION) is not set.' };
  if (env.NODE_ENV === 'production' && !env.MAIL_POSTAL_ADDRESS) {
    return { enabled: false, mode: 'off', reason: 'MAIL_POSTAL_ADDRESS is not set: announcement emails must show a postal address.' };
  }
  return { enabled: true, mode: 'ses' };
}

export const mailFrom = (): string => process.env.MAIL_FROM || 'DGH Tech Solutions <no-reply@localhost>';

let ses: SESv2Client | null = null;
function sesClient(): SESv2Client {
  if (!ses) {
    const id = process.env.SES_ACCESS_KEY_ID, secret = process.env.SES_SECRET_ACCESS_KEY;
    ses = new SESv2Client({
      region: process.env.SES_REGION || process.env.AWS_REGION,
      ...(id && secret ? { credentials: { accessKeyId: id, secretAccessKey: secret } } : {}),
    });
  }
  return ses;
}

export async function sendMail(mail: OutgoingMail): Promise<void> {
  const status = mailStatus();
  if (!status.enabled) throw new Error(status.reason);
  const headers = Object.entries(mail.headers ?? {}).map(([Name, Value]) => ({ Name, Value }));

  if (status.mode === 'console') {
    console.log(`[mail] to=${mail.to} subject=${JSON.stringify(mail.subject)}\n${mail.text}\n[mail] end`);
    return;
  }
  if (status.mode === 'file') {
    const file = (process.env.MAIL_TRANSPORT as string).slice('file:'.length);
    await appendFile(file, JSON.stringify({ from: mailFrom(), ...mail }) + '\n', { mode: 0o600 });
    return;
  }
  await sesClient().send(new SendEmailCommand({
    FromEmailAddress: mailFrom(),
    Destination: { ToAddresses: [mail.to] },
    Content: {
      Simple: {
        Subject: { Data: mail.subject, Charset: 'UTF-8' },
        Body: { Text: { Data: mail.text, Charset: 'UTF-8' }, Html: { Data: mail.html, Charset: 'UTF-8' } },
        ...(headers.length ? { Headers: headers } : {}),
      },
    },
  }));
}
