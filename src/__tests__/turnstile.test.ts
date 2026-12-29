import { describe, it, expect, vi, afterEach } from 'vitest';
import { verifyTurnstile } from '@/lib/newsletter/turnstile';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('verifyTurnstile', () => {
  it('is disabled when no secret is configured', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '');
    expect(await verifyTurnstile('anything')).toBe('disabled');
  });

  it('fails closed without a token', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret');
    expect(await verifyTurnstile(undefined)).toBe('failed');
  });

  it('passes when Cloudflare accepts the token', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await verifyTurnstile('tok', '1.2.3.4')).toBe('ok');
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get('secret')).toBe('secret');
    expect(body.get('response')).toBe('tok');
    expect(body.get('remoteip')).toBe('1.2.3.4');
  });

  it('fails when Cloudflare rejects the token or is unreachable', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"success":false}')));
    expect(await verifyTurnstile('tok')).toBe('failed');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')));
    expect(await verifyTurnstile('tok')).toBe('failed');
  });
});
