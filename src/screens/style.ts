// 図の画面（Svelte）の見た目を入れる。アプリは document の head、設計ボードツールは Shadow DOM の中（:root → :host、body → .app に直して）
export function injectCss(root: Document | ShadowRoot, css: string, name: string) {
  const st = document.createElement("style");
  if (root === document) { st.textContent = css; document.head.appendChild(st); return; }
  let c = css.replace(":root {", ":host {");
  if (!c.includes("html, body { height: 100%; margin: 0; }\n")) throw new Error(`${name} の html, body の行が見つかりません`);
  c = c.replace("html, body { height: 100%; margin: 0; }\n", "");
  const out = c.replace(/^body \{/m, ".app { height: 100%;");
  if (out === c) throw new Error(`${name} の body の行が見つかりません`);
  st.textContent = out; (root as ShadowRoot).prepend(st);
}
