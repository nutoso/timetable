/**
 * records.js — 記録一覧
 * 講義ごとに出席・欠席の件数と直近の記録日、メモを表示する。
 * カードをタップすると sheet.js のシートが開く。
 */

const REC_JPDOW = ['日', '月', '火', '水', '木', '金', '土'];
const REC_ENDOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function initRecords() {
  const dow = TODAY.getDay();
  document.getElementById('tb-en').textContent   = REC_ENDOW[dow];
  document.getElementById('tb-jp').textContent   = REC_JPDOW[dow];
  document.getElementById('tb-date').textContent = `${TODAY.getMonth() + 1}月${TODAY.getDate()}日`;
  const s = getSettings();
  document.getElementById('tb-sub').textContent  = `${s.grade}年 ・ ${s.semester}`;

  renderRecordList();
  initSheet(renderRecordList);
  initBottomNav();
}

function renderRecordList() {
  const el = document.getElementById('reclist');
  const lectures = getLectures();

  if (!lectures.length) {
    el.innerHTML = `<div class="empty-state">
      <div class="empty-state-title">まだ講義がありません</div>
      <div class="empty-state-desc">時間割の「＋」から講義を追加すると、<br>ここに記録が並びます。</div>
    </div>`;
    document.getElementById('rec-count').textContent = '';
    return;
  }

  // 曜日・時限の順に並べる
  const sorted = [...lectures].sort((a, b) =>
    (a.dayOfWeek - b.dayOfWeek) || (a.period - b.period));

  el.innerHTML = sorted.map(L => {
    const t  = getTally(L.id);
    const rs = getRecordsFor(L.id);
    let last = '記録なし';
    if (rs.length) {
      const d = new Date(rs[0].date + 'T00:00:00');
      last = `直近 ${d.getMonth() + 1}/${d.getDate()} ${rs[0].status === 'attend' ? '出席' : '欠席'}`;
    }
    const memo = (L.memo || '').trim();
    return `<div class="rec" data-id="${L.id}" role="button" tabindex="0">
      <div class="rec-top">
        <span class="rec-nm">${escHtml(L.name)}</span>
        <span class="rec-wh">${REC_JPDOW[L.dayOfWeek]} ${L.period}限</span>
      </div>
      <div class="rec-bot">
        <span class="rec-cnt a">出席<b>${t.attend}</b></span>
        <span class="rec-cnt b">欠席<b>${t.absent}</b></span>
        <span class="rec-last">${last}</span>
      </div>
      ${memo ? `<div class="rec-memo">${escHtml(memo)}</div>` : ''}
    </div>`;
  }).join('');

  const total = getRecords().length;
  document.getElementById('rec-count').textContent = `${lectures.length}科目 ・ 記録 ${total}件`;

  el.querySelectorAll('.rec').forEach(c => {
    c.addEventListener('click', () => openSheet(c.dataset.id));
    c.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(c.dataset.id); }
    });
  });
}
