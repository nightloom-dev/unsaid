import { describe, expect, it } from 'vitest';
import { frameCsp, frameDocument } from './index.ts';

describe('sandbox frame policy (INV-2)', () => {
  it('allows nothing but the frame script by hash and blob: Workers', () => {
    const csp = frameCsp('abc=');
    const directives = csp.split(';').map((d) => d.trim());
    expect(directives).toStrictEqual(["default-src 'none'", "script-src 'sha256-abc='", 'worker-src blob:']);
    expect(csp).not.toMatch(/connect-src|unsafe-eval|unsafe-inline|'self'|\*/);
  });

  it('puts the policy before the only script, and the hash matches that script', async () => {
    const doc = await frameDocument();
    const [, hash, script] = /^<!doctype html><meta http-equiv="Content-Security-Policy" content="[^"]*'sha256-([^']+)'[^"]*"><script>([\s\S]*)<\/script>$/.exec(doc) ?? [];
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script));
    expect(hash).toBe(btoa(String.fromCharCode(...new Uint8Array(digest))));
    expect(script).not.toMatch(/<\/script/i);
  });
});
