const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type TurnstileResult = 'ok' | 'failed' | 'disabled';

/**
 * Verify a Cloudflare Turnstile token server-side.
 *
 * Returns `'disabled'` when TURNSTILE_SECRET_KEY is not set, so the form keeps
 * working before the keys exist. Every other path fails closed: a missing
 * token, a rejected token or a network error all return `'failed'`.
 */
export async function verifyTurnstile(
  token: string | undefined,
  remoteIp?: string | null,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return 'disabled';
  if (!token) return 'failed';

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true ? 'ok' : 'failed';
  } catch {
    return 'failed';
  }
}
