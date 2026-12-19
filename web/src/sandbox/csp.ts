/** The sandbox frame document and its policy. Pure: no DOM, so it is tested on its own. */

/** The policy of the sandbox frame for a frame script with this base64 SHA-256. Blob Workers inherit it (INV-2). */
export function frameCsp(scriptHash: string): string {
  return `default-src 'none'; script-src 'sha256-${scriptHash}'; worker-src blob:`;
}

/** The whole frame document around its only script, allowed by hash. The policy comes first, before any script. */
export async function frameDocument(script: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${frameCsp(hash)}"><script>${script}</script>`;
}
