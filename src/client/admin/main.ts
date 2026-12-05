// 管理画面（/admin）の入口。画面を出してから、上の帯（public/lib/nav.js。「管理者｜管理画面」と図のタブ）を読み込む
import { flushSync, mount } from "svelte";
import "./admin.css";
import App from "./App.svelte";

mount(App, { target: document.getElementById("app")! });
flushSync();
const nav = document.createElement("script");
nav.src = "/lib/nav.js";
document.head.appendChild(nav);
