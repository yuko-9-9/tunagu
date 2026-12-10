<!-- ER図の画面の枠（前は public/editor.html の body）。中身（表・線・右の欄など）は動き（engine。TypeScript）が id で探して入れる。
     mount.ts が出し、そのあとに engine を読み込む（id は前と同じ） -->
<svelte:options runes />
<script lang="ts">
  const PG = window.__erPage || {}; // 設計ボードツールのページごとの題名・説明（vite/artifact.ts が入れる。アプリにはない）
</script>
<header>
  <div>
    <a class="back" href="/" hidden>← 図の一覧</a>
    <input id="h-title" class="t-in" aria-label="ページの題名" value={PG.title ?? "ER図"} autocomplete="off">
    <input id="h-sub" class="s-in" aria-label="題名の下の説明" value={PG.sub ?? ""} placeholder="説明（クリックで書けます）" autocomplete="off">
  </div>
  <div class="tools">
    <button class="btn ic icon" id="undo" type="button" title="元に戻す（⌘Z）" aria-label="元に戻す" data-ic="undo"></button>
    <button class="btn ic" id="tidy" type="button" title="手で曲げた線を、表をよける自動の線に戻します" data-ic="wand">線を整える</button>
    <button class="btn ic" id="hist" type="button" title="変更の履歴（版を残す・戻す）" data-ic="history">履歴</button>
    <button class="btn ic icon" id="help-btn" type="button" title="使い方" aria-label="使い方" data-ic="help"></button>
    <label class="btn tog" title="表の列名の横に、日本語の論理名を出します（表の幅は論理名の分をいつも空けてあるので、切り替えても表は動きません）。この切り替えは自分の画面だけで、ほかの人の表示は変わりません"><input type="checkbox" id="tog-logical">列の論理名</label>
    <select class="btn" id="focus-sel" aria-label="大枠・グループで絞る" title="選んだ大枠（またはグループ）と、そこにつながる表だけを目立たせます"><option value="">絞り込み：なし</option></select>
    <div class="search">
      <input id="q" type="search" placeholder="図の中を探す（⌘F）" autocomplete="off" aria-label="図の中を探す（表・列・付箋・大枠・線の文言）" title="表・列・付箋・大枠・線の文言から探します。Enter で次へ、⇧Enter で前へ、Esc で消す" role="combobox" aria-expanded="false" aria-controls="qlist">
      <ul id="qlist" role="listbox" hidden></ul>
    </div>
    <span class="status" id="status" role="status">読み込み中…</span>
    <div id="people" aria-label="今見ている人" hidden></div>
    <button class="btn icon pn-tog" id="pn-tog" type="button" data-ic="panel" aria-pressed="true" title="右の欄をしまう"></button>
  </div>
</header>
<main>
  <div id="stage">
    <svg id="svg" role="img" aria-label="ER図。表と線は編集できます">
      <defs><clipPath id="face" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>
      <g id="world"><g id="gF"></g><g id="gE"></g><g id="gT"></g><g id="gN"></g><g id="gL"></g><g id="gX"></g></g>
    </svg>
    <div id="erpal" role="toolbar" aria-label="図に足す">
      <button class="pal-b" id="add-table" type="button" data-ic="table" title="表を足す">表</button>
      <button class="pal-b" id="add-frame" type="button" data-ic="frame" title="大枠を足す（管理画面ごとのまとまりなど）">枠</button>
      <button class="pal-b" id="add-group" type="button" data-ic="group" title="グループ（点線の囲み）を足す">グループ</button>
      <button class="pal-b" id="add-note" type="button" data-ic="sticky" title="付箋（メモ）を貼る">付箋</button>
      <span class="pal-sep"></span>
      <button class="pal-b" id="cm-mode" type="button" aria-pressed="false" data-ic="chat" title="コメントを付ける（C キー）">コメント</button>
    </div>
    <textarea id="nted" hidden spellcheck="false" aria-label="付箋の文字" placeholder="ここに書く"></textarea>
    <div class="stk" id="stk" hidden></div>
    <div class="zoomer">
      <button class="btn" id="z-out" type="button" aria-label="縮小">−</button>
      <span id="zv">100%</span>
      <button class="btn" id="z-in" type="button" aria-label="拡大">＋</button>
      <button class="btn" id="z-fit" type="button">全体を表示</button>
    </div>
    <div class="hint" id="hint"></div>
    <div id="msg"><div id="msgtext"></div></div>
    <div id="tip"></div>
    <div id="pins"></div>
    <div id="cursors" aria-hidden="true"></div>
    <div id="thread" role="dialog" aria-label="コメントのやりとり" hidden></div>
    <div id="newtoast" role="status" aria-live="polite" hidden></div>
    <input type="file" id="sch-file" accept=".prisma,text/plain" hidden>
    <input type="file" id="json-file" accept=".json,application/json" hidden>
    <div id="help" role="dialog" aria-modal="true" aria-labelledby="help-title"><div class="sheet">
      <div class="top"><h2 id="help-title">使い方</h2><button class="btn" type="button" id="help-close">閉じる（Esc）</button></div>
      <p class="lead">困ったら、まず表や線を<b>クリック</b>してください。右の欄に、それを直す・消すためのボタンが出ます。間違えたら <kbd>⌘</kbd>＋<kbd>Z</kbd> で戻せます。</p>
      <div class="cards">
        <section class="card"><svg viewBox="0 0 240 86" aria-hidden="true"><rect x="70" y="14" width="100" height="60" rx="5" fill="#fff"/><rect x="70" y="14" width="100" height="60" rx="5" fill="#12cdd4" fill-opacity=".3"/><path d="M70 19a5 5 0 0 1 5-5h90a5 5 0 0 1 5 5v9H70z" fill="#42878a"/><rect x="80" y="36" width="50" height="5" rx="2" fill="#5d6b6b"/><rect x="80" y="48" width="64" height="5" rx="2" fill="#5d6b6b"/><rect x="80" y="60" width="40" height="5" rx="2" fill="#5d6b6b"/><g stroke="#2563eb" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M188 44h30M212 38l6 6-6 6"/><path d="M52 44H22M28 38l-6 6 6 6"/></g><path d="M150 52l14 6-6 2-2 6z" fill="#1a1a1a"/></svg><h3>表</h3><ol>
          <li><b>足す</b>上の <span class="ui">＋ 表</span></li>
          <li><b>動かす</b>表をつかんでドラッグ。近くの表に、上・真ん中・下や同じ間隔でそろいます（ピンクの線が目印。<kbd>⌥</kbd> を押している間はそろえません）</li>
          <li><b>名前・列を直す</b>表をクリック → 右の欄で書きかえる</li>
          <li><b>列を足す・消す</b>右の欄の <span class="ui">＋ 行を追加</span> ／ 行の <span class="ui danger">×</span></li>
          <li><b>列の並べ替え</b>右の欄の行の <span class="ui">⠿</span> をドラッグ</li>
          <li><b>消す</b>表をクリック → <kbd>Delete</kbd>（つながっている線も消えます）</li>
          <li><b>いくつも選ぶ</b><kbd>⇧</kbd> か <kbd>⌘</kbd> を押しながらクリックで足す・外す。押しながらあいている所をドラッグで囲んで選ぶ（<kbd>⌘A</kbd> で全部）。選んだどれかをドラッグすると、まとめて動きます（付箋・枠も）。<kbd>Delete</kbd> でまとめて消す</li></ol></section>
        <section class="card"><svg viewBox="0 0 240 86" aria-hidden="true"><g><rect x="16" y="16" width="78" height="54" rx="5" fill="#fff"/><rect x="16" y="16" width="78" height="54" rx="5" fill="#12cdd4" fill-opacity=".3"/><path d="M16 21a5 5 0 0 1 5-5h68a5 5 0 0 1 5 5v7H16z" fill="#42878a"/><rect x="16" y="36" width="78" height="12" fill="#2563eb" fill-opacity=".14"/></g><g><rect x="146" y="16" width="78" height="54" rx="5" fill="#fff"/><rect x="146" y="16" width="78" height="54" rx="5" fill="#12cdd4" fill-opacity=".3"/><path d="M146 21a5 5 0 0 1 5-5h68a5 5 0 0 1 5 5v7h-78z" fill="#42878a"/></g><circle cx="94" cy="42" r="6" fill="#fff" stroke="#2563eb" stroke-width="2.4"/><path d="M100 42c20 0 26 14 46 14" stroke="#2563eb" stroke-width="2.4" stroke-dasharray="5 4" fill="none"/><path d="M138 50l9 6-10 3z" fill="#2563eb"/></svg><h3>線（表どうしのつながり）</h3><ol>
          <li><b>つなぐ</b>表の行の横に出る <b style="display:inline;color:var(--focus)">○</b> を、相手の表までドラッグ</li>
          <li><b>記号・文言を変える</b>線をクリック → 右の欄</li>
          <li><b>曲げる</b>線をクリック → 出てくる ○ をドラッグ</li>
          <li><b>自動に戻す</b>上の <span class="ui">線を整える</span>（全部の線）</li>
          <li><b>消す</b>線をクリック → <kbd>Delete</kbd></li></ol></section>
        <section class="card"><svg viewBox="0 0 240 86" aria-hidden="true"><rect x="12" y="8" width="216" height="70" rx="8" fill="#c1ced8" stroke="#637e92" stroke-width="2.4"/><rect x="14" y="10" width="212" height="14" rx="6" fill="#637e92" fill-opacity=".18"/><rect x="26" y="30" width="120" height="40" rx="7" fill="#fff" fill-opacity=".85" stroke="#4f5966" stroke-width="1.8" stroke-dasharray="6 4"/><rect x="36" y="40" width="40" height="24" rx="3" fill="#42878a"/><rect x="92" y="40" width="40" height="24" rx="3" fill="#42878a"/><rect x="164" y="40" width="44" height="26" rx="3" fill="#42878a"/><rect x="222" y="72" width="10" height="10" rx="2" fill="#fff" stroke="#2563eb" stroke-width="2"/></svg><h3>枠・グループ（点線）</h3><ol>
          <li><b>足す</b>上の <span class="ui">＋ 枠</span> か <span class="ui">＋ グループ</span></li>
          <li><b>動かす</b>名前の帯か、枠の線（上下左右どこでも）をドラッグ（中の表も一緒に動きます）。ほかの枠・グループにそろいます</li>
          <li><b>大きさ</b>クリック → 角の □ をドラッグ。枠の線のあたりや中のあいている所を<b style="display:inline;color:inherit">ダブルクリック</b>すると、中身にちょうど合わせます</li>
          <li><b>名前・色</b>クリック → 右の欄</li>
          <li><b>自動で広がる</b>表が枠の線に少しでもかかると、枠が広がって包みます（完全に外へ出した表はそのまま）</li>
          <li><b>消す</b>クリック → <kbd>Delete</kbd>（中の表は残ります）。中の表や線もまとめて消すときは、右の欄の <span class="ui danger">中身ごと消す</span></li></ol></section>
        <section class="card"><svg viewBox="0 0 240 86" aria-hidden="true"><rect x="24" y="12" width="150" height="62" rx="6" fill="#fff" stroke="#c9c9c2"/><rect x="40" y="24" width="40" height="26" rx="3" fill="#42878a"/><rect x="100" y="38" width="44" height="28" rx="3" fill="#8a8142"/><circle cx="196" cy="34" r="13" fill="none" stroke="#1a1a1a" stroke-width="2.6"/><path d="M205 44l13 13" stroke="#1a1a1a" stroke-width="3" stroke-linecap="round"/><path d="M190 34h12M196 28v12" stroke="#1a1a1a" stroke-width="2.2"/></svg><h3>画面と保存</h3><ol>
          <li><b>画面を動かす</b>何もない所をドラッグ、またはスクロール</li>
          <li><b>拡大・縮小</b><kbd>⌘</kbd>＋スクロール、左下の <span class="ui">−</span> <span class="ui">＋</span></li>
          <li><b>全体を見る</b>左下の <span class="ui">全体を表示</span></li>
          <li><b>図の中を探す</b>上の「図の中を探す」（<kbd>⌘F</kbd>・<kbd>/</kbd>）に言葉を入れる。表・列（物理名・論理名・型）・付箋・大枠・グループ・線の文言から探し、当たった物は図の上で黄色に。<kbd>Enter</kbd> で次へ、<kbd>⇧Enter</kbd> で前へ、<kbd>Esc</kbd> で消す。全角・半角、カタカナ・ひらがな、大文字・小文字、_ や - のちがいは気にしなくて大丈夫。空白で区切ると、全部ふくむ物だけ</li>
          <li><b>コメント</b>上の <span class="ui">💬 コメント</span>（<kbd>C</kbd>）→ 表・線・枠や図の上をクリック。吹き出しを押すとやりとりと絵文字。やりとりの上の ● で吹き出しに色（目印）、外を押すと閉じる。吹き出しはドラッグで動かせる。右の欄の「コメント」タブに返信も含めた一覧（検索・色で絞れる）</li>
          <li><b>列の論理名</b>上の <span class="ui">列の論理名</span> で出す・出さないを切り替え（自分の画面だけ）。書きかえは表をクリック → 右の欄の各行の下</li>
          <li><b>保存</b>自動です（右上に少しの間「保存しました」）</li></ol></section>
      </div>
    </div></div>
  </div>
  <aside id="panel" aria-live="polite"></aside>
</main>
