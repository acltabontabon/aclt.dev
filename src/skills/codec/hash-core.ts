/** Digests with the platform's Web Crypto. Hashing is one-way; nothing is encrypted. */

export const ALGORITHMS = [
  { id: "SHA-256", bits: 256, broken: false },
  { id: "SHA-384", bits: 384, broken: false },
  { id: "SHA-512", bits: 512, broken: false },
  { id: "SHA-1", bits: 160, broken: true },
] as const;

export type Algorithm = (typeof ALGORITHMS)[number]["id"];

/** Web Crypto digests the whole buffer in memory; past this a tab may run out. */
export const MAX_FILE_BYTES = 512 * 1024 * 1024;

export async function digest(algorithm: Algorithm, data: BufferSource): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest(algorithm, data));
}

export async function digestAll(data: BufferSource): Promise<Record<Algorithm, Uint8Array>> {
  const entries = await Promise.all(ALGORITHMS.map(async (a) => [a.id, await digest(a.id, data)] as const));
  return Object.fromEntries(entries) as Record<Algorithm, Uint8Array>;
}

export function hex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

export function base64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Subresource Integrity value: "sha384-<base64>". */
export function sri(algorithm: Algorithm, bytes: Uint8Array): string | null {
  if (algorithm === "SHA-1") return null;
  return `${algorithm.toLowerCase().replace("-", "")}-${base64(bytes)}`;
}

/**
 * Which algorithm and encoding an expected hash matches, if any. Accepts
 * hex in either case, base64, and "sha256-…" SRI strings.
 */
export function findMatch(expected: string, digests: Partial<Record<Algorithm, Uint8Array>>): { algorithm: Algorithm; as: "hex" | "base64" | "sri" } | null {
  const e = expected.trim();
  if (!e) return null;
  for (const { id } of ALGORITHMS) {
    const d = digests[id];
    if (!d) continue;
    if (e.toLowerCase().replace(/[\s:]/g, "") === hex(d)) return { algorithm: id, as: "hex" };
    if (e === base64(d) || e.replace(/=+$/, "") === base64(d).replace(/=+$/, "")) return { algorithm: id, as: "base64" };
    if (e === sri(id, d)) return { algorithm: id, as: "sri" };
  }
  return null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} byte${n === 1 ? "" : "s"}`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
