// vite/plugin.ts の flowModules が作るもの
declare module "virtual:flow-css" { const css: string; export default css; } // flow.css に、コメントの見た目（ER図の画面から）を入れたもの
declare module "virtual:flow-legacy" {} // 前の作り（flow.main.js・flow.part2.js・flow.part3.js・collab_block.js）をつないだもの
