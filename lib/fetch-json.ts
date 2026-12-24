const kept = new Map<string, unknown>();

/** A file kept from earlier in this visit, so a page you return to shows the same rows at once. */
export function keptJson<T>(url: string): T | null {
  return (kept.get(url) as T | undefined) ?? null;
}

export async function fetchJson<T>(url: string, signal: AbortSignal, keep = false): Promise<T> {
  const earlier = keptJson<T>(url);
  if (earlier) return earlier;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const data = await response.json() as T;
  if (keep) kept.set(url, data);
  return data;
}
