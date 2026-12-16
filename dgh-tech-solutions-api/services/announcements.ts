import { createHmac, timingSafeEqual } from 'node:crypto';
import { Types } from 'mongoose';
import Announcement from '../models/Announcement';
import User from '../models/User';
import { sendMail } from './mailer';

/**
 * Announcement emails to learners who opted in. Each learner gets their own message with a personal
 * unsubscribe link and one-click unsubscribe headers (RFC 8058). Recipients are sent in _id order and
 * the announcement saves its place after every email, so a restart resumes without duplicates, and
 * anyone who unsubscribes while a send is running is skipped.
 */

// ── Unsubscribe links ─────────────────────────────────────────────────────────

/** Signed per learner, so a link can't be altered to unsubscribe someone else. Needs no stored token. */
export function unsubscribeToken(userId: string): string {
  return createHmac('sha256', process.env.JWT_SECRET as string).update(`unsubscribe:${userId}`).digest('base64url').slice(0, 32);
}

export function validUnsubscribe(userId: unknown, token: unknown): userId is string {
  if (typeof userId !== 'string' || typeof token !== 'string' || !Types.ObjectId.isValid(userId)) return false;
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const siteUrl = () => (process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/$/, '');
const apiUrl  = () => (process.env.API_PUBLIC_URL || `${siteUrl()}/api`).replace(/\/$/, '');

export function unsubscribeLinks(userId: string): { page: string; oneClick: string } {
  const q = `u=${userId}&t=${unsubscribeToken(userId)}`;
  return { page: `${siteUrl()}/unsubscribe?${q}`, oneClick: `${apiUrl()}/users/unsubscribe?${q}` };
}

// ── Rendering ─────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text in, simple HTML out: blank lines make paragraphs, single newlines line breaks, URLs links. */
function bodyHtml(body: string): string {
  return body.trim().split(/\n\s*\n/).map(p => {
    const html = esc(p.trim())
      .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, url => `<a href="${url}" style="color:#1b5bd9">${url}</a>`)
      .replace(/\n/g, '<br>');
    return `<p style="margin:0 0 16px">${html}</p>`;
  }).join('');
}

export function renderAnnouncement(a: { subject: string; body: string }, recipient: { name?: string; unsubscribeUrl: string }) {
  const first = (recipient.name ?? '').trim().split(/\s+/)[0];
  const greeting = first ? `Hi ${first},` : 'Hi,';
  const address = process.env.MAIL_POSTAL_ADDRESS?.trim();
  const why = 'You\'re getting this because you chose to receive announcements from DGH Tech Solutions.';

  const text = [
    greeting, '', a.body.trim(), '', '—', 'DGH Tech Solutions', siteUrl(), '',
    why, `Unsubscribe: ${recipient.unsubscribeUrl}`, ...(address ? [address] : []),
  ].join('\n');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(a.subject)}</title></head>
<body style="margin:0;padding:0;background:#f6f8fb">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#0f172a">
<p style="margin:0 0 24px;font-weight:700;font-size:18px">DGH Tech Solutions</p>
<p style="margin:0 0 16px">${esc(greeting)}</p>
${bodyHtml(a.body)}
<hr style="border:0;border-top:1px solid #e2e8f0;margin:32px 0 16px">
<p style="margin:0;font-size:13px;line-height:1.5;color:#64748b">${esc(why)}
<a href="${esc(recipient.unsubscribeUrl)}" style="color:#64748b">Unsubscribe</a>${address ? `<br>${esc(address)}` : ''}</p>
</div></body></html>`;

  return { text, html };
}

export async function sendAnnouncementTo(
  a: { subject: string; body: string },
  to: { _id: string; email: string; name?: string },
): Promise<void> {
  const links = unsubscribeLinks(to._id);
  const { text, html } = renderAnnouncement(a, { name: to.name, unsubscribeUrl: links.page });
  await sendMail({
    to: to.email, subject: a.subject, text, html,
    headers: { 'List-Unsubscribe': `<${links.oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

// ── Sending ───────────────────────────────────────────────────────────────────

/** Stop after this many failures in a row: something systemic (credentials, quota), not one bad address. */
const MAX_FAILURES_IN_A_ROW = 5;
const running = new Set<string>();
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const ratePerSecond = () => {
  const n = Number(process.env.MAIL_RATE_PER_SEC);
  return Number.isFinite(n) && n > 0 ? n : 10;
};

export const isRunning = (id: string) => running.has(id);

/** Sends (or resumes) one announcement. Returns when it has finished or stopped. */
export async function runAnnouncement(id: string): Promise<void> {
  if (running.has(id)) return;
  running.add(id);
  try {
    const a = await Announcement.findById(id);
    if (!a || a.status !== 'sending') return;
    const gap = 1000 / ratePerSecond();

    let streakStart: Types.ObjectId | undefined = a.lastUserId; // checkpoint before the current failure streak
    let streak = 0;
    let lastError = '';

    for (;;) {
      const batch = await User.find({ announcements: true, ...(a.lastUserId ? { _id: { $gt: a.lastUserId } } : {}) })
        .sort({ _id: 1 }).limit(100).select('_id email name').lean();
      if (!batch.length) break;

      for (const u of batch) {
        const started = Date.now();
        // Re-check right before sending: they may have unsubscribed since the batch was read.
        const still = await User.exists({ _id: u._id, announcements: true });
        if (still) {
          try {
            await sendAnnouncementTo(a, { _id: String(u._id), email: u.email, name: u.name });
            a.sentCount += 1;
            streak = 0;
            streakStart = u._id as Types.ObjectId;
          } catch (err) {
            a.failedCount += 1;
            streak += 1;
            lastError = err instanceof Error ? err.message : String(err);
            console.error(`[announcements] ${id}: send failed (${streak} in a row): ${lastError.slice(0, 200)}`);
          }
        } else if (streak === 0) {
          streakStart = u._id as Types.ObjectId;
        }
        a.lastUserId = u._id as Types.ObjectId;

        if (streak >= MAX_FAILURES_IN_A_ROW) {
          // Rewind to before the streak so "Resume" retries those learners instead of skipping them.
          a.failedCount -= streak;
          a.lastUserId = streakStart;
          a.status = 'failed';
          a.lastError = lastError.slice(0, 500);
          a.finishedAt = new Date();
          await a.save();
          return;
        }
        await Announcement.updateOne({ _id: a._id, status: 'sending' },
          { $set: { sentCount: a.sentCount, failedCount: a.failedCount, lastUserId: a.lastUserId } });

        const wait = gap - (Date.now() - started);
        if (wait > 0) await sleep(wait);
      }
    }

    a.status = 'sent';
    a.finishedAt = new Date();
    if (lastError) a.lastError = lastError.slice(0, 500);
    await a.save();
  } catch (err) {
    console.error(`[announcements] ${id}: stopped: ${err instanceof Error ? err.message : err}`);
    await Announcement.updateOne({ _id: id }, { $set: { status: 'failed', lastError: 'Sending stopped unexpectedly. Resume to continue.', finishedAt: new Date() } }).catch(() => {});
  } finally {
    running.delete(id);
  }
}

/** On startup: carry on with any send that was interrupted by a restart or deploy. */
export async function resumeInterruptedAnnouncements(): Promise<void> {
  const open = await Announcement.find({ status: 'sending' }).select('_id').lean();
  for (const a of open) {
    console.log(`[announcements] resuming ${a._id}`);
    void runAnnouncement(String(a._id));
  }
}

