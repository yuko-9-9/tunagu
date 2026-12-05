// サーバーとのやりとり。手元で試すとき（?as=メール）は、その人として送る（public/lib/profile.js の withAs）
export const withAs = (u: string): string => (window.erProfile ? window.erProfile.withAs(u) : u);

export async function api<T = unknown>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(withAs(path), { ...opts, headers: { "content-type": "application/json", ...((opts.headers as Record<string, string>) || {}) } });
  if (!res.ok) throw new Error((await res.text()) || String(res.status));
  return res.json() as Promise<T>;
}
export const myId = (): string | null => (window.erProfile && window.erProfile.me() ? window.erProfile.me()!.id : null);
