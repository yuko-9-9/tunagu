// 図の一覧（/）の入口。画面を出してから、上の帯の図のタブ（public/lib/nav.js。図の画面と同じもの）を読み込む
import { flushSync, mount } from "svelte";
import "./list.css";
import App from "./App.svelte";

mount(App, { target: document.getElementById("app")! });
flushSync();
const nav = document.createElement("script");
nav.src = "/lib/nav.js";
document.head.appendChild(nav);
