// デモ版の見本の図の中身を作る。「サンプル入りで作る」と同じ部品（src/kit/samples.ts）を、サーバーでも使う
//   部品は window が無ければ globalThis に入る形なので、読み込むだけで使える。デモ版のときだけ demo.ts が読み込む
import "../kit/flow-kit";
import "../kit/kanban-kit";
import "../kit/prisma-er";
import "../kit/samples";

export function buildSample(kind, me) {
  return globalThis.ErSamples.build(kind, { me });
}
