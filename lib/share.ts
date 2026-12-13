// Share-link slugs: 16 random bytes (128 bits) as base64url = 22 characters.
// Unguessable, URL-safe, and matched by the same pattern in the database.

export const SLUG_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateShareSlug(random: (n: number) => Uint8Array = randomBytes): string {
  return toBase64Url(random(16));
}

export function isValidShareSlug(slug: unknown): slug is string {
  return typeof slug === "string" && SLUG_PATTERN.test(slug);
}

export function sharePath(slug: string): string {
  return `/s/${slug}`;
}

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}
