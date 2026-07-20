// UI 共通ヘルパー

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

let toastTimer = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
}

export function setHeader(title, showBack) {
  document.getElementById('headerTitle').textContent = title;
  document.getElementById('backBtn').classList.toggle('hidden', !showBack);
}

// ★1〜5 の表示(readonly)
export function starsText(n) {
  n = Number(n) || 0;
  return n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '─';
}

// ★1〜5 の入力ウィジェット
export function starPicker(name, value) {
  let html = `<div class="star-picker" data-star-name="${esc(name)}">`;
  for (let i = 1; i <= 5; i++) {
    html += `<button type="button" class="star ${i <= value ? 'on' : ''}" data-value="${i}">★</button>`;
  }
  html += `</div>`;
  return html;
}

// ピル(丸ボタン)選択グループ
export function pillGroup(name, options, selected, { warnValues = [] } = {}) {
  let html = `<div class="pill-group" data-pill-name="${esc(name)}">`;
  for (const opt of options) {
    const cls = ['pill'];
    if (opt === selected) cls.push('on');
    if (warnValues.includes(opt)) cls.push('warn');
    html += `<button type="button" class="${cls.join(' ')}" data-value="${esc(opt)}">${esc(opt)}</button>`;
  }
  html += `</div>`;
  return html;
}

export function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${y}/${Number(m)}/${Number(day)}`;
}

export function fmtDateRange(start, end) {
  if (!start) return '';
  if (!end || end === start) return fmtDate(start);
  return `${fmtDate(start)} 〜 ${fmtDate(end)}`;
}

export function fmtMoney(n) {
  return '$' + (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
