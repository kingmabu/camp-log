import { getAll, put, remove, uuid } from '../db.js';
import { esc, setHeader, toast } from '../ui.js';

export const GEAR_CATEGORIES = [
  { key: 'sleep', label: '寝具' },
  { key: 'cook', label: '調理' },
  { key: 'fishing', label: '釣り' },
  { key: 'clothes', label: '衣類' },
  { key: 'other', label: 'その他' },
];
const catLabel = key => GEAR_CATEGORIES.find(c => c.key === key)?.label || key || '';

// 直近3回連続で「持参したのに未使用」のギアIDを返す
export function computeReductionCandidates(allGear, allTrips) {
  const sorted = [...allTrips].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  const candidates = new Set();
  for (const g of allGear) {
    if (g.active === false) continue;
    const usages = [];
    for (const t of sorted) {
      const u = (t.gearUsage || []).find(x => x.gearId === g.id);
      if (u) usages.push(u);
      if (usages.length === 3) break;
    }
    if (usages.length === 3 && usages.every(u => u.brought && !u.used)) {
      candidates.add(g.id);
    }
  }
  return candidates;
}

// 買い物リストへの自動追加(未完了の同一ギアがあれば重複させない)
export async function addToShopping(gear, condition) {
  const list = await getAll('shopping');
  if (list.some(item => item.gearId === gear.id && !item.done)) return false;
  await put('shopping', {
    id: uuid(),
    gearId: gear.id,
    name: gear.name,
    reason: condition === 'broken' ? '壊れた' : '消耗・残少',
    source: 'auto',
    done: false,
    createdAt: new Date().toISOString(),
  });
  return true;
}

// ---- ギア画面(買い物リスト + 削減候補) ----
export async function renderGear(view) {
  setHeader('ギア', false);
  const [gear, trips, shopping] = await Promise.all([
    getAll('gear'), getAll('trips'), getAll('shopping'),
  ]);
  const candidates = computeReductionCandidates(gear, trips);
  const activeGear = gear.filter(g => g.active !== false);
  const openShopping = shopping.filter(s => !s.done)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  const doneShopping = shopping.filter(s => s.done);

  // 削減候補アラート
  const candidateGear = activeGear.filter(g => candidates.has(g.id));
  const alertHtml = candidateGear.length === 0 ? '' : `
    <div class="card alert-yellow">
      <div class="card-label">🗑️ 削減候補(直近3回 持参したのに未使用)</div>
      ${candidateGear.map(g => `
        <div class="list-row slim">
          <span>${esc(g.name)}</span>
          <button class="mini-btn" data-retire="${g.id}">次回は置いていく</button>
        </div>`).join('')}
    </div>`;

  const shoppingHtml = `
    ${openShopping.length === 0 && doneShopping.length === 0
      ? '<div class="empty-state small"><p>買い物リストは空です</p></div>' : ''}
    ${openShopping.map(s => `
      <div class="list-row card slim">
        <label class="shop-item"><input type="checkbox" data-shop-done="${s.id}">
          <span>${esc(s.name)}</span>
          ${s.reason ? `<span class="chip ${s.reason === '壊れた' ? 'chip-red' : 'chip-yellow'}">${esc(s.reason)}</span>` : ''}
        </label>
        <button class="mini-btn danger" data-shop-del="${s.id}">✕</button>
      </div>`).join('')}
    ${doneShopping.length > 0 ? `
      <details class="sub-details"><summary>購入済み (${doneShopping.length})</summary>
      ${doneShopping.map(s => `
        <div class="list-row card slim muted">
          <label class="shop-item"><input type="checkbox" checked data-shop-done="${s.id}">
            <span class="strike">${esc(s.name)}</span></label>
          <button class="mini-btn danger" data-shop-del="${s.id}">✕</button>
        </div>`).join('')}
      </details>` : ''}`;

  view.innerHTML = `
    <div class="page">
      ${alertHtml}
      <h2 class="section-title">🛒 買い物リスト</h2>
      ${shoppingHtml}
      <div class="add-form">
        <div class="field-row">
          <input id="shopName" placeholder="足りなかったもの…" style="flex:1">
          <button class="btn btn-secondary" id="shopAdd">追加</button>
        </div>
      </div>
      <h2 class="section-title">🎒 ギア一覧(${activeGear.length})</h2>
      ${activeGear.length === 0
        ? '<div class="empty-state small"><p>ギア未登録。<a href="#/settings">設定</a>から登録できます。</p></div>'
        : activeGear.map(g => `
          <div class="list-row card slim">
            <div>✓ ${esc(g.name)} <span class="chip">${esc(catLabel(g.category))}</span>
              ${candidates.has(g.id) ? '<span class="chip chip-yellow">🗑️ 3回未使用</span>' : ''}
            </div>
          </div>`).join('')}
      <div class="hint">ギアの追加・編集は<a href="#/settings">設定</a>から</div>
    </div>`;

  view.querySelectorAll('[data-retire]').forEach(btn => {
    btn.onclick = async () => {
      const g = gear.find(x => x.id === btn.dataset.retire);
      if (!confirm(`「${g.name}」を持ち物から外しますか?(履歴は残ります)`)) return;
      g.active = false;
      await put('gear', g);
      toast('持ち物から外しました');
      renderGear(view);
    };
  });
  view.querySelectorAll('[data-shop-done]').forEach(cb => {
    cb.onchange = async () => {
      const item = shopping.find(s => s.id === cb.dataset.shopDone);
      item.done = cb.checked;
      await put('shopping', item);
      renderGear(view);
    };
  });
  view.querySelectorAll('[data-shop-del]').forEach(btn => {
    btn.onclick = async () => {
      await remove('shopping', btn.dataset.shopDel);
      renderGear(view);
    };
  });
  view.querySelector('#shopAdd').onclick = async () => {
    const name = view.querySelector('#shopName').value.trim();
    if (!name) return;
    await put('shopping', {
      id: uuid(), gearId: null, name, reason: '', source: 'manual',
      done: false, createdAt: new Date().toISOString(),
    });
    toast('追加しました');
    renderGear(view);
  };
}
