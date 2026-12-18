/**
 * sheet.js — 講義の詳細シート（日付つき記録・メモ）
 * 時間割画面と記録画面の両方から使う。DOMは自分で挿入する。
 */

const SHEET_JPDOW = ['日', '月', '火', '水', '木', '金', '土'];

const pad2    = n => String(n).padStart(2, '0');
const isoOf   = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseISO = s => new Date(s + 'T00:00:00');

/** その曜日の、今日以前でいちばん近い日 */
function lastWeekday(dow) {
  const d = new Date(TODAY);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() - dow + 7) % 7));
  return d;
}

const SHEET_HTML = `
<div class="scrim" id="scrim"></div>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-name">
  <button class="sh-close" id="sh-close" aria-label="閉じる">
    <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>
  </button>
  <div class="sh-grip"><i></i></div>
  <div class="sh-body">
    <div class="sh-per" id="sh-per"></div>
    <div class="sh-name" id="sh-name"></div>
    <div class="sh-rows" id="sh-rows"></div>

    <div class="sh-sec">
      <div class="sh-h"><h3>記録する</h3></div>
      <div class="sh-date">
        <label for="sh-date">日付</label>
        <input type="date" id="sh-date">
        <span class="dow" id="sh-dow"></span>
      </div>
      <p class="sh-dup" id="sh-dup">この日はすでに記録があります。押すと置き換わります。</p>
      <div class="sh-act">
        <button class="pbtn ok" data-act="attend"><svg viewBox="0 0 24 24"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>出席</button>
        <button class="pbtn ng" data-act="absent"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>欠席</button>
      </div>
    </div>

    <div class="sh-sec">
      <div class="sh-h"><h3>記録した日</h3><span id="sh-tally"></span></div>
      <div class="log" id="sh-log"></div>
    </div>

    <div class="sh-sec">
      <div class="sh-h"><h3>メモ</h3><span class="saved" id="sh-saved">保存しました</span></div>
      <textarea class="memo" id="sh-memo" placeholder="持ち物・課題・先生の話など、自由に書けます"></textarea>
    </div>

    <button class="btn btn-secondary btn-full" id="sh-edit">
      <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5z"/></svg>
      この講義を編集
    </button>
  </div>
</div>`;

let sheetCurId  = null;
let sheetMemoTimer = null;
let sheetOnChange  = () => {};

/** シートを組み立てる。onChange は記録やメモが変わったときに呼ばれる */
function initSheet(onChange) {
  if (typeof onChange === 'function') sheetOnChange = onChange;
  if (document.getElementById('sheet')) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = SHEET_HTML;
  while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

  document.getElementById('scrim').addEventListener('click', closeSheet);
  document.getElementById('sh-close').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetCurId) closeSheet(); });

  const dateEl = document.getElementById('sh-date');
  dateEl.addEventListener('change', syncSheetDate);
  dateEl.addEventListener('input',  syncSheetDate);

  document.querySelectorAll('.sh-act .pbtn').forEach(b =>
    b.addEventListener('click', () => addSheetRecord(b.dataset.act)));

  document.getElementById('sh-memo').addEventListener('input', e => {
    const id = sheetCurId;
    if (!id) return;
    clearTimeout(sheetMemoTimer);
    sheetMemoTimer = setTimeout(() => {
      saveMemo(id, e.target.value);
      const s = document.getElementById('sh-saved');
      s.classList.add('on');
      setTimeout(() => s.classList.remove('on'), 1600);
      sheetOnChange();
    }, 500);
  });

  document.getElementById('sh-edit').addEventListener('click', () => {
    if (sheetCurId) navigate(`lecture.html?mode=edit&id=${sheetCurId}`);
  });
}

function openSheet(id) {
  const L = getLecture(id);
  if (!L) return;
  sheetCurId = id;

  const s  = getSettings();
  const pt = (s.periodTimes || [])[L.period - 1] || {};
  document.getElementById('sh-per').textContent =
    `${SHEET_JPDOW[L.dayOfWeek]}曜 ${L.period}限` +
    (pt.start ? ` ・ ${pt.start}–${pt.end}` : '');
  document.getElementById('sh-name').textContent = L.name;
  document.getElementById('sh-rows').innerHTML =
    (L.room ? `<div class="sh-row"><svg viewBox="0 0 24 24"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>${escHtml(L.room)}</div>` : '') +
    (L.teacher ? `<div class="sh-row"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>${escHtml(L.teacher)}</div>` : '') +
    // 講義フォームで入れた「全講義回数」「休める上限回数」
    `<div class="sh-row" id="sh-total"><svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14.5" rx="2.6"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/></svg><span>全講義回数<b>${toCount(L.totalClasses, 15, 1)}</b>回</span></div>` +
    `<div class="sh-row" id="sh-max-abs"><svg viewBox="0 0 24 24"><path d="M3.5 17a8.5 8.5 0 1 1 17 0"/><path d="M12 17l4.4-4.8"/><path d="M3.5 20h17"/></svg><span>休める上限<b>${toCount(L.maxAbsences, 5)}</b>回</span></div>`;

  document.getElementById('sh-date').value = isoOf(lastWeekday(L.dayOfWeek));
  document.getElementById('sh-memo').value = L.memo || '';
  document.getElementById('sh-saved').classList.remove('on');

  syncSheetDate();
  renderSheetLog();

  document.getElementById('scrim').classList.add('on');
  document.getElementById('sheet').classList.add('on');
  document.body.classList.add('sheet-open');
}

function closeSheet() {
  document.getElementById('scrim').classList.remove('on');
  document.getElementById('sheet').classList.remove('on');
  document.body.classList.remove('sheet-open');
  sheetCurId = null;
}

function syncSheetDate() {
  const v   = document.getElementById('sh-date').value;
  const dow = document.getElementById('sh-dow');
  const dup = document.getElementById('sh-dup');
  if (!v) { dow.textContent = ''; dup.classList.remove('on'); return; }
  dow.textContent = SHEET_JPDOW[parseISO(v).getDay()] + '曜';
  const n = getRecords().filter(r => r.lectureId === sheetCurId && r.date === v).length;
  dup.textContent = n > 1
    ? `この日は記録が${n}件あります。押すと1件に置き換わります。`
    : 'この日はすでに記録があります。押すと置き換わります。';
  dup.classList.toggle('on', n > 0);
}

function renderSheetLog() {
  const t  = getTally(sheetCurId);
  const rs = getRecordsFor(sheetCurId);
  document.getElementById('sh-tally').textContent = `出席 ${t.attend} ・ 欠席 ${t.absent}`;

  const el = document.getElementById('sh-log');
  if (!rs.length && !t.offset.attend && !t.offset.absent) {
    el.innerHTML = '<p class="log-empty">まだ記録がありません。</p>';
    return;
  }

  let html = rs.map(r => {
    const d = parseISO(r.date);
    return `<div class="log-item">
      <span class="log-d">${d.getMonth() + 1}/${d.getDate()}</span>
      <span class="log-w">${SHEET_JPDOW[d.getDay()]}</span>
      <span class="log-s ${r.status === 'attend' ? 'a' : 'b'}">${r.status === 'attend' ? '出席' : '欠席'}</span>
      <button class="log-x" data-del="${r.id}" aria-label="${d.getMonth() + 1}月${d.getDate()}日の記録を削除">
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>`;
  }).join('');

  // 講義編集画面で手動調整した分（日付を持たない）
  if (t.offset.attend || t.offset.absent) {
    const parts = [];
    if (t.offset.attend) parts.push(`出席 ${t.offset.attend > 0 ? '+' : ''}${t.offset.attend}`);
    if (t.offset.absent) parts.push(`欠席 ${t.offset.absent > 0 ? '+' : ''}${t.offset.absent}`);
    html += `<div class="log-item offset">
      <span class="log-d">日付なしの記録</span>
      <span class="log-s">${parts.join(' ・ ')}</span>
    </div>`;
  }

  el.innerHTML = html;
  el.querySelectorAll('[data-del]').forEach(b =>
    b.addEventListener('click', () => delSheetRecord(b.dataset.del)));
}

function addSheetRecord(status) {
  const date = document.getElementById('sh-date').value;
  if (!date) { showToast('日付を選んでください'); return; }

  const replaced = setRecordOn(sheetCurId, date, status);
  const d = parseISO(date);
  showToast(`${d.getMonth() + 1}月${d.getDate()}日を${status === 'attend' ? '出席' : '欠席'}で${replaced ? '書き換えました' : '記録しました'}`);
  if (navigator.vibrate) { try { navigator.vibrate(14); } catch {} }

  syncSheetDate();
  renderSheetLog();
  sheetOnChange();
}

function delSheetRecord(id) {
  const r = getRecords().find(x => x.id === id);
  if (!r) return;
  deleteRecordById(id);
  const d = parseISO(r.date);
  showToast(`${d.getMonth() + 1}月${d.getDate()}日の記録を削除しました`);
  syncSheetDate();
  renderSheetLog();
  sheetOnChange();
}
