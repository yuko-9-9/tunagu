// サーバーとのやりとり。手元で試すとき（?as=メール）は、その人として送る（src/kit/profile.ts の withAs）
export const withAs = (u: string): string => (window.erProfile ? window.erProfile.withAs(u) : u);

export async function api<T = unknown>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(withAs(path), { ...opts, headers: { "content-type": "application/json", ...((opts.headers as Record<string, string>) || {}) } });
  if (res.status === 401 && res.headers.get("x-tg-login")) toLogin(); // お試し環境：ログインが切れた → ログインの画面へ
  const stop = res.headers.get("x-tg-stop"); if (stop) location.replace(stop); // デモ版：使いすぎ・箱がなくなった → 説明の画面へ
  if (!res.ok) throw new Error((await res.text()) || String(res.status));
  return res.json() as Promise<T>;
}
export const toLogin = (): void => { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search + location.hash); };
export const myId = (): string | null => (window.erProfile && window.erProfile.me() ? window.erProfile.me()!.id : null);
