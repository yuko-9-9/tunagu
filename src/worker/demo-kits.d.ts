// demo-kits.js の型（中身は画面と共通の部品 src/kit。型の決まりがサーバーと違うので、ここで形だけ決める）
export function buildSample(kind: string, me: string): Record<string, Record<string, unknown>> | null;
