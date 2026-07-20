import { renderHome, renderTripStart } from './views/home.js';
import { renderCampgrounds, renderCampgroundDetail, renderCampgroundForm } from './views/campground.js';
import { renderTrip, createTrip } from './views/trip.js';
import { renderGear } from './views/gear.js';
import { renderSettings } from './views/settings.js';

const view = document.getElementById('view');

const routes = [
  { pattern: /^#?\/?$/, handler: () => renderHome(view), tab: 'home' },
  { pattern: /^#\/trip\/start$/, handler: () => renderTripStart(view), tab: 'home' },
  { pattern: /^#\/trip\/new\/(.+)$/, handler: m => createTrip(m[1]), tab: 'home' },
  { pattern: /^#\/trip\/([^/]+)$/, handler: m => renderTrip(view, m[1]), tab: 'home' },
  { pattern: /^#\/campgrounds$/, handler: () => renderCampgrounds(view), tab: 'campgrounds' },
  { pattern: /^#\/campground\/new$/, handler: () => renderCampgroundForm(view, null), tab: 'campgrounds' },
  { pattern: /^#\/campground\/([^/]+)\/edit$/, handler: m => renderCampgroundForm(view, m[1]), tab: 'campgrounds' },
  { pattern: /^#\/campground\/([^/]+)$/, handler: m => renderCampgroundDetail(view, m[1]), tab: 'campgrounds' },
  { pattern: /^#\/gear$/, handler: () => renderGear(view), tab: 'gear' },
  { pattern: /^#\/settings$/, handler: () => renderSettings(view), tab: 'settings' },
];

async function route() {
  const hash = location.hash || '#/';
  for (const r of routes) {
    const m = hash.match(r.pattern);
    if (m) {
      document.querySelectorAll('#tabbar a').forEach(a =>
        a.classList.toggle('active', a.dataset.tab === r.tab));
      view.scrollTop = 0;
      window.scrollTo(0, 0);
      try {
        await r.handler(m);
      } catch (e) {
        console.error(e);
        view.innerHTML = `<div class="page"><div class="empty-state"><p>エラーが発生しました</p><p class="hint">${e.message}</p></div></div>`;
      }
      return;
    }
  }
  location.hash = '#/';
}

// ピル選択の共通動作: グループ内で単一選択
document.addEventListener('click', e => {
  const pill = e.target.closest('.pill-group .pill');
  if (!pill) return;
  pill.closest('.pill-group').querySelectorAll('.pill')
    .forEach(p => p.classList.toggle('on', p === pill));
});

document.getElementById('backBtn').onclick = () => history.back();

addEventListener('hashchange', route);
route();
