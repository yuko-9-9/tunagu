// 選ぶ（setSel）と、右の欄を開け閉めするボタン
import { $, SEL, ST, UI, panel } from "./core";
import { requestRender } from "./render";
import { renderPanel } from "./panel";
import { placeStk } from "./stk";

export function setSel(keys?) {
  ST.stkPal = false; ST.stkDel = false;
  SEL.clear(); for (const k of keys || []) SEL.add(k);
  ST.sel = SEL.size ? { size: SEL.size } : null;
  requestRender(); renderPanel(true);
}

// 読み込んだあと、ほかのモジュールと決まった順で動かすもの（index.ts）
export function init() {
  UI.panelToggle({ panel, btn: $("pn-tog"), key: "flow", onChange: () => placeStk() }); // 右の欄を開け閉めする（人ごとに覚える）
}
