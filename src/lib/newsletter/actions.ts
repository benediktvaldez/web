'use server';

import { z } from 'zod';
import { and, count, eq, gt } from 'drizzle-orm';
import { headers } from 'next/headers';
import { Resend } from 'resend';
import { render } from '@react-email/render';
import { db } from '@/db';
import { subscribers, unsubscribeFeedback } from '@/db/schema';
import { locales, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/getDictionary';
import { newToken, isConfirmTokenExpired } from './tokens';
import { capWindowStart, isHoneypotFilled, isInResendCooldown, isOverDailyCap } from './guards';
import { verifyTurnstile } from './turnstile';
import { ConfirmSubscription } from '@/emails/ConfirmSubscription';

const subscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  locale: z.enum(locales),
  // Anti-spam, see subscribe() below.
  turnstileToken: z.string().max(4096).optional(),
  honeypot: z.string().max(500).optional(),
});

export type SubscribeData = z.infer<typeof subscribeSchema>;

export type ActionResult = { success: true } | { success: false; error: string };

const FEEDBACK_REASONS = ['inboxCleanup', 'notForMe', 'accidental', 'other'] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

const feedbackSchema = z.object({
  token: z.string().min(1),
  reason: z.enum(FEEDBACK_REASONS),
  reasonOther: z.string().trim().max(2000).optional(),
});

export type FeedbackData = z.infer<typeof feedbackSchema>;

export async function subscribe(data: SubscribeData): Promise<ActionResult> {
  const parsed = subscribeSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: 'invalid_email' };
  }

  const { email, locale, turnstileToken, honeypot } = parsed.data;

  // Bots fill every input they find. Fake success so they learn nothing.
  if (isHoneypotFilled(honeypot)) {
    return { success: true };
  }

  // The form posts straight to this action, so a bot can skip the page
  // entirely. Turnstile is the check that holds up against that.
  const h = await headers();
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const turnstile = await verifyTurnstile(turnstileToken, ip);
  if (turnstile === 'failed') {
    return { success: false, error: 'verification_failed' };
  }

  try {
    const existing = await db
      .select()
      .from(subscribers)
      .where(and(eq(subscribers.email, email), eq(subscribers.locale, locale)))
      .limit(1);

    let confirmToken: string;
    let row = existing[0];

    if (row?.status === 'confirmed') {
      return { success: true };
    }

    // Subscription bombing submits the same victim over and over. One
    // confirmation email per address per cooldown window is enough.
    if (row?.status === 'pending' && isInResendCooldown(row.createdAt)) {
      return { success: true };
    }

    // created_at is reset every time a confirmation email goes out, so rows
    // touched in the last 24 hours approximate emails sent in that window.
    const [{ sent }] = await db
      .select({ sent: count() })
      .from(subscribers)
      .where(gt(subscribers.createdAt, capWindowStart()));
    if (isOverDailyCap(sent)) {
      console.warn(`[subscribe] daily confirmation cap reached (${sent}), not sending`);
      return { success: false, error: 'rate_limited' };
    }

    if (row && row.status !== 'unsubscribed') {
      confirmToken = newToken();
      await db
        .update(subscribers)
        .set({ confirmToken, createdAt: new Date() })
        .where(eq(subscribers.id, row.id));
    } else if (row) {
      confirmToken = newToken();
      await db
        .update(subscribers)
        .set({
          status: 'pending',
          confirmToken,
          unsubscribeToken: newToken(),
          createdAt: new Date(),
          confirmedAt: null,
          unsubscribedAt: null,
        })
        .where(eq(subscribers.id, row.id));
    } else {
      confirmToken = newToken();
      const inserted = await db
        .insert(subscribers)
        .values({
          email,
          locale,
          status: 'pending',
          confirmToken,
          unsubscribeToken: newToken(),
        })
        .returning();
      row = inserted[0];
    }

    await sendConfirmationEmail({ email, locale, token: confirmToken });

    return { success: true };
  } catch {
    return { success: false, error: 'send_failed' };
  }
}

export async function confirmSubscription(token: string): Promise<ActionResult> {
  if (!token) return { success: false, error: 'invalid_token' };

  try {
    const row = (
      await db.select().from(subscribers).where(eq(subscribers.confirmToken, token)).limit(1)
    )[0];

    if (!row) return { success: false, error: 'invalid_token' };
    if (isConfirmTokenExpired(row.createdAt)) {
      return { success: false, error: 'expired' };
    }

    await db
      .update(subscribers)
      .set({ status: 'confirmed', confirmToken: null, confirmedAt: new Date() })
      .where(eq(subscribers.id, row.id));

    return { success: true };
  } catch {
    return { success: false, error: 'send_failed' };
  }
}

export type ConfirmTokenState = 'valid' | 'expired' | 'invalid';

/**
 * Read-only token check for rendering the confirm page. The page must not
 * confirm on load: email security scanners open every link in a message, and
 * would confirm subscriptions on the recipient's behalf. Confirming takes a
 * button press (confirmSubscriptionAction).
 */
export async function checkConfirmToken(token: string | undefined): Promise<ConfirmTokenState> {
  if (!token) return 'invalid';
  try {
    const row = (
      await db
        .select({ createdAt: subscribers.createdAt })
        .from(subscribers)
        .where(eq(subscribers.confirmToken, token))
        .limit(1)
    )[0];
    if (!row) return 'invalid';
    return isConfirmTokenExpired(row.createdAt) ? 'expired' : 'valid';
  } catch {
    return 'invalid';
  }
}

export type ConfirmFormState = { status: 'idle' } | { status: 'confirmed' | 'expired' | 'invalid' };

export async function confirmSubscriptionAction(
  _prev: ConfirmFormState,
  formData: FormData,
): Promise<ConfirmFormState> {
  const token = formData.get('token');
  const result = await confirmSubscription(typeof token === 'string' ? token : '');
  if (result.success) return { status: 'confirmed' };
  return { status: result.error === 'expired' ? 'expired' : 'invalid' };
}

export type UnsubscribeTokenState = 'subscribed' | 'unsubscribed' | 'invalid';

/**
 * Read-only token check for rendering the unsubscribe page. Like the confirm
 * page, loading it must not change anything: mail scanners open every link.
 * Unsubscribing takes a button press (unsubscribeAction). The RFC 8058
 * one-click POST in /api/unsubscribe is an explicit action and stays direct.
 */
export async function checkUnsubscribeToken(
  token: string | undefined,
): Promise<UnsubscribeTokenState> {
  if (!token) return 'invalid';
  try {
    const row = (
      await db
        .select({ status: subscribers.status })
        .from(subscribers)
        .where(eq(subscribers.unsubscribeToken, token))
        .limit(1)
    )[0];
    if (!row) return 'invalid';
    return row.status === 'unsubscribed' ? 'unsubscribed' : 'subscribed';
  } catch {
    return 'invalid';
  }
}

export type UnsubscribeFormState = { status: 'idle' | 'unsubscribed' | 'invalid' };

export async function unsubscribeAction(
  _prev: UnsubscribeFormState,
  formData: FormData,
): Promise<UnsubscribeFormState> {
  const token = formData.get('token');
  const result = await unsubscribe(typeof token === 'string' ? token : '');
  return { status: result.success ? 'unsubscribed' : 'invalid' };
}

export async function unsubscribe(token: string): Promise<ActionResult> {
  if (!token) return { success: false, error: 'invalid_token' };

  try {
    const row = (
      await db.select().from(subscribers).where(eq(subscribers.unsubscribeToken, token)).limit(1)
    )[0];

    if (!row) return { success: false, error: 'invalid_token' };

    if (row.status !== 'unsubscribed') {
      await db
        .update(subscribers)
        .set({ status: 'unsubscribed', unsubscribedAt: new Date() })
        .where(eq(subscribers.id, row.id));
    }

    return { success: true };
  } catch {
    return { success: false, error: 'send_failed' };
  }
}

export async function submitUnsubscribeFeedback(data: FeedbackData): Promise<ActionResult> {
  const parsed = feedbackSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: 'invalid_data' };
  }

  const { token, reason, reasonOther } = parsed.data;

  try {
    const row = (
      await db.select().from(subscribers).where(eq(subscribers.unsubscribeToken, token)).limit(1)
    )[0];

    if (!row) return { success: false, error: 'invalid_token' };
    if (row.status !== 'unsubscribed') return { success: false, error: 'not_unsubscribed' };

    await db
      .insert(unsubscribeFeedback)
      .values({
        email: row.email,
        locale: row.locale,
        reason,
        reasonOther: reason === 'other' && reasonOther ? reasonOther : null,
      })
      .onConflictDoNothing({
        target: [unsubscribeFeedback.email, unsubscribeFeedback.locale],
      });

    return { success: true };
  } catch {
    return { success: false, error: 'save_failed' };
  }
}

async function sendConfirmationEmail({
  email,
  locale,
  token,
}: {
  email: string;
  locale: Locale;
  token: string;
}) {
  const t = await getDictionary(locale);
  const siteUrl = (process.env.SITE_URL || 'https://benedikt.valdez.is').replace(/\/$/, '');
  const confirmUrl = `${siteUrl}/${locale}/subscribe/confirm?token=${encodeURIComponent(token)}`;

  const html = await render(
    ConfirmSubscription({ locale, confirmUrl, copy: t.subscribe.confirmEmail }),
  );
  const text = await render(
    ConfirmSubscription({ locale, confirmUrl, copy: t.subscribe.confirmEmail }),
    { plainText: true },
  );

  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: process.env.NEWSLETTER_FROM_EMAIL || 'Benedikt Valdez <benedikt@valdez.is>',
    to: email,
    subject: t.subscribe.confirmEmail.subject,
    html,
    text,
  });
}
