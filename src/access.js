// Cloudflare Access のログイン証明（JWT）を確かめて、メールアドレスを取り出す
//   Access は、ログイン済みの人のリクエストに「Cf-Access-Jwt-Assertion」というヘッダー（署名つきのログイン証明）を付けてくる。
//   それが本当に自分の Access（チームのドメイン）が、このアプリ（AUD）向けに出したものかを、署名・期限で確かめる。
//   設定は wrangler.jsonc の vars：ACCESS_TEAM_DOMAIN（例 xxxx.cloudflareaccess.com）、ACCESS_AUD（Access のアプリの AUD タグ）

const KEYS = { url: "", at: 0, list: [], imported: new Map() }; // 署名を確かめる鍵（1時間覚えておく）

function bytesOf(b64url) {
  const s = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const jsonOf = (b64url) => JSON.parse(new TextDecoder().decode(bytesOf(b64url)));

// "https://xxxx.cloudflareaccess.com/" → "xxxx.cloudflareaccess.com"
export function teamOf(v) {
  return String(v || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
}

// リクエストからログイン証明を取り出す（ヘッダーが無いときはクッキー）
export function tokenOf(request) {
  const h = request.headers.get("cf-access-jwt-assertion");
  if (h) return h.trim();
  const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1].trim() : null;
}

// 署名を確かめずに中身だけ見る（設定がまだのとき、何を入れればよいかを画面に出すためだけに使う）
export function peek(token) {
  try {
    const [, b] = String(token || "").split(".");
    const body = jsonOf(b);
    const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
    return { team: teamOf(body.iss), aud: aud.filter(Boolean).map(String) };
  } catch (_) {
    return null;
  }
}

async function keysOf(team, fresh) {
  const url = `https://${team}/cdn-cgi/access/certs`;
  if (!fresh && KEYS.url === url && Date.now() - KEYS.at < 3600e3) return KEYS.list;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`鍵を読めませんでした（${r.status}）`);
  const j = await r.json();
  KEYS.url = url; KEYS.at = Date.now(); KEYS.list = Array.isArray(j.keys) ? j.keys : []; KEYS.imported.clear();
  return KEYS.list;
}
async function keyFor(team, kid) {
  let jwk = (await keysOf(team, false)).find((k) => k.kid === kid);
  if (!jwk) jwk = (await keysOf(team, true)).find((k) => k.kid === kid); // 鍵が入れかわった直後
  if (!jwk || jwk.kty !== "RSA") return null;
  if (!KEYS.imported.has(kid)) {
    KEYS.imported.set(kid, await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
  }
  return KEYS.imported.get(kid);
}

// 確かめられたら { email, name }、だめなら null
export async function verifyAccess(token, env, now = Date.now()) {
  const team = teamOf(env.ACCESS_TEAM_DOMAIN), aud = String(env.ACCESS_AUD || "").trim();
  if (!team || !aud || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  let head, body;
  try { head = jsonOf(parts[0]); body = jsonOf(parts[1]); } catch (_) { return null; }
  if (head.alg !== "RS256" || !head.kid) return null;
  const key = await keyFor(team, head.kid);
  if (!key) return null;
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytesOf(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!ok) return null;
  const sec = Math.floor(now / 1000);
  if (typeof body.exp !== "number" || body.exp < sec - 60) return null; // 期限切れ（時計のずれを1分まで許す）
  if (typeof body.nbf === "number" && body.nbf > sec + 60) return null;
  if (teamOf(body.iss) !== team) return null; // 自分のチーム以外が出したもの
  const auds = Array.isArray(body.aud) ? body.aud : [body.aud];
  if (!auds.includes(aud)) return null; // ほかのアプリ向けに出したもの
  if (!body.email || typeof body.email !== "string") return null;
  return { email: body.email, name: typeof body.name === "string" ? body.name : "" };
}
