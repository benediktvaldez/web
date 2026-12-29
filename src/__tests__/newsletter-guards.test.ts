import { describe, it, expect } from 'vitest';
import {
  DAILY_CONFIRMATION_CAP,
  RESEND_COOLDOWN_MS,
  capWindowStart,
  isHoneypotFilled,
  isInResendCooldown,
  isOverDailyCap,
} from '@/lib/newsletter/guards';

describe('newsletter guards', () => {
  it('caps confirmation emails at 50 a day', () => {
    expect(DAILY_CONFIRMATION_CAP).toBe(50);
    expect(isOverDailyCap(49)).toBe(false);
    expect(isOverDailyCap(50)).toBe(true);
    expect(isOverDailyCap(51)).toBe(true);
  });

  it('counts the cap over the last 24 hours', () => {
    const now = Date.UTC(2026, 11, 18, 12);
    expect(capWindowStart(now).toISOString()).toBe('2026-12-17T12:00:00.000Z');
  });

  it('does not resend to a pending address within the cooldown', () => {
    const now = Date.now();
    expect(isInResendCooldown(new Date(now - 60_000), now)).toBe(true);
    expect(isInResendCooldown(new Date(now - RESEND_COOLDOWN_MS + 1), now)).toBe(true);
  });

  it('resends once the cooldown has passed, or when there is no previous send', () => {
    const now = Date.now();
    expect(isInResendCooldown(new Date(now - RESEND_COOLDOWN_MS), now)).toBe(false);
    expect(isInResendCooldown(null, now)).toBe(false);
  });

  it('treats any non-blank honeypot value as a bot', () => {
    expect(isHoneypotFilled(undefined)).toBe(false);
    expect(isHoneypotFilled('')).toBe(false);
    expect(isHoneypotFilled('   ')).toBe(false);
    expect(isHoneypotFilled('https://spam.example')).toBe(true);
  });
});
