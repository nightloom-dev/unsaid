import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { frameCsp, frameDocument } from './csp.ts';

describe('sandbox frame policy (INV-2)', () => {
  it('allows nothing but the frame script by hash and blob: Workers', () => {
    const csp = frameCsp('abc=');
    const directives = csp.split(';').map((d) => d.trim());
    expect(directives).toStrictEqual(["default-src 'none'", "script-src 'sha256-abc='", 'worker-src blob:']);
    expect(csp).not.toMatch(/connect-src|unsafe-eval|unsafe-inline|'self'|\*/);
  });

  it('puts the policy before the only script, and the hash matches that script', async () => {
    const frame = readFileSync(new URL('../../sandbox/frame.js', import.meta.url), 'utf8');
    expect(frame).not.toMatch(/<\/script/i);
    const doc = await frameDocument(frame);
    const [, hash, script] = /^<!doctype html><meta http-equiv="Content-Security-Policy" content="[^"]*'sha256-([^']+)'[^"]*"><script>([\s\S]*)<\/script>$/.exec(doc) ?? [];
    expect(script).toBe(frame);
    expect(hash).toBe(Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(frame))).toString('base64'));
  });
});
