// ER図の画面の見た目（er.css）を document の head に入れる（アプリ。設計ボードツールでは vite/artifact.ts がページの head に入れる）
import css from "./er.css?inline";
import { injectCss } from "../style";

injectCss(document, css, "er.css");
