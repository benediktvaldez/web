/**
 * Limits on confirmation emails, kept separate from the server action so they
 * can be unit tested without a database.
 *
 * Resend's free plan allows 100 emails a day across the whole account. The cap
 * keeps confirmation emails well under that, so a newsletter issue can still
 * go out on a day the form is under attack.
 */
export const DAILY_CONFIRMATION_CAP = 50;

/** A pending address gets at most one confirmation email in this window. */
export const RESEND_COOLDOWN_MS = 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of the rolling window the daily cap counts over. */
export function capWindowStart(now = Date.now()): Date {
  return new Date(now - DAY_MS);
}

export function isOverDailyCap(sentInWindow: number): boolean {
  return sentInWindow >= DAILY_CONFIRMATION_CAP;
}

/** True when a pending row already got a confirmation email recently. */
export function isInResendCooldown(lastSentAt: Date | null, now = Date.now()): boolean {
  if (!lastSentAt) return false;
  return now - lastSentAt.getTime() < RESEND_COOLDOWN_MS;
}

/** A filled-in honeypot field means a bot filled every input it found. */
export function isHoneypotFilled(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}
