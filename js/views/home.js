import { getAll } from '../db.js';
import { esc, setHeader, starsText, fmtDateRange } from '../ui.js';

// ホーム: キャンプ履歴一覧(新しい順)
export async function renderHome(view) {
  setHeader('Camp Log', false);
  const [trips, campgrounds] = await Promise.all([getAll('trips'), getAll('campgrounds')]);
  const cgMap = new Map(campgrounds.map(c => [c.id, c]));
  trips.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  let listHtml = '';
  if (trips.length === 0) {
    listHtml = `<div class="empty-state">
      <p>まだキャンプの記録がありません。</p>
      <p>「+ 新しいキャンプ」から最初の記録を始めましょう。</p>
    </div>`;
  } else {
    listHtml = trips.map(t => {
      const cg = cgMap.get(t.campgroundId);
      return `<a class="card trip-card" href="#/trip/${t.id}">
        <div class="trip-card-main">
          <div class="trip-card-title">${esc(cg ? cg.name : '(不明なキャンプ場)')}</div>
          <div class="trip-card-sub">
            ${t.siteNumber ? `<span class="chip">サイト ${esc(t.siteNumber)}</span>` : ''}
            <span>${esc(fmtDateRange(t.startDate, t.endDate))}</span>
          </div>
        </div>
        <div class="trip-card-stars">${starsText(t.rating)}</div>
      </a>`;
    }).join('');
  }

  view.innerHTML = `
    <div class="page">
      <a class="btn btn-primary btn-block" href="#/trip/start">+ 新しいキャンプ</a>
      <h2 class="section-title">キャンプ履歴</h2>
      ${listHtml}
    </div>`;
}

// 新しいキャンプ: キャンプ場を選ぶ
export async function renderTripStart(view) {
  setHeader('キャンプ場を選択', true);
  const campgrounds = await getAll('campgrounds');
  campgrounds.sort((a, b) => a.name.localeCompare(b.name, 'ja'));

  const listHtml = campgrounds.length === 0
    ? `<div class="empty-state"><p>キャンプ場が未登録です。まず追加してください。</p></div>`
    : campgrounds.map(c => `
      <a class="card list-row" href="#/trip/new/${c.id}">
        <span>${esc(c.name)}</span><span class="row-arrow">›</span>
      </a>`).join('');

  view.innerHTML = `
    <div class="page">
      <p class="hint">どのキャンプ場に行きますか?</p>
      ${listHtml}
      <a class="btn btn-secondary btn-block" href="#/campground/new">+ キャンプ場を追加</a>
    </div>`;
}
