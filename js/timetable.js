/**
 * timetable.js — 時間割（週グリッド）
 * 駒の見た目は出欠で変えない。詳細と記録は sheet.js のシートで扱う。
 */

const TT_JPDOW  = ['日', '月', '火', '水', '木', '金', '土'];
const TT_ENDOW  = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

let SETTINGS   = null;
let DAY_KEYS   = [];
let MAX_PERIOD = 6;
const expandedDays = new Set();

function initTimetable() {
  SETTINGS = getSettings();

  DAY_KEYS = [1, 2, 3, 4, 5];
  if (SETTINGS.displayDays === 'sat') DAY_KEYS = [1, 2, 3, 4, 5, 6];
  if (SETTINGS.displayDays === 'sun') DAY_KEYS = [1, 2, 3, 4, 5, 6, 0];

  const lectures = getLectures();
  MAX_PERIOD = Math.max(SETTINGS.periodsCount || 6, ...lectures.map(l => l.period || 0), 1);

  renderTopbar();
  renderGrid();
  initSheet(renderGrid);
}

function renderTopbar() {
  const dow = TODAY.getDay();
  document.getElementById('tb-en').textContent   = TT_ENDOW[dow];
  document.getElementById('tb-jp').textContent   = TT_JPDOW[dow];
  document.getElementById('tb-date').textContent = `${TODAY.getMonth() + 1}月${TODAY.getDate()}日`;
  document.getElementById('tb-sub').textContent  = `${SETTINGS.grade}年 ・ ${SETTINGS.semester}`;
}

/* ---- 授業のない曜日を畳む ----
   畳むのは「列幅が足りないとき」の工夫なので、授業のある曜日が3日未満のときは畳まない。
   1日だけ開くと、その列が画面幅いっぱいまで広がって不格好になるため。 */
function foldingActive() {
  const lectures = getLectures();
  return DAY_KEYS.filter(k => lectures.some(l => l.dayOfWeek === k)).length >= 3;
}
const dayOpen = k =>
  !foldingActive() || getLectures().some(l => l.dayOfWeek === k) || expandedDays.has(k);

function periodTime(p, which) {
  const t = (SETTINGS.periodTimes || [])[p - 1];
  return (t && t[which]) || '—';
}

function renderGrid() {
  const grid = document.getElementById('week-grid');
  if (!grid) return;

  const lectures = getLectures();
  const todayDow = TODAY.getDay();

  const cols = ['var(--rail-w)'];
  DAY_KEYS.forEach(k => cols.push(dayOpen(k) ? 'minmax(0,1fr)' : 'var(--fold)'));
  grid.style.gridTemplateColumns = cols.join(' ');
  grid.style.gridTemplateRows    = `20px repeat(${MAX_PERIOD}, minmax(0,1fr))`;

  let h = '<div class="g-corner"></div><div class="g-rail"></div>';
  let n = 0;

  const folding = foldingActive();
  DAY_KEYS.forEach((k, i) => {
    const open    = dayOpen(k);
    const canFold = folding && !lectures.some(l => l.dayOfWeek === k);
    h += `<div class="g-day ${open ? '' : 'folded'} ${k === todayDow ? 'today' : ''} ${canFold ? 'tog' : ''}"
            data-day="${k}" style="grid-column:${i + 2};animation-delay:${n++ * 14}ms">${TT_JPDOW[k]}</div>`;
  });

  for (let p = 1; p <= MAX_PERIOD; p++) {
    h += `<div class="g-per" style="grid-row:${p + 1};animation-delay:${n++ * 14}ms">
            <span class="n">${p}</span>
            <span class="t">${periodTime(p, 'start')}<br>${periodTime(p, 'end')}</span>
          </div>`;

    DAY_KEYS.forEach((k, di) => {
      // 同じコマに複数あるときは、後から入れた講義を出す（4月の版と同じ。2026-12-18）
      const L     = lectures.filter(l => l.dayOfWeek === k && l.period === p).pop();
      const open  = dayOpen(k);
      const style = `grid-column:${di + 2};grid-row:${p + 1};animation-delay:${n++ * 14}ms`;

      if (!L) {
        h += `<div class="cell empty ${open ? '' : 'fold-tap'}" ${open ? '' : `data-openday="${k}"`} style="${style}"></div>`;
        return;
      }
      const hasMemo = (L.memo || '').trim() ? '1' : '0';
      h += `<div class="cell ${open ? '' : 'folded'}" role="button" tabindex="0"
              data-id="${L.id}" data-memo="${hasMemo}" style="${style};--h:${hueOf(L.id)}">
              <span class="memo-dot"></span>
              <span class="nm">${escHtml(L.name)}</span>
              ${L.room    ? `<span class="rm">${escHtml(L.room)}</span>`    : ''}
              ${L.teacher ? `<span class="tc">${escHtml(L.teacher)}</span>` : ''}
            </div>`;
    });
  }

  grid.innerHTML = h;

  // 講義が1件もないときの案内
  const tray = grid.closest('.tray');
  const old  = tray && tray.querySelector('.tray-empty');
  if (old) old.remove();
  if (tray && !lectures.length) {
    const box = document.createElement('div');
    box.className = 'tray-empty';
    box.innerHTML = `<div class="tray-empty-title">時間割がまだ空です</div>
      <div class="tray-empty-desc">右上の「＋」から講義を追加するか、<br>設定からJSONを読み込めます。</div>
      <a class="btn btn-primary" href="lecture.html?mode=new">
        <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>講義を追加
      </a>`;
    tray.appendChild(box);
  }

  grid.querySelectorAll('.cell[data-id]').forEach(c => {
    c.addEventListener('click', () => openSheet(c.dataset.id));
    c.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(c.dataset.id); }
    });
  });
  grid.querySelectorAll('[data-openday]').forEach(c =>
    c.addEventListener('click', () => { expandedDays.add(+c.dataset.openday); renderGrid(); }));
  grid.querySelectorAll('.g-day.folded, .g-day.tog').forEach(d =>
    d.addEventListener('click', () => {
      const k = +d.dataset.day;
      expandedDays.has(k) ? expandedDays.delete(k) : expandedDays.add(k);
      renderGrid();
    }));
}
