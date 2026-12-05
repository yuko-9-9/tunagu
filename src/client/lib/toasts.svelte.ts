// 画面の下に少しの間だけ出す知らせ（3.2秒で消える）
let state = $state({ text: "", ic: "check", shown: false });
let timer: ReturnType<typeof setTimeout> | null = null;
export const toastState = state;
export function toast(text: string, ic = "check"): void {
  state.text = text; state.ic = ic; state.shown = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => (state.shown = false), 3200);
}
