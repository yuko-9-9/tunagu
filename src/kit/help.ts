/* 使い方（絵つき）。どの画面でも同じ形で出す
   タブは「この図の使い方」（図の種類ごと）と「どの図でも共通」。一覧の画面は共通だけ
   HelpKit.setup({ kind, auto, seenKeys, env })  ページに1回。kind：図の種類（関数でも。一覧は null）。auto：初めて開いたときに出す。
                                                env："artifact" なら、アーティファクト版の言い方（公開範囲は2つ・名前はアカウントのものなど）
   HelpKit.addCards(kind, cards, lead)           その種類だけのカードを入れかえる（ER図は画面の中にあるものを渡す）
   HelpKit.open(tab)                             開く（tab："kind" か "common"） */
(function () {
  "use strict";
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const M = isMac ? "⌘" : "Ctrl+", OPT = isMac ? "⌥" : "Alt+", MK = isMac ? "⌘" : "Ctrl"; // MK：キー1つだけ書くとき
  const k = (s) => `<kbd>${s}</kbd>`, ui = (s, d?) => `<span class="hk-ui${d ? " danger" : ""}">${s}</span>`;
  const NAMES = { free: "自由ボード", er: "ER図", flow: "フローチャート", board: "付箋ボード", screen: "画面遷移図", kanban: "カンバン" };
  const sv = (inner) => `<svg viewBox="0 0 240 86" aria-hidden="true" font-family="inherit">${inner}</svg>`;
  const card = (title, svg, items) => `<section class="hk-card">${svg}<h3>${title}</h3><ol>${items.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join("")}</ol></section>`;

  /* ---------- 絵 ---------- */
  const P = {
    list: sv(`<rect x="8" y="7" width="224" height="16" rx="4" fill="#fff" stroke="#dcdfe5"/><rect x="12" y="10" width="24" height="10" rx="3" fill="#15171c"/><rect x="40" y="10" width="30" height="10" rx="3" fill="#e3edff"/><rect x="74" y="10" width="30" height="10" rx="3" fill="#fff1c7"/><rect x="108" y="10" width="30" height="10" rx="3" fill="#ffe3ec"/><text x="200" y="18.6" font-size="8" fill="#3b3f48" text-anchor="middle" font-weight="700">＋ 新しい図</text>
      <rect x="14" y="30" width="62" height="48" rx="6" fill="#fff" stroke="#d9dbe1"/><path d="M14 36a6 6 0 0 1 6-6h50a6 6 0 0 1 6 6v20H14z" fill="#e3f1f1"/><rect x="20" y="62" width="40" height="5" rx="2" fill="#5d6470"/><rect x="20" y="70" width="24" height="4" rx="2" fill="#c9ccd3"/>
      <rect x="88" y="30" width="62" height="48" rx="6" fill="#fff" stroke="#d9dbe1"/><path d="M88 36a6 6 0 0 1 6-6h50a6 6 0 0 1 6 6v20H88z" fill="#fff1c7"/><rect x="94" y="62" width="44" height="5" rx="2" fill="#5d6470"/><rect x="94" y="70" width="20" height="4" rx="2" fill="#c9ccd3"/>
      <rect x="162" y="30" width="62" height="48" rx="6" fill="none" stroke="#a8adb8" stroke-dasharray="4 3"/><path d="M193 45v16M185 53h16" stroke="#5c6270" stroke-width="2.2" stroke-linecap="round"/>`),
    scope: sv(`<g><rect x="10" y="28" width="68" height="30" rx="15" fill="#f1f2f5"/><circle cx="26" cy="39" r="4" fill="none" stroke="#6b717d" stroke-width="1.8"/><path d="M19 50c0-4 3-6 7-6s7 2 7 6" fill="none" stroke="#6b717d" stroke-width="1.8"/><text x="38" y="47" font-size="10" font-weight="700" fill="#4b505c">みんな</text></g>
      <g><rect x="86" y="28" width="72" height="30" rx="15" fill="#e7ebff"/><circle cx="100" cy="39" r="4" fill="none" stroke="#2a3bb5" stroke-width="1.8"/><path d="M93 50c0-4 3-6 7-6s7 2 7 6" fill="none" stroke="#2a3bb5" stroke-width="1.8"/><path d="M108 40h6M111 37v6" stroke="#2a3bb5" stroke-width="1.8" stroke-linecap="round"/><text x="118" y="47" font-size="10" font-weight="700" fill="#2a3bb5">選んだ人</text></g>
      <g><rect x="166" y="28" width="66" height="30" rx="15" fill="#fff0dc"/><rect x="176" y="40" width="11" height="9" rx="2" fill="none" stroke="#a24a06" stroke-width="1.8"/><path d="M178.5 40v-2.5a3 3 0 0 1 6 0V40" fill="none" stroke="#a24a06" stroke-width="1.8"/><text x="192" y="47" font-size="10" font-weight="700" fill="#a24a06">自分だけ</text></g>`),
    collab: sv(`<rect x="24" y="16" width="92" height="54" rx="8" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.6"/><rect x="36" y="38" width="60" height="5" rx="2" fill="#1c3f8c" opacity=".55"/>
      <path d="M100 52l14 5-6 2-2 6z" fill="#e5484d" stroke="#fff" stroke-width="1"/><rect x="112" y="62" width="36" height="13" rx="6.5" fill="#e5484d"/><text x="130" y="71.5" font-size="8" font-weight="700" fill="#fff" text-anchor="middle">さとう</text>
      <path d="M150 22l14 5-6 2-2 6z" fill="#2e9a68" stroke="#fff" stroke-width="1"/><rect x="162" y="32" width="34" height="13" rx="6.5" fill="#2e9a68"/><text x="179" y="41.5" font-size="8" font-weight="700" fill="#fff" text-anchor="middle">すずき</text>
      <path d="M190 52h34a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5h-24l-7 6v-6h-3a5 5 0 0 1-5-5V57a5 5 0 0 1 5-5z" fill="#fff" stroke="#c9ccd3"/><rect x="194" y="59" width="26" height="4" rx="2" fill="#7a7f8a"/><rect x="194" y="66" width="16" height="4" rx="2" fill="#c9ccd3"/>`),
    history: sv(`<path d="M24 46H216" stroke="#c9ccd3" stroke-width="2.4" stroke-linecap="round"/>${[40, 88, 136, 184].map((x, i) => `<circle cx="${x}" cy="46" r="${i === 1 ? 8 : 6}" fill="${i === 1 ? "#2563eb" : "#fff"}" stroke="${i === 1 ? "#2563eb" : "#8a8f99"}" stroke-width="2"/>`).join("")}<text x="88" y="70" font-size="9" fill="#2563eb" font-weight="700" text-anchor="middle">この版に戻す</text><text x="184" y="70" font-size="9" fill="#5c6270" text-anchor="middle">いま</text>
      <path d="M176 26c-20-14-60-14-80 0" fill="none" stroke="#2563eb" stroke-width="1.8" stroke-dasharray="4 3"/><path d="M96 26l2-8M96 26l8 1" stroke="#2563eb" stroke-width="1.8" stroke-linecap="round"/>`),
    view: sv(`<rect x="10" y="8" width="176" height="70" rx="8" fill="#fff" stroke="#d9dbe1"/><rect x="30" y="22" width="44" height="26" rx="5" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.4"/><rect x="100" y="38" width="48" height="26" rx="5" fill="#fff5d6" stroke="#d09a12" stroke-width="1.4"/>
      <rect x="16" y="58" width="44" height="14" rx="5" fill="#fff" stroke="#c9ccd3"/><text x="27" y="68.5" font-size="10" fill="#3b3f48" text-anchor="middle">−</text><text x="49" y="68.5" font-size="10" fill="#3b3f48" text-anchor="middle">＋</text>
      <circle cx="208" cy="36" r="13" fill="none" stroke="#1a1a1a" stroke-width="2.6"/><path d="M217 46l12 12" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/><path d="M203 36h10M208 31v10" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>`),
    text: sv(`<rect x="20" y="10" width="120" height="20" rx="10" fill="#fff" stroke="#c9ccd3"/>${["#ffe08a", "#ffb3c1", "#a9cbff", "#b5e8c8"].map((c, i) => `<circle cx="${34 + i * 16}" cy="20" r="5.5" fill="${c}" stroke="#00000022"/>`).join("")}<text x="104" y="24" font-size="10" font-weight="700" fill="#3b3f48">Aa</text><path d="M120 16v8M117 20h6" stroke="#3b3f48" stroke-width="1.4"/>
      <path d="M22 36h96v40l-12 0H22z" fill="#fff5c2"/><rect x="32" y="48" width="64" height="5" rx="2" fill="#7a5600" opacity=".7"/><rect x="32" y="58" width="44" height="5" rx="2" fill="#7a5600" opacity=".5"/>
      <rect x="160" y="22" width="56" height="54" rx="6" fill="#fff" stroke="#c9ccd3"/><rect x="176" y="16" width="24" height="12" rx="4" fill="#e4e6eb"/><rect x="170" y="38" width="36" height="4" rx="2" fill="#8a8f99"/><rect x="170" y="47" width="28" height="4" rx="2" fill="#8a8f99"/><text x="188" y="68" font-size="9" font-weight="700" fill="#3b3f48" text-anchor="middle">${M}V</text>`),
    icons: sv(`${([[22, "#1a1a1a", '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>'], [62, "#1f4fd1", '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.7 3.1-6.2 7-6.2s7 2.5 7 6.2"/>'], [102, "#e2762a", '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.8 7 8.2 6 8.2-6"/>'], [142, "#1f9a9c", '<path d="M7.2 18.5h9.9a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6 1.5 3.3 3.3 0 0 0 .2 6.5z"/>']] as [number, string, string][]).map(([x, c, d]) => `<rect x="${x}" y="14" width="34" height="34" rx="8" fill="#fff" stroke="#e1e4ea"/><g transform="translate(${x + 5},19) scale(1)" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</g>`).join("")}
      <rect x="186" y="14" width="34" height="34" rx="8" fill="#fff" stroke="#e1e4ea"/><path d="M203 20l3.4 7 7.6 1-5.5 5.3 1.3 7.6-6.8-3.6-6.8 3.6 1.3-7.6-5.5-5.3 7.6-1z" fill="#f2c14e" stroke="#d09a12" stroke-width="1.2" stroke-linejoin="round"/>
      <rect x="20" y="58" width="200" height="18" rx="9" fill="#fff" stroke="#c9ccd3"/><circle cx="32" cy="67" r="4" fill="none" stroke="#5c6270" stroke-width="1.6"/><path d="M35 70l3 3" stroke="#5c6270" stroke-width="1.6" stroke-linecap="round"/><text x="44" y="70.5" font-size="9" fill="#5c6270">家・メール・user・cloud …</text>`),
    fPlace: sv(`<rect x="10" y="8" width="34" height="70" rx="8" fill="#fff" stroke="#d9dbe1"/><rect x="17" y="15" width="20" height="14" rx="2" fill="#fff5c2"/><rect x="17" y="34" width="20" height="12" rx="3" fill="#eaf1ff" stroke="#4a78e0"/><rect x="17" y="51" width="20" height="12" rx="3" fill="#fff" stroke="#3c3c38"/><path d="M27 66l3 6h-6z" fill="#e6f6ee" stroke="#2e9a68"/>
      <path d="M48 36c20 0 30-6 46-2" fill="none" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="4 3"/><path d="M94 34l-6-4M94 34l-6 4" stroke="#2563eb" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M104 18h56v40l-12 0H104z" fill="#fff5c2"/><rect x="112" y="30" width="36" height="4" rx="2" fill="#7a5600" opacity=".6"/><rect x="170" y="24" width="56" height="34" rx="6" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.4"/><rect x="180" y="38" width="36" height="5" rx="2" fill="#1c3f8c" opacity=".5"/><text x="150" y="76" font-size="9" fill="#5c6270" text-anchor="middle">ダブルクリックでも付箋</text>`),
    fKind: sv(`<rect x="14" y="10" width="96" height="20" rx="6" fill="#eceef2"/><text x="24" y="24" font-size="10" font-weight="700" fill="#33373d">自由ボード ▾</text><rect x="14" y="34" width="120" height="46" rx="8" fill="#fff" stroke="#d9dbe1"/>${[["#fff1c7", "フローチャート"], ["#ffe3ec", "付箋ボード"], ["#e3edff", "画面遷移図"]].map(([c, t], i) => `<rect x="20" y="${39 + i * 13}" width="10" height="10" rx="3" fill="${c}"/><text x="35" y="${47.5 + i * 13}" font-size="9" fill="#33373d">${t}</text>`).join("")}<path d="M150 50h30" stroke="#8a8f99" stroke-width="1.6"/><path d="M180 50l-6-4M180 50l-6 4" stroke="#8a8f99" stroke-width="1.6" stroke-linecap="round"/><text x="206" y="47" font-size="9" fill="#5c6270" text-anchor="middle">中身は</text><text x="206" y="59" font-size="9" fill="#5c6270" text-anchor="middle">そのまま</text>`),
    connect: sv(`<rect x="18" y="26" width="70" height="36" rx="7" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.6"/><circle cx="88" cy="44" r="5" fill="#2563eb" stroke="#fff" stroke-width="1.5"/><path d="M93 44h56" stroke="#4a5568" stroke-width="1.8"/><path d="M151 44l-8-5v10z" fill="#4a5568"/><rect x="152" y="26" width="70" height="36" rx="7" fill="#e6f6ee" stroke="#2e9a68" stroke-width="1.6"/><circle cx="53" cy="76" r="7" fill="#2563eb"/><path d="M53 72v8M49 76h8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><text x="65" y="79" font-size="9" fill="#5c6270">＋ か Tab で次の図形</text>`),
    flowPlace: sv(`<rect x="10" y="8" width="34" height="70" rx="8" fill="#fff" stroke="#d9dbe1"/><rect x="16" y="14" width="22" height="10" rx="5" fill="#e6f6ee" stroke="#2e9a68"/><rect x="16" y="29" width="22" height="10" rx="2" fill="#eaf1ff" stroke="#4a78e0"/><path d="M27 44l11 6-11 6-11-6z" fill="#fff5d6" stroke="#d09a12"/><path d="M18 62h18l-3 8H15z" fill="#f1ebff" stroke="#7d58e6"/>
      <rect x="84" y="10" width="60" height="18" rx="9" fill="#e6f6ee" stroke="#2e9a68" stroke-width="1.4"/><path d="M114 28v8" stroke="#4a5568" stroke-width="1.6"/><rect x="84" y="36" width="60" height="18" rx="3" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.4"/><path d="M114 54v6" stroke="#4a5568" stroke-width="1.6"/><path d="M114 60l26 10-26 10-26-10z" fill="#fff5d6" stroke="#d09a12" stroke-width="1.4"/><path d="M140 70h30" stroke="#4a5568" stroke-width="1.6"/><text x="156" y="66" font-size="8" fill="#5c6270" text-anchor="middle">はい</text><rect x="170" y="62" width="56" height="16" rx="3" fill="#eaf1ff" stroke="#4a78e0" stroke-width="1.4"/>`),
    flowText: sv(`<path d="M120 6v74" stroke="#ff4fa3" stroke-width="1.2" stroke-dasharray="3 3"/><rect x="40" y="18" width="80" height="40" rx="7" fill="#eaf1ff" stroke="#2563eb" stroke-width="2"/>${[[40, 18], [120, 18], [40, 58], [120, 58]].map(([x, y]) => `<rect x="${x - 3.5}" y="${y - 3.5}" width="7" height="7" rx="1.5" fill="#fff" stroke="#2563eb" stroke-width="1.4"/>`).join("")}<rect x="54" y="34" width="44" height="6" rx="2" fill="#1c3f8c" opacity=".55"/><path d="M100 30v14" stroke="#1a1a1a" stroke-width="1.6"/><rect x="140" y="34" width="66" height="34" rx="7" fill="#fff5d6" stroke="#d09a12" stroke-width="1.4"/><path d="M173 34V20" stroke="#ff4fa3" stroke-width="1.2" stroke-dasharray="3 3"/>`),
    lanes: sv(`<rect x="10" y="8" width="220" height="70" rx="4" fill="#fff" stroke="#4a78e0" stroke-width="1.2"/><rect x="10" y="8" width="22" height="35" fill="#d3e2ff"/><rect x="10" y="43" width="22" height="35" fill="#c8ecd9"/><path d="M10 43h220" stroke="#4a78e0" stroke-width="1.2"/><rect x="48" y="16" width="44" height="18" rx="3" fill="#eaf1ff" stroke="#4a78e0"/><rect x="112" y="16" width="44" height="18" rx="3" fill="#eaf1ff" stroke="#4a78e0"/><rect x="112" y="52" width="44" height="18" rx="3" fill="#e6f6ee" stroke="#2e9a68"/><path d="M92 25h18M134 34v16" stroke="#4a5568" stroke-width="1.4"/><rect x="176" y="52" width="46" height="18" rx="9" fill="#15171c"/><text x="199" y="64" font-size="9" font-weight="700" fill="#fff" text-anchor="middle">整える</text>`),
    bPlace: sv(`${([["#fff5c2", 18], ["#ffd6de", 82], ["#d6e8ff", 146]] as [string, number][]).map(([c, x]) => `<path d="M${x} 14h56v44l-12 0H${x}z" fill="${c}"/><rect x="${x + 8}" y="26" width="38" height="4" rx="2" fill="#3b3b37" opacity=".45"/><rect x="${x + 8}" y="34" width="26" height="4" rx="2" fill="#3b3b37" opacity=".3"/>`).join("")}<path d="M76 70h56" stroke="#2563eb" stroke-width="1.6"/><path d="M132 70l-6-4M132 70l-6 4" stroke="#2563eb" stroke-width="1.6" stroke-linecap="round"/><text x="104" y="82" font-size="9" fill="#2563eb" text-anchor="middle" font-weight="700">Tab</text>`),
    vote: sv(`<path d="M30 10h80v58l-14 0H30z" fill="#fff5c2"/><rect x="40" y="22" width="56" height="5" rx="2" fill="#3b3b37" opacity=".45"/><rect x="40" y="31" width="40" height="5" rx="2" fill="#3b3b37" opacity=".3"/><rect x="40" y="48" width="34" height="16" rx="8" fill="#2563eb"/><circle cx="49" cy="56" r="3.4" fill="#fff"/><text x="60" y="60" font-size="10" font-weight="700" fill="#fff">3</text>
      <rect x="132" y="12" width="96" height="62" rx="8" fill="#fff" stroke="#d9dbe1"/>${[["1", 3, 64], ["2", 2, 44], ["3", 1, 24]].map(([n, , w], i) => `<text x="142" y="${30 + i * 16}" font-size="9" font-weight="700" fill="#3b3f48">${n}</text><rect x="152" y="${23 + i * 16}" width="${w}" height="9" rx="3" fill="#ffe08a"/>`).join("")}`),
    tpl: sv(`${[["#e6f6ee", "#2e9a68", "Keep"], ["#fde9ec", "#d64560", "Problem"], ["#eaf1ff", "#4a78e0", "Try"]].map(([f, s, t], i) => `<rect x="${12 + i * 74}" y="8" width="68" height="70" rx="4" fill="${f}" stroke="${s}" stroke-width="1.2"/><rect x="${12 + i * 74}" y="8" width="68" height="16" fill="${s}" opacity=".22"/><text x="${46 + i * 74}" y="19.5" font-size="9" font-weight="700" fill="${s}" text-anchor="middle">${t}</text><path d="M${20 + i * 74} 32h30v24l-6 0H${20 + i * 74}z" fill="#fff5c2"/>`).join("")}`),
    face: sv(`<path d="M60 10h112v62l-16 0H60z" fill="#ffd6de"/><rect x="72" y="22" width="80" height="5" rx="2" fill="#3b3b37" opacity=".45"/><rect x="72" y="32" width="56" height="5" rx="2" fill="#3b3b37" opacity=".3"/><circle cx="76" cy="60" r="9" fill="#fff" stroke="#e2762a" stroke-width="1.6"/><circle cx="76" cy="57.5" r="3" fill="#e2762a"/><path d="M70 65c1.5-3 3.5-4 6-4s4.5 1 6 4" fill="#e2762a"/><rect x="88" y="52" width="58" height="16" rx="8" fill="#15171c"/><text x="117" y="63" font-size="8.5" fill="#fff" text-anchor="middle">書いた人：さとう</text>`),
    sDev: sv(`<rect x="10" y="12" width="78" height="54" rx="5" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M15 12h68a5 5 0 0 1 5 5v4H10v-4a5 5 0 0 1 5-5z" fill="#ecece7"/>${["#ef7b70", "#f2c14e", "#69c27e"].map((c, i) => `<circle cx="${17 + i * 6}" cy="16.5" r="2" fill="${c}"/>`).join("")}
      <rect x="98" y="10" width="30" height="58" rx="7" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><rect x="108" y="13" width="10" height="2.4" rx="1.2" fill="#3c3c38" opacity=".35"/>
      <rect x="138" y="12" width="44" height="58" rx="6" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><circle cx="160" cy="16" r="1.5" fill="#3c3c38" opacity=".4"/>
      <rect x="190" y="22" width="42" height="34" rx="6" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M196 22h30a6 6 0 0 1 6 6v2h-42v-2a6 6 0 0 1 6-6z" fill="#ecece7"/><path d="M223 24.5l3.5 3.5M226.5 24.5l-3.5 3.5" stroke="#3c3c38" stroke-width="1.1"/>
      ${[["パソコン", 49], ["スマホ", 113], ["タブレット", 160], ["モーダル", 211]].map(([t, x]) => `<text x="${x}" y="80" font-size="8.5" fill="#5c6270" text-anchor="middle">${t}</text>`).join("")}`),
    sCode: sv(`<rect x="12" y="10" width="96" height="62" rx="5" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M17 10h86a5 5 0 0 1 5 5v4H12v-4a5 5 0 0 1 5-5z" fill="#ecece7"/><text x="102" y="17.5" font-size="7.5" font-weight="700" fill="#1a1a1a" text-anchor="end">S-01</text><rect x="26" y="36" width="60" height="5" rx="2" fill="#3c3c38" opacity=".5"/>
      <rect x="124" y="10" width="106" height="62" rx="8" fill="#fff" stroke="#d9dbe1"/>${[["S-01", "ログイン"], ["S-02", "ホーム"], ["S-03", "設定"]].map(([c, t], i) => `<rect x="132" y="${18 + i * 17}" width="26" height="12" rx="4" fill="#e3edff"/><text x="145" y="${27 + i * 17}" font-size="7.5" font-weight="700" fill="#1c3f8c" text-anchor="middle">${c}</text><text x="164" y="${27.5 + i * 17}" font-size="9" fill="#33373d">${t}</text>`).join("")}`),
    sFlow: sv(`<rect x="12" y="16" width="70" height="48" rx="5" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M17 16h60a5 5 0 0 1 5 5v3H12v-3a5 5 0 0 1 5-5z" fill="#ecece7"/><text x="47" y="46" font-size="9" fill="#1a1a1a" text-anchor="middle">ログイン</text>
      <circle cx="82" cy="40" r="4.5" fill="#2563eb" stroke="#fff" stroke-width="1.4"/><path d="M87 40h66" stroke="#4a5568" stroke-width="1.7"/><path d="M157 40l-8-5v10z" fill="#4a5568"/><rect x="92" y="28" width="56" height="15" rx="7.5" fill="#fff" stroke="#d8d8d1"/><text x="120" y="38.5" font-size="8" fill="#333" text-anchor="middle">ログインを押す</text>
      <rect x="158" y="16" width="70" height="48" rx="5" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M163 16h60a5 5 0 0 1 5 5v3h-70v-3a5 5 0 0 1 5-5z" fill="#ecece7"/><text x="193" y="46" font-size="9" fill="#1a1a1a" text-anchor="middle">ホーム</text>`),
    sOut: sv(`<g transform="translate(14,10)"><circle cx="22" cy="10" r="9" fill="#f1f1ee" stroke="#7b7b74" stroke-width="1.4"/><path d="M0 62V40a16 16 0 0 1 16-16h12a16 16 0 0 1 16 16v22z" fill="#f1f1ee" stroke="#7b7b74" stroke-width="1.4"/><text x="22" y="52" font-size="8" fill="#3b3b37" text-anchor="middle">利用者</text></g>
      <path d="M86 70c-10 0-14-8-11-14-4-8 2-16 11-15 1-11 13-18 22-12 8-7 20-2 20 10 6 4 6 15 1 19 2 8-5 13-11 12z" fill="#e3f6f6" stroke="#1f9a9c" stroke-width="1.4"/><text x="104" y="58" font-size="8" fill="#0e5b5c" text-anchor="middle">外部サービス</text>
      <rect x="146" y="24" width="84" height="44" rx="5" fill="#ffeedf" stroke="#e2762a" stroke-width="1.4"/><path d="M147.5 25L188 44L228.5 25" fill="none" stroke="#e2762a" stroke-width="1.2"/><text x="188" y="60" font-size="8" fill="#8a3e07" text-anchor="middle">メール・通知</text>`),
    sLink: sv(`<rect x="30" y="14" width="110" height="60" rx="5" fill="#fff" stroke="#3c3c38" stroke-width="1.3"/><path d="M35 14h100a5 5 0 0 1 5 5v4H30v-4a5 5 0 0 1 5-5z" fill="#ecece7"/><circle cx="140" cy="14" r="9" fill="#fff" stroke="#2563eb" stroke-width="1.4"/><path d="M137 16a2.5 2.5 0 0 0 3.5 0l2-2a2.5 2.5 0 0 0-3.5-3.5l-.6.6M141 12a2.5 2.5 0 0 0-3.5 0l-2 2a2.5 2.5 0 0 0 3.5 3.5l.6-.6" fill="none" stroke="#2563eb" stroke-width="1.3"/>
      <path d="M150 20c18 0 28 6 34 16" fill="none" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3"/><rect x="172" y="38" width="56" height="36" rx="6" fill="#fff" stroke="#d9dbe1"/><circle cx="186" cy="50" r="5" fill="#f24e1e"/><circle cx="196" cy="50" r="5" fill="#a259ff"/><circle cx="186" cy="61" r="5" fill="#0acf83"/><circle cx="196" cy="61" r="5" fill="#1abcfe"/><text x="214" y="58" font-size="8" fill="#5c6270" text-anchor="middle">Figma</text>`),
    kCols: sv(`${[["#6b7080", "やること"], ["#1f4fd1", "進行中"], ["#d09a12", "確認待ち"], ["#16794a", "完了"]].map(([c, t], i) => `<rect x="${8 + i * 57}" y="8" width="52" height="70" rx="6" fill="#f4f5f7"/><circle cx="${16 + i * 57}" cy="17" r="3" fill="${c}"/><text x="${22 + i * 57}" y="20" font-size="8" font-weight="700" fill="#33373d">${t}</text>${i < 3 ? `<rect x="${12 + i * 57}" y="27" width="44" height="16" rx="4" fill="#fff" stroke="#e1e4ea"/>` : ""}${i < 2 ? `<rect x="${12 + i * 57}" y="47" width="44" height="16" rx="4" fill="#fff" stroke="#e1e4ea"/>` : ""}`).join("")}`),
    kMove: sv(`<rect x="14" y="8" width="90" height="70" rx="6" fill="#f4f5f7"/><rect x="136" y="8" width="90" height="70" rx="6" fill="#f4f5f7"/><rect x="20" y="20" width="78" height="18" rx="4" fill="#fff" stroke="#e1e4ea"/><rect x="20" y="44" width="78" height="18" rx="4" fill="#fff" stroke="#9db5ef" stroke-dasharray="3 2"/>
      <rect x="128" y="34" width="78" height="18" rx="4" fill="#fff" stroke="#2563eb" stroke-width="1.6" transform="rotate(-4 167 43)"/><rect x="136" y="40" width="40" height="4" rx="2" fill="#5d6470" transform="rotate(-4 167 43)"/><path d="M100 52c12 0 18-4 24-8" fill="none" stroke="#2563eb" stroke-width="1.5" stroke-dasharray="4 3"/>`),
    kCard: sv(`<rect x="12" y="10" width="90" height="26" rx="5" fill="#fff" stroke="#2563eb" stroke-width="1.6"/><rect x="20" y="17" width="54" height="5" rx="2" fill="#5d6470"/><rect x="20" y="26" width="20" height="5" rx="2.5" fill="#ffd6de"/><circle cx="92" cy="23" r="5" fill="#e2762a"/>
      <rect x="118" y="6" width="112" height="74" rx="8" fill="#fff" stroke="#d9dbe1"/><text x="126" y="20" font-size="8" fill="#7a7f8a">担当</text><circle cx="156" cy="17" r="5" fill="#e2762a"/><text x="126" y="36" font-size="8" fill="#7a7f8a">期限</text><rect x="148" y="28" width="44" height="11" rx="3" fill="#fde9ec"/><text x="170" y="36.5" font-size="7.5" fill="#c8102e" text-anchor="middle">11/30</text><text x="126" y="52" font-size="8" fill="#7a7f8a">ラベル</text><rect x="152" y="44" width="28" height="11" rx="5.5" fill="#ffd6de"/><rect x="184" y="44" width="28" height="11" rx="5.5" fill="#d6e8ff"/><path d="M126 64h80a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4h-72l-5 4v-4h-3a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z" fill="#f4f5f7"/>`),
    kFind: sv(`<rect x="12" y="14" width="110" height="22" rx="8" fill="#fff" stroke="#c9ccd3"/><circle cx="26" cy="25" r="4.5" fill="none" stroke="#5c6270" stroke-width="1.6"/><path d="M29.5 28.5l3 3" stroke="#5c6270" stroke-width="1.6" stroke-linecap="round"/><text x="38" y="28.5" font-size="9" fill="#8a8f99">カードを探す</text><rect x="106" y="18" width="12" height="14" rx="3" fill="#fafaf8" stroke="#cfcfca"/><text x="112" y="28.5" font-size="8" fill="#3b3f48" text-anchor="middle">/</text>
      <rect x="130" y="14" width="46" height="22" rx="8" fill="#e3edff"/><text x="153" y="28.5" font-size="9" font-weight="700" fill="#1c3f8c" text-anchor="middle">担当 ▾</text><rect x="182" y="14" width="48" height="22" rx="8" fill="#fff" stroke="#c9ccd3"/><text x="206" y="28.5" font-size="9" fill="#3b3f48" text-anchor="middle">ラベル ▾</text>
      <rect x="12" y="46" width="100" height="28" rx="5" fill="#fff" stroke="#e1e4ea"/><rect x="20" y="53" width="60" height="4" rx="2" fill="#5d6470"/><rect x="20" y="62" width="30" height="8" rx="3" fill="#fde9ec"/><text x="35" y="68.5" font-size="6.5" fill="#c8102e" text-anchor="middle">期限切れ</text><rect x="122" y="46" width="100" height="28" rx="5" fill="#fff" stroke="#e1e4ea"/><rect x="130" y="53" width="56" height="4" rx="2" fill="#5d6470"/><rect x="130" y="62" width="30" height="8" rx="3" fill="#fff5d6"/><text x="145" y="68.5" font-size="6.5" fill="#7a5600" text-anchor="middle">もうすぐ</text>`),
  };

  /* ---------- カード ---------- */
  const ICON_CARD = () => card("アイコン", P.icons, [
    ["探す", `パレットの ${ui("アイコンを探す")} を押すと、探す窓が開きます。日本語はよく使う言葉だけ英語に直して探します（見つからないときは英語で。例：home・user・mail）`],
    ["種類", `${ui("線・面のアイコン")}・${ui("カラー・絵文字")}・${ui("サービスのロゴ")} から選べます。押すと図のまん中に置きます。最近使ったアイコンは上に出ます`],
    ["置いたあと", `角をドラッグで、比率を保ったまま大きさを変える。右の欄で色（1色のアイコンだけ）と大きさ。ダブルクリックで別のアイコンに替える`],
    ["出どころ", window.IconKit && window.IconKit.local && window.IconKit.local() ? `このページに入れてある無料のアイコン集（${window.IconKit.local()}）` : `Iconify の無料のアイコン集のうち、ライセンスが MIT・Apache-2.0・ISC・CC0 のものだけを出しています`],
  ]);
  const TEXT_CARD = () => card("文字・貼り付け・重なり", P.text, [
    ["付箋の上のバー", `付箋やテキストを選ぶと出ます。色・文字の色・文字の大きさ（数字でも）・文字の位置（左・中央・右／上・中央・下）`],
    ["文字を貼る", `ほかのアプリでコピーした文字は ${k(M + "V")} で、背景のないテキストになります。背景の色・文字の色・大きさはバーから`],
    ["画像を貼る", `${k(M + "V")} か、画像のファイルを図の上にドラッグ（マウスの位置に置きます。ER図・カンバンをのぞく）`],
    ["重なり", `${k(M + "]")} 前へ・${k(M + "[")} 後ろへ・${k(OPT + M + "]")} 最前面・${k(OPT + M + "[")} 最背面。右の欄の「重なり」でも（ER図・カンバンをのぞく）`],
  ]);
  const COMMON = (art) => art ? COMMON_ART() : [
    card("一覧と図の作り方", P.list, [
      ["新しい図", `一覧の ${ui("新しい図を作る")} か、上の帯のいちばん右の ${ui("＋ 新しい図")}。種類に迷ったら自由ボード（あとから種類を決められます）`],
      ["探す", `一覧の「図の名前で探す」に入れる。種類のボタンでしぼれます`],
      ["図を切りかえる", `上の帯に図のタブが並びます。左はしの ${ui("一覧")} でいつでも一覧に戻れます`],
      ["お気に入り・固定", `一覧のカードの右上の ${ui("☆")} でお気に入りに。お気に入りの図は、外すまで消せません。一覧の「お気に入り」でしぼれます。カードの ${ui("⋯")} の「一覧の先頭に固定する」で、一覧とタブの先頭に。どちらも自分だけの設定です`],
      ["図のメニュー", `開いている図のタブの ${ui("⋯")} から、お気に入り・先頭に固定・名前を変える・複製する・公開範囲を変える・バックアップを保存・この図を消す`],
      ["新しい機能", `一覧の ${ui("NEW! … アップデート")} から、増えた機能の一覧が見られます`],
    ]),
    card("公開範囲（だれが見られるか）", P.scope, [
      ["3つから選ぶ", `みんな／選んだ人だけ／自分だけ`],
      ["目印", `図の名前の前のアイコンで、今の公開範囲がわかります（一覧・上のタブ・図の題名の前）`],
      ["変える", `図の題名の前のアイコンか、タブの ${ui("⋯")} →「公開範囲を変える」。変えられるのは図を作った人だけです`],
      ["選んだ人だけ", `一度ログインした人の名前から選ぶか、メールアドレスで足します。見られなくなった人の画面は、一覧に戻ります`],
    ]),
    card("みんなで同時に使う", P.collab, [
      ["同時に直す", `同じ図を開いている人の直したところは、すぐみんなの画面に出ます。図の上には、ほかの人のマウスの位置と名前も出ます（カンバンをのぞく）`],
      ["保存", `自動です。右上に少しの間「保存しました」と出ます。保存できなかったときは赤い文字で出ます`],
      ["コメント", `上の ${ui("コメント")}（${k("C")}）→ 付けたい所をクリック。吹き出しを押すと返信と絵文字。やりとりの上の ● で吹き出しに色（目印）。外を押すと閉じる。右の欄の「コメント」タブに一覧（色で絞れる。カンバンはカードの中）`],
      ["名前とアイコン", `一覧の右上の、自分のアイコンから変えられます`],
    ]),
    card("元に戻す・履歴", P.history, [
      ["元に戻す", `${k(M + "Z")} で戻す、${k("⇧" + M + "Z")} でやり直す`],
      ["履歴", `上の ${ui("履歴")} で、残した版の一覧。違いを見る・その版に戻す・書き出す`],
      ["自動で残る版", `図を開いたとき、前の版から3時間たっていて中身が変わっていれば、自動で版を残します`],
      ["バックアップ", `タブの ${ui("⋯")} →「バックアップを保存」で、今の中身を JSON ファイルに`],
    ]),
    card("画面を動かす・見やすくする", P.view, [
      ["動かす", `何もない所をドラッグ、またはスクロール（カンバンは横にスクロール）`],
      ["拡大・縮小", `${k(MK)}＋スクロール、左下の ${ui("−")} ${ui("＋")}`],
      ["全体を見る", `ER図は左下の ${ui("全体を表示")}。フローチャートなどは左下の ${ui("−")} ${ui("＋")} の右の四角か ${k("⇧1")}`],
      ["図の中を探す", `上の「図の中を探す」（${k(M + "F")}・${k("/")}）に言葉を入れる。ER図は表・列・付箋・枠・線の文言、フローチャートなどは図形・付箋・文字・レーン・矢印の文言から探し、当たった物は黄色に。${k("Enter")} で次へ、${k("⇧Enter")} で前へ、${k("Esc")} で消す（カンバンは ${k("/")} でカードを探す）`],
      ["右の欄", `上のボタンで開け閉めできます（ER図・フローチャートなど。自分の画面だけ・覚えておきます）`],
    ]),
    TEXT_CARD(),
  ];
  // アーティファクト版（このページの中の図）。公開範囲は「みんな／自分だけ」、名前とアイコンは claude.ai のアカウント
  const COMMON_ART = () => [
    card("一覧と図の作り方", P.list, [
      ["新しい図", `上の帯のいちばん右の ${ui("＋ 新しい図")}、または一覧の ${ui("新しい図を作る")}。種類に迷ったら自由ボード（あとから種類を決められます）`],
      ["探す", `一覧の「図の名前で探す」に入れる。種類のボタンでしぼれます`],
      ["図を切りかえる", `上の帯に図のタブが並びます。左はしの ${ui("一覧")} でいつでも一覧に戻れます`],
      ["お気に入り・固定", `一覧のカードの右上の ${ui("☆")} でお気に入りに。お気に入りの図は、外すまで消せません。一覧の「お気に入り」でしぼれます。カードの ${ui("⋯")} の「一覧の先頭に固定する」で、一覧とタブの先頭に。どちらも自分だけの設定です`],
      ["図のメニュー", `開いている図のタブの ${ui("⋯")} から、お気に入り・先頭に固定・名前を変える・複製する・公開範囲を変える・バックアップを保存・この図を消す。タブのダブルクリックでも名前を変えられます`],
      ["新しい機能", `一覧の右上の ${ui("NEW! … アップデート")} から、増えた機能の一覧が見られます`],
    ]),
    card("公開範囲（だれが見られるか）", P.scope.replace(/<g><rect x="86"[\s\S]*?<\/g>/, ""), [
      ["2つから選ぶ", `みんな（このページを開ける人全員）／自分だけ（ほかの人の一覧にも出ません）`],
      ["目印", `図の名前の前のアイコンで、今の公開範囲がわかります（一覧・上のタブ・図の題名の前）`],
      ["変える", `図の題名の前のアイコンか、タブの ${ui("⋯")} →「公開範囲を変える」。変えられるのは図を作った人だけです`],
    ]),
    card("みんなで同時に使う", P.collab, [
      ["同時に直す", `同じ図を開いている人の直したところは、すぐみんなの画面に出ます。図の上には、ほかの人のマウスの位置と名前も出ます（カンバンをのぞく）`],
      ["保存", `自動です。右上に少しの間「保存しました」と出ます。保存できなかったときは赤い文字で出ます`],
      ["コメント", `上の ${ui("コメント")}（${k("C")}）→ 付けたい所をクリック。吹き出しを押すと返信と絵文字。やりとりの上の ● で吹き出しに色（目印）。外を押すと閉じる。右の欄の「コメント」タブに一覧（色で絞れる。カンバンはカードの中）`],
      ["名前とアイコン", `claude.ai のアカウントの名前とアイコンが出ます`],
    ]),
    card("元に戻す・履歴", P.history, [
      ["元に戻す", `${k(M + "Z")} で戻す、${k("⇧" + M + "Z")} でやり直す`],
      ["履歴", `上の ${ui("履歴")} で、残した版の一覧。違いを見る・その版に戻す・書き出す`],
      ["自動で残る版", `図を開いたとき、前の版から3時間たっていて中身が変わっていれば、自動で版を残します`],
      ["バックアップ", `タブの ${ui("⋯")} →「バックアップを保存」で、今の中身を JSON ファイルに`],
    ]),
    card("画面を動かす・見やすくする", P.view, [
      ["動かす", `何もない所をドラッグ、またはスクロール（カンバンは横にスクロール）`],
      ["拡大・縮小", `${k(MK)}＋スクロール、左下の ${ui("−")} ${ui("＋")}`],
      ["全体を見る", `ER図は左下の ${ui("全体を表示")}。フローチャートなどは左下の ${ui("−")} ${ui("＋")} の右の四角か ${k("⇧1")}`],
      ["図の中を探す", `上の「図の中を探す」（${k(M + "F")}・${k("/")}）に言葉を入れる。ER図は表・列・付箋・枠・線の文言、フローチャートなどは図形・付箋・文字・レーン・矢印の文言から探し、当たった物は黄色に。${k("Enter")} で次へ、${k("⇧Enter")} で前へ、${k("Esc")} で消す（カンバンは ${k("/")} でカードを探す）`],
      ["右の欄", `上のボタンで開け閉めできます（自分の画面だけ・覚えておきます）`],
    ]),
    TEXT_CARD(),
  ];
  const KIND = {
    free: () => [
      card("置く", P.fPlace, [
        ["パレット", `左のパレットから、付箋・図形・画面・枠をなんでも置けます（クリックかドラッグ）`],
        ["すぐ付箋", `何もない所をダブルクリックで付箋`],
        ["書く", `ダブルクリックか ${k("Enter")}。${k("Esc")} か外をクリックで決定。書いている途中の ${k("Tab")} で次の図形`],
      ]),
      card("つなぐ", P.connect, [
        ["矢印", `図形にマウスを乗せると出る青い丸から、相手へドラッグ`],
        ["新しい図形とつなぐ", `何もない所で離すと、つながった新しい図形ができます`],
        ["次の図形", `図形を選ぶと出る ＋（${k("Tab")} で下、${k("⇧Tab")} で右）`],
        ["矢印の形を変える", `矢印を選ぶと線の上に小さな四角が出ます。ドラッグで線を動かせます（重なっている線をずらすときに）。文言はドラッグで線にそって動きます。右の欄の「自動に戻す」で元の形に`],
      ]),
      card("種類を決める", P.fKind, [
        ["変える", `左上の ${ui("自由ボード ▾")} から、フローチャート・付箋ボード・画面遷移図に変えられます`],
        ["中身", `置いた物はそのままです。パレットと右の欄が、その種類に合わせて変わります`],
      ]),
      ICON_CARD(),
    ],
    flow: () => [
      card("図形を置く", P.flowPlace, [
        ["パレット", `左のパレットからクリックかドラッグ。何もない所をダブルクリックでも置けます`],
        ["形を変える", `図形をクリック → 右の欄の「形」`],
        ["書く", `ダブルクリックか ${k("Enter")}。${k("Esc")} か外をクリックで決定`],
      ]),
      card("つなぐ・次の図形", P.connect, [
        ["矢印", `図形にマウスを乗せると出る青い丸から、相手の図形へドラッグ。何もない所で離すと、つながった新しい図形`],
        ["次の図形", `図形を選ぶと出る ＋（${k("Tab")} で下、${k("⇧Tab")} で右）。分岐からは「はい」「いいえ」が付きます`],
        ["矢印の文言", `矢印をダブルクリックで書けます`],
        ["矢印の形を変える", `矢印を選ぶと線の上に小さな四角が出ます。ドラッグで線を動かせます（重なっている線をずらすときに）。文言はドラッグで線にそって動きます。右の欄の「自動に戻す」で元の形に`],
      ]),
      card("選ぶ・動かす", P.flowText, [
        ["選ぶ", `クリック。${k("⇧")} を押しながらで足す・何もない所を ${k("⇧")}＋ドラッグで囲む。${k(M + "A")} で全部`],
        ["動かす", `ドラッグ（ほかの図形のまん中にそろうとピンクの線）。矢印キーで少しずつ。${k(OPT)} を押すとマス目に合わせない`],
        ["複製", `${k(M + "D")}、または ${k(M + "C")}・${k(M + "V")}`],
      ]),
      card("レーン・整える・Mermaid", P.lanes, [
        ["レーン", `パレットの「区切り」から。名前の帯をドラッグすると中の図形ごと動きます`],
        ["整える", `上の ${ui("整える")} で、矢印のつながりから自動で並べます（レーンがあればレーンに沿って）`],
        ["Mermaid", `右の欄の「Mermaid」タブに貼ると、図形と矢印を自動で並べて作ります。今の図を Mermaid にもできます`],
      ]),
      ICON_CARD(),
    ],
    board: () => [
      card("付箋を置く・書く", P.bPlace, [
        ["置く", `左の色を押すかドラッグ。何もない所をダブルクリックでも置けます`],
        ["続けて書く", `書いている途中に ${k("Tab")} で右、${k("⇧Tab")} で下に同じ色の付箋。付箋を選ぶと出る ＋ でも`],
        ["色・大きさ", `付箋を選ぶと上にバーが出ます（色・文字・大きさ・消す）`],
      ]),
      card("投票", P.vote, [
        ["投票する", `付箋の下の ● を押す（${k("V")} でも）。もう一度押すと取り消し`],
        ["結果", `右の欄の「投票」タブで、票の多い順と、ひとりの持ち票`],
      ]),
      card("テンプレ・整える", P.tpl, [
        ["テンプレ", `KPT・ふりかえりなどのレーンを、右の欄の「テンプレ」タブから`],
        ["レーン", `名前の帯をドラッグすると、中の付箋ごと動きます`],
        ["整える", `上の ${ui("整える")} で、レーン・箱の中の付箋をすき間なく並べます（票の多い順にも）`],
      ]),
      card("書いた人", P.face, [
        ["顔", `付箋の左下に書いた人の顔。マウスを乗せると名前が出ます`],
      ]),
      ICON_CARD(),
    ],
    screen: () => [
      card("画面を置く", P.sDev, [
        ["4つの画面", `パレットの「画面」から、パソコン・スマホ・タブレット・モーダル（ダイアログ）。何もない所をダブルクリックでも画面`],
        ["端末を変える", `画面をクリック → 右の欄の「端末」（パソコン・スマホ・タブレット）`],
        ["書く", `ダブルクリックか ${k("Enter")} で画面の名前`],
      ]),
      card("画面ID・画面一覧", P.sCode, [
        ["画面ID", `置くと S-01 から順に付きます（モーダルにも）。右の欄で直せます`],
        ["画面一覧", `右の欄の「画面一覧」タブ。押すとその画面へ移ります。上から・左からの順に振り直すこともできます`],
      ]),
      card("遷移（画面のつながり）", P.sFlow, [
        ["つなぐ", `画面にマウスを乗せると出る青い丸から、次の画面へドラッグ。何もない所で離すと新しい画面`],
        ["文言", `矢印をダブルクリックで「ログインを押す」のような文言を`],
        ["次の画面", `画面を選ぶと出る ＋（${k("Tab")} で下、${k("⇧Tab")} で右）`],
        ["矢印の形を変える", `矢印を選ぶと線の上に小さな四角が出ます。ドラッグで線を動かせます（重なっている線をずらすときに）。文言はドラッグで線にそって動きます。右の欄の「自動に戻す」で元の形に`],
      ]),
      card("外とのやりとり", P.sOut, [
        ["人・利用者", `だれが使うか（会員・管理者など）`],
        ["外部サービス", `決済・SNS ログイン・ほかのシステムなど、アプリの外`],
        ["メール・通知", `送るメールやプッシュ通知`],
        ["書類・帳票／データベース", `出力する PDF・CSV、保存する所`],
      ]),
      card("Figma・リンク", P.sLink, [
        ["Figma", `画面をクリック → 右の欄の「リンク」に Figma の URL。画面の角に印が出て、押すと開きます`],
        ["ほかの図へ", `右の欄の「ほかの図へ」で、ER図などほかの図とつなげます`],
      ]),
      ICON_CARD(),
    ],
    kanban: () => [
      card("列", P.kCols, [
        ["足す", `右はしの ${ui("＋ 列を足す")}。まだ列がなければ、ふつうの4列（やること・進行中・確認待ち・完了）も作れます`],
        ["動かす・名前", `列の頭をドラッグで動かす。ダブルクリックで名前を変える`],
        ["列のメニュー", `名前・色・カードの上限（WIP）・完了の列（期限を過ぎても赤くしない）・消す`],
      ]),
      card("カードを足す・動かす", P.kMove, [
        ["足す", `列の下の ${ui("＋ カードを足す")} → 題名を書いて ${k("Enter")}（${k("Esc")} でやめる）`],
        ["動かす", `ドラッグで、列の中で並べかえる・ほかの列へ移す`],
      ]),
      card("カードの中身", P.kCard, [
        ["開く", `カードを押すと、右に詳しく出ます`],
        ["担当・期限・ラベル", `担当の候補は、このカンバンを開いたことのある人。ラベルは「ラベルを編集」で増やせます`],
        ["コメント・複製・消す", `カードの中でコメント。下のボタンで複製・消す`],
      ]),
      card("探す・しぼる", P.kFind, [
        ["探す", `上の「カードを探す」（${k("/")} でここへ）`],
        ["しぼる", `${ui("担当")}・${ui("ラベル")} から選ぶ（自分・担当なしも）`],
        ["期限の色", `期限が近い・過ぎたカードは、日付の色が変わります`],
      ]),
    ],
  };

  /* ---------- 窓 ---------- */
  const CSS = `
.hk-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; background: rgba(30,32,36,.38); padding: 24px; font-family: "Geist", "LINE Seed JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", system-ui, sans-serif; color: #1a1a1a; line-height: 1.5; }
.hk { background: #fff; border-radius: 14px; width: min(1080px, 100%); max-height: calc(100vh - 48px); overflow: auto; box-shadow: 0 18px 60px rgba(0,0,0,.25); padding: 20px 26px 26px; }
.hk-top { display: flex; align-items: center; gap: 14px; margin-bottom: 6px; flex-wrap: wrap; }
.hk-top h2 { margin: 0; font-size: 20px; }
.hk-tabs { display: inline-flex; gap: 4px; background: #f1f2f5; border-radius: 10px; padding: 3px; }
.hk-tabs button { font: inherit; font-size: 13px; font-weight: 600; border: 0; background: none; color: #5c6270; border-radius: 8px; padding: 6px 14px; cursor: pointer; }
.hk-tabs button[aria-selected="true"] { background: #fff; color: #15171c; box-shadow: 0 1px 2px rgba(16,18,27,.12); }
.hk-x { margin-left: auto; font: inherit; font-size: 13px; font-weight: 600; border: 1px solid #d5d8de; background: #fff; border-radius: 9px; padding: 6px 12px; cursor: pointer; }
.hk-x:hover { background: #f4f5f7; }
.hk-lead { margin: 4px 0 16px; color: #5c6270; font-size: 13px; }
.hk-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
.hk-card, .hk .card { border: 1px solid #e4e4de; border-radius: 12px; padding: 12px 14px 14px; background: #fcfcfa; }
.hk-card h3, .hk .card h3 { margin: 6px 0 8px; font-size: 15px; }
.hk-card svg, .hk .card svg { display: block; width: 100%; height: 86px; background: #f1f1ec; border-radius: 8px; }
.hk-card ol, .hk .card ol { margin: 0; padding: 0; list-style: none; font-size: 12.5px; line-height: 1.6; }
.hk-card li, .hk .card li { padding: 5px 0; border-top: 1px dashed #e4e4de; }
.hk-card li:first-child, .hk .card li:first-child { border-top: 0; }
.hk-card li b, .hk .card li b { display: block; font-size: 12px; color: #6b6b64; font-weight: 700; }
.hk kbd { display: inline-block; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 11px; line-height: 1.5; padding: 0 5px; border: 1px solid #cfcfca; border-bottom-width: 2px; border-radius: 4px; background: #fafaf8; color: #1a1a1a; }
.hk .hk-ui, .hk .ui { display: inline-block; padding: 0 6px; border: 1px solid #cfcfca; border-radius: 5px; background: #fff; font-size: 11.5px; line-height: 1.55; white-space: nowrap; color: #1a1a1a; }
.hk .hk-ui.danger, .hk .ui.danger { color: #b3261e; border-color: #e6b7b2; }
.hk-btn { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 12.5px; font-weight: 600; border: 1px solid #d5d8de; background: #fff; color: #33373d; border-radius: 9px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
.hk-btn:hover { background: #f4f5f7; color: #15171c; }
.hk-btn .q { display: inline-grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; background: #33373d; color: #fff; font-size: 10.5px; font-weight: 700; }
`;
  let cfg = { kind: null, env: "" }, el: HTMLElement = null, tab = "kind", last = null;
  const EXTRA = {}; // その種類だけのカード（ER図）{ kind: { cards, lead } }
  const kindNow = () => { const v = typeof cfg.kind === "function" ? cfg.kind() : cfg.kind; return NAMES[v] ? v : null; };
  function style() { if (document.getElementById("hk-css")) return; const st = document.createElement("style"); st.id = "hk-css"; st.textContent = CSS; document.head.appendChild(st); }
  function render() {
    const kd = kindNow(), ex = (kd && EXTRA[kd]) || {}, hasKind = !!(kd && (ex.cards || KIND[kd]));
    if (!hasKind) tab = "common";
    const lead = tab === "common" ? "どの種類の図でも同じように使える操作です。"
      : ex.lead || (kd === "kanban" ? `カードを押すと、右に担当・期限・ラベルが出ます。間違えたら ${k(M + "Z")} で戻せます。` : `困ったら、まず置いた物を<b>クリック</b>してください。右の欄に、それを直す・消すためのボタンが出ます。間違えたら ${k(M + "Z")} で戻せます。`);
    const cards = tab === "common" ? COMMON(cfg.env === "artifact").join("") : ex.cards || KIND[kd]().join("");
    el.innerHTML = `<div class="hk" role="dialog" aria-modal="true" aria-labelledby="hk-h">
      <div class="hk-top"><h2 id="hk-h">使い方</h2>
        <div class="hk-tabs" role="tablist">${hasKind ? `<button type="button" role="tab" data-hk="kind" aria-selected="${tab === "kind"}">${NAMES[kd]}</button>` : ""}<button type="button" role="tab" data-hk="common" aria-selected="${tab === "common"}">どの図でも共通</button></div>
        <button type="button" class="hk-x">閉じる（Esc）</button></div>
      <p class="hk-lead">${lead}</p>
      <div class="hk-cards">${cards}</div></div>`;
  }
  function onKey(ev) { if (ev.key === "Escape" && el) { ev.preventDefault(); ev.stopImmediatePropagation(); close(); } }
  function open(which?) {
    style();
    if (which) tab = which; else tab = kindNow() ? "kind" : "common";
    if (!el) {
      last = document.activeElement;
      el = document.createElement("div"); el.className = "hk-back";
      el.addEventListener("click", (ev) => {
        if (ev.target === el || ((ev.target as Element).closest && (ev.target as Element).closest<HTMLElement>(".hk-x"))) return close();
        const t = (ev.target as Element).closest && (ev.target as Element).closest<HTMLElement>("[data-hk]"); if (t) { tab = t.dataset.hk; render(); }
      });
      document.body.appendChild(el);
      document.addEventListener("keydown", onKey, true);
    }
    render();
    const x = el.querySelector<HTMLElement>(".hk-x"); if (x) x.focus();
    seen();
  }
  function close() {
    if (!el) return; el.remove(); el = null; document.removeEventListener("keydown", onKey, true);
    if (last && last.isConnected && last.focus) try { last.focus(); } catch (_) {}
  }
  const seenKey = () => "tg-help-seen:" + (kindNow() || "list");
  function seen() { try { localStorage.setItem(seenKey(), "1"); } catch (_) {} }
  function setup(o: Dict = {}) {
    cfg = { kind: o.kind === undefined ? null : o.kind, env: o.env || "" };
    if (o.cards && typeof o.kind === "string") addCards(o.kind, o.cards, o.lead);
    if (o.auto) { let was = true; try { was = !!localStorage.getItem(seenKey()) || (o.seenKeys || []).some((s) => localStorage.getItem(s)); } catch (_) {} if (!was) { let n = 0; const go = () => { if (el) return; if (document.querySelector<HTMLElement>("#erp.open") && n++ < 120) return setTimeout(go, 800); open(); }; setTimeout(go, 700); } } // 名前とアイコンの登録が出ている間は待つ
  }
  function addCards(kind, cards, lead) { if (kind) EXTRA[kind] = { cards: cards || null, lead: lead || null }; }
  // 上の帯などに置くボタン
  function button(label = "使い方") { style(); const b = document.createElement("button"); b.type = "button"; b.className = "hk-btn"; b.title = "使い方（絵つき）"; b.innerHTML = `<span class="q">?</span>${label}`; b.onclick = () => open(); return b; }
  window.HelpKit = { setup, addCards, open, close, button, NAMES, isOpen: () => !!el };
})();
