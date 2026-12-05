// カンバンの共通の部品（カンバンの画面 kanban.html と、一覧の「新しい図を作る」で使う）
//   KanbanKit.COLORS        列の色
//   KanbanKit.LABEL_COLORS  ラベルの色（背景・文字）
//   KanbanKit.defaults()    最初の列（やること・進行中・確認待ち・完了）とラベル
//   KanbanKit.toCSV(...)    カードの一覧を CSV にする（表計算ソフト向け。先頭に BOM）
(function (root        ) {
  "use strict";
  const COLORS = {
    gray:   { name: "灰",   dot: "#8a8a83", bg: "#efefeb" },
    blue:   { name: "青",   dot: "#4a78e0", bg: "#eaf0fb" },
    teal:   { name: "青緑", dot: "#1f9a9c", bg: "#e6f4f4" },
    green:  { name: "緑",   dot: "#2e9a68", bg: "#e8f5ee" },
    yellow: { name: "黄",   dot: "#d09a12", bg: "#fbf3df" },
    orange: { name: "橙",   dot: "#e2762a", bg: "#fbefe4" },
    red:    { name: "赤",   dot: "#d64560", bg: "#fbebee" },
    purple: { name: "紫",   dot: "#7d58e6", bg: "#f1ecfd" },
  };
  const LABEL_COLORS = {
    red: ["#fde2e7", "#a31d3a"], orange: ["#ffe6d2", "#92400e"], yellow: ["#fff0bf", "#7a5600"], green: ["#d9f3e3", "#17603f"],
    teal: ["#d4f0f0", "#0e5b5c"], blue: ["#dde8ff", "#1c3f8c"], purple: ["#ebe2ff", "#47278f"], gray: ["#e9e9e4", "#3b3b37"],
  };
  const DEFAULT_COLS = [["やること", "gray"], ["進行中", "blue"], ["確認待ち", "yellow"], ["完了", "green", true]];
  const DEFAULT_LABELS = [["急ぎ", "red"], ["バグ", "orange"], ["確認待ち", "yellow"], ["改善", "blue"], ["調査", "purple"]];
  const rid = (p) => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  // 最初の中身：{ cols: { id: 列 }, meta: { labels: { list } } }
  function defaults(idFor = rid) {
    const cols = {};
    DEFAULT_COLS.forEach(([name, color, done], i) => { cols[idFor("c")] = { name, color, order: i + 1, ...(done ? { done: true } : {}) }; });
    return { cols, meta: { labels: { list: DEFAULT_LABELS.map(([name, color], i) => ({ k: "l" + (i + 1), name, color })) } } };
  }
  // CSV：列・題名・担当・期限・ラベル・説明・リンク・作った日
  function toCSV(cols, cards, labels, nameOf) {
    const q = (v) => { const s = String(v == null ? "" : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const colOrder = [...cols].sort((a, b) => a[1].order - b[1].order).map(([id]) => id);
    const lb = new Map(labels.map((l) => [l.k, l.name]));
    const rows = [["列", "題名", "担当", "期限", "ラベル", "説明", "リンク", "作った日"]];
    const list = [...cards].sort((a, b) => colOrder.indexOf(a[1].col) - colOrder.indexOf(b[1].col) || a[1].order - b[1].order);
    for (const [, c] of list) {
      const col = cols.get(c.col);
      rows.push([col ? col.name : "", c.title, c.assignee ? nameOf(c.assignee) : "", c.due || "", (c.labels || []).map((k) => lb.get(k)).filter(Boolean).join("・"), c.desc || "", c.url || "", c.at ? String(c.at).slice(0, 10) : ""]);
    }
    return "﻿" + rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
  }
  root.KanbanKit = { COLORS, LABEL_COLORS, defaults, toCSV };
})(typeof window !== "undefined" ? window : globalThis       );
