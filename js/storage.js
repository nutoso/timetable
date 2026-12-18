/**
 * storage.js - localStorage CRUD 操作
 */

const KEYS = {
  LECTURES: 'tt_lectures',
  RECORDS:  'tt_records',
  SETTINGS: 'tt_settings',
};

const DEFAULT_PERIOD_TIMES = [
  { start: '09:00', end: '10:30' },
  { start: '10:40', end: '12:10' },
  { start: '13:00', end: '14:30' },
  { start: '14:40', end: '16:10' },
  { start: '16:20', end: '17:50' },
  { start: '18:00', end: '19:30' },
  { start: '19:40', end: '21:10' },
  { start: '21:20', end: '22:50' },
];

const DEFAULT_SETTINGS = {
  displayDays: 'weekday',  // 'weekday' | 'sat' | 'sun'
  periodsCount: 6,
  periodTimes: DEFAULT_PERIOD_TIMES,
  theme: 'glass',          // 新デザイン（硝子板）。旧テーマは legacy/ 側で扱う
  grade: 1,               // 1〜6
  semester: '前期',        // '前期' | '後期'
  gestureEnabled: true,
  confirmOnRecord: false,
  doubleTapEnabled: false,
  schoolStartDate: '',    // 'YYYY-MM-DD' 形式、空なら3月1日基準
};

/* ---- 汎用 ---- */
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? null;
  } catch {
    return null;
  }
}

function save(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

/**
 * 回数（全講義回数・休める上限回数）を整える。
 * 空・数値でないものは既定値、範囲の外は min〜max に収め、小数は切り捨てる。
 * 0 は正しい値として残す（以前は `|| 5` で 0 が 5 に置き換わっていた。2026-12-18 修正）。
 */
function toCount(v, def, min = 0, max = 99) {
  if (v === null || v === undefined || String(v).trim() === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

/* ---- 講義マスター ---- */
function getLectures() {
  return load(KEYS.LECTURES) ?? [];
}

function getLecture(id) {
  return getLectures().find(l => l.id === id) ?? null;
}

function saveLecture(data) {
  const lectures = getLectures();
  const now = new Date().toISOString();
  if (data.id) {
    const idx = lectures.findIndex(l => l.id === data.id);
    if (idx >= 0) {
      lectures[idx] = { ...lectures[idx], ...data, updatedAt: now };
    } else {
      lectures.push({ ...data, updatedAt: now });
    }
  } else {
    lectures.push({ ...data, id: genId(), createdAt: now, updatedAt: now });
  }
  save(KEYS.LECTURES, lectures);
}

function deleteLecture(id) {
  const lectures = getLectures().filter(l => l.id !== id);
  save(KEYS.LECTURES, lectures);
  // 関連する記録も削除
  const records = getRecords().filter(r => r.lectureId !== id);
  save(KEYS.RECORDS, records);
}

/* ---- 出席記録 ---- */
function getRecords() {
  return load(KEYS.RECORDS) ?? [];
}

function getRecordByDate(lectureId, date) {
  return getRecords().find(r => r.lectureId === lectureId && r.date === date) ?? null;
}

/**
 * 出席記録を追加（累積カウント方式）
 * status: 'attend' | 'absent' | null（nullで最新の1件を取り消し）
 */
function saveRecord(lectureId, date, status) {
  const records = getRecords();
  const now = new Date().toISOString();

  if (status === null) {
    // 最新の1件だけ取り消し
    let lastIdx = -1;
    records.forEach((r, i) => {
      if (r.lectureId === lectureId && r.date === date) lastIdx = i;
    });
    if (lastIdx >= 0) records.splice(lastIdx, 1);
  } else {
    // 常に新規追加（累積）
    records.push({ id: genId(), lectureId, date, status, updatedAt: now });
  }
  save(KEYS.RECORDS, records);
}

function deleteRecord(lectureId, date) {
  saveRecord(lectureId, date, null);
}

/**
 * 指定日の出席・欠席件数を返す
 */
function getCountsByDate(lectureId, date) {
  const recs = getRecords().filter(r => r.lectureId === lectureId && r.date === date);
  return {
    attend: recs.filter(r => r.status === 'attend').length,
    absent: recs.filter(r => r.status === 'absent').length,
  };
}

/* ---- 集計 ---- */
function getAttendanceSummary(lectureId) {
  const lecture = getLecture(lectureId);
  const records = getRecords().filter(r => r.lectureId === lectureId);
  const recAttend = records.filter(r => r.status === 'attend').length;
  const recAbsent = records.filter(r => r.status === 'absent').length;
  const attend = recAttend + (lecture?.attendOffset || 0);
  const absent = recAbsent + (lecture?.absentOffset || 0);
  const total  = attend + absent;
  const rate   = total > 0 ? Math.round((attend / total) * 100) : null;
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  const lastDate = sorted.length > 0 ? sorted[0].date : null;
  return { attend, absent, total, rate, lastDate };
}

/* ---- 設定 ---- */
function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(load(KEYS.SETTINGS) ?? {}) };
}

function saveSettings(data) {
  save(KEYS.SETTINGS, { ...getSettings(), ...data });
}

/* ---- デモデータ（初回起動時のみ） ---- */
function initDemoData() {
  if (getLectures().length > 0) return;

  const demos = [
    { name: '情報処理基礎', teacher: '田中 教授', room: '101講義室', dayOfWeek: 1, period: 1, startTime: '09:00', endTime: '10:30', totalClasses: 15, memo: '' },
    { name: 'データ構造とアルゴリズム', teacher: '鈴木 准教授', room: '203演習室', dayOfWeek: 1, period: 3, startTime: '13:00', endTime: '14:30', totalClasses: 15, memo: '' },
    { name: '線形代数学', teacher: '佐藤 教授', room: '大講義室A', dayOfWeek: 2, period: 2, startTime: '10:40', endTime: '12:10', totalClasses: 15, memo: '' },
    { name: 'プログラミング演習', teacher: '高橋 准教授', room: 'PC演習室1', dayOfWeek: 3, period: 2, startTime: '10:40', endTime: '12:10', totalClasses: 15, memo: 'Python使用' },
    { name: '英語コミュニケーション', teacher: 'Smith 講師', room: '語学ラボ2', dayOfWeek: 3, period: 4, startTime: '14:40', endTime: '16:10', totalClasses: 15, memo: '' },
    { name: 'データベース論', teacher: '伊藤 教授', room: '102講義室', dayOfWeek: 4, period: 1, startTime: '09:00', endTime: '10:30', totalClasses: 15, memo: '' },
    { name: 'ネットワーク工学', teacher: '渡辺 教授', room: '201講義室', dayOfWeek: 5, period: 3, startTime: '13:00', endTime: '14:30', totalClasses: 15, memo: '' },
  ];

  const now = new Date().toISOString();
  const lectures = demos.map(d => ({ ...d, id: genId(), createdAt: now, updatedAt: now }));
  save(KEYS.LECTURES, lectures);
}

/* ============================================================
   日付指定の記録（硝子板デザイン用）
   1つの講義・1つの日付につき1件。同じ日に記録すると置き換える。
   ※ 旧 saveRecord（累積方式）は legacy/ 用に残してある
   ============================================================ */

/** その講義の記録を新しい日付順で返す */
function getRecordsFor(lectureId) {
  return getRecords()
    .filter(r => r.lectureId === lectureId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** 指定日に出欠を記録する（同じ日の既存記録は置き換え）。置き換えたら true */
function setRecordOn(lectureId, date, status) {
  const records = getRecords();
  const before  = records.length;
  const kept    = records.filter(r => !(r.lectureId === lectureId && r.date === date));
  const replaced = kept.length !== before;
  kept.push({ id: genId(), lectureId, date, status, updatedAt: new Date().toISOString() });
  save(KEYS.RECORDS, kept);
  return replaced;
}

/** 記録を1件だけ削除する */
function deleteRecordById(id) {
  save(KEYS.RECORDS, getRecords().filter(r => r.id !== id));
}

/** 講義のメモだけを更新する */
function saveMemo(lectureId, memo) {
  const lectures = getLectures();
  const idx = lectures.findIndex(l => l.id === lectureId);
  if (idx < 0) return;
  lectures[idx] = { ...lectures[idx], memo, updatedAt: new Date().toISOString() };
  save(KEYS.LECTURES, lectures);
}

/** 出席・欠席の合計（日付つき記録 ＋ 手動調整分） */
function getTally(lectureId) {
  const lecture = getLecture(lectureId);
  const rs = getRecords().filter(r => r.lectureId === lectureId);
  const recAttend = rs.filter(r => r.status === 'attend').length;
  const recAbsent = rs.filter(r => r.status === 'absent').length;
  const offA = lecture?.attendOffset || 0;
  const offB = lecture?.absentOffset || 0;
  return {
    attend: recAttend + offA,
    absent: recAbsent + offB,
    dated:  { attend: recAttend, absent: recAbsent },
    offset: { attend: offA,      absent: offB      },
  };
}

/** 講義IDから安定した科目色を割り当てる */
const SUBJECT_HUES = ['#7FA3C4','#84B79A','#D6A07A','#C48CA8','#9A97C9','#BFAE72','#7FB8BC','#C08C8C','#93A97F'];
function hueOf(lectureId) {
  let h = 0;
  for (let i = 0; i < lectureId.length; i++) h = (h * 31 + lectureId.charCodeAt(i)) >>> 0;
  return SUBJECT_HUES[h % SUBJECT_HUES.length];
}
