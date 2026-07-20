import { getAll, get, put, remove, uuid } from '../db.js';
import { esc, setHeader, toast, pillGroup, starPicker, fmtMoney, todayStr } from '../ui.js';
import { computeReductionCandidates, addToShopping } from './gear.js';

// サイトレビュー定義(全項目タップ選択式)
export const REVIEW_ITEMS = [
  { key: 'shade', label: '日陰', options: ['たっぷり', 'まあまあ', 'ほぼ日なた'] },
  { key: 'toilet', label: 'トイレまでの距離', options: ['近い', '普通', '遠い'] },
  { key: 'crowd', label: '混雑度', options: ['静か', '普通', '混んでた'] },
  { key: 'waterAccess', label: '水辺へのアクセス', options: ['目の前', '徒歩圏', '遠い', '水辺なし'] },
  { key: 'signal', label: '電波', options: ['入る', '弱い', '圏外'] },
  { key: 'ground', label: '地面の状態', options: ['平ら', 'やや傾斜', 'ゴツゴツ'] },
  { key: 'campfire', label: '焚き火', options: ['可', '条件付き', '不可'], warnValues: ['条件付き'] },
  { key: 'water', label: '水道', options: ['サイトに有', '共用が近い', '共用が遠い', '無し(持参必要)'] },
  { key: 'table', label: 'テーブル・ベンチ', options: ['有', '無(持参必要)'] },
  { key: 'bearBox', label: '熊ボックス', options: ['有', '無'] },
  { key: 'trash', label: 'ゴミ捨て場', options: ['有', '無(持ち帰り)'] },
];

const EXPENSE_CATEGORIES = ['キャンプ場代', 'ガソリン', '食材', '餌・釣り', 'その他'];
const GEAR_CATEGORIES = { sleep: '寝具', cook: '調理', fishing: '釣り', clothes: '衣類', other: 'その他' };

// ---- 新規Trip作成 ----
export async function createTrip(campgroundId) {
  const trip = {
    id: uuid(),
    campgroundId,
    siteNumber: '',
    startDate: todayStr(),
    endDate: todayStr(),
    rating: 0,
    review: {},
    activities: [],
    catches: [],
    gearUsage: [],
    expenses: [],
    photos: [],
  };
  await put('trips', trip);
  location.hash = `#/trip/${trip.id}`;
}

// ---- Trip記録画面(タップ即保存) ----
export async function renderTrip(view, id) {
  const trip = await get('trips', id);
  if (!trip) { location.hash = '#/'; return; }
  const [cg, allSpots, allGear, allTrips] = await Promise.all([
    get('campgrounds', trip.campgroundId),
    getAll('waterspots'),
    getAll('gear'),
    getAll('trips'),
  ]);
  const spots = allSpots.filter(s => s.campgroundId === trip.campgroundId);
  setHeader(cg ? cg.name : 'キャンプ記録', true);

  const save = async () => { await put('trips', trip); };
  const saveToast = async () => { await save(); toast('保存しました'); };

  // --- サイトレビュー ---
  const reviewHtml = REVIEW_ITEMS.map(item => {
    const r = trip.review[item.key] || {};
    return `<div class="review-item" data-review-key="${item.key}">
      <div class="review-label">${esc(item.label)}</div>
      ${pillGroup('rv-' + item.key, item.options, r.value, { warnValues: item.warnValues || [] })}
      <input class="review-memo" data-memo-key="${item.key}" value="${esc(r.memo || '')}" placeholder="メモ(任意)">
    </div>`;
  }).join('');

  // --- ギアチェック ---
  const activeGear = allGear.filter(g => g.active !== false);
  const usageMap = new Map((trip.gearUsage || []).map(u => [u.gearId, u]));
  const candidates = computeReductionCandidates(allGear, allTrips);
  const gearHtml = activeGear.length === 0
    ? `<div class="empty-state small"><p>ギアが未登録です。<a href="#/settings">設定</a>から登録してください。</p></div>`
    : activeGear.map(g => {
      const u = usageMap.get(g.id) || {};
      const isCandidate = candidates.has(g.id);
      return `<div class="gear-row" data-gear-id="${g.id}">
        <div class="gear-row-head">
          <span class="gear-name">${esc(g.name)}</span>
          <span class="chip">${GEAR_CATEGORIES[g.category] || esc(g.category || '')}</span>
          ${isCandidate ? '<span class="chip chip-yellow">🗑️ 削減候補</span>' : ''}
        </div>
        <div class="gear-row-controls">
          <button class="pill ${u.brought ? 'on' : ''}" data-gear-toggle="brought">持参</button>
          <button class="pill ${u.used ? 'on' : ''}" data-gear-toggle="used" ${u.brought ? '' : 'disabled'}>使用</button>
          <span class="gear-cond ${u.brought ? '' : 'hidden'}">
            <button class="pill small ${u.condition === 'ok' ? 'on' : ''}" data-gear-cond="ok">OK</button>
            <button class="pill small red ${u.condition === 'broken' ? 'on' : ''}" data-gear-cond="broken">壊れた</button>
            <button class="pill small yellow ${u.condition === 'low' ? 'on' : ''}" data-gear-cond="low">残少</button>
          </span>
        </div>
      </div>`;
    }).join('');

  // --- 経費 ---
  const renderExpenseList = () => {
    const total = (trip.expenses || []).reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const year = (trip.startDate || '').slice(0, 4);
    const yearTotal = allTrips
      .filter(t => (t.startDate || '').slice(0, 4) === year)
      .flatMap(t => (t.id === trip.id ? trip : t).expenses || [])
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return `
      <div class="metric-cards">
        <div class="metric-card"><div class="metric-label">今回合計</div><div class="metric-value">${fmtMoney(total)}</div></div>
        <div class="metric-card"><div class="metric-label">${esc(year)}年 累計</div><div class="metric-value">${fmtMoney(yearTotal)}</div></div>
      </div>
      ${(trip.expenses || []).map((e, i) => `
        <div class="list-row card slim">
          <div><span class="chip">${esc(e.category)}</span> ${esc(e.memo || '')}</div>
          <div>${fmtMoney(e.amount)} <button class="mini-btn danger" data-del-expense="${i}">✕</button></div>
        </div>`).join('')}`;
  };

  // --- アクティビティ ---
  const renderActivityList = () => (trip.activities || []).map((a, i) => `
    <div class="list-row card slim">
      <div>
        <span class="chip">${a.type === 'meal' ? '🍳 食事' : '🏞️ 遊び'}</span>
        ${esc(a.title)} ${a.rating ? '★'.repeat(a.rating) : ''}
        ${a.memo ? `<div class="memo-text">${esc(a.memo)}</div>` : ''}
      </div>
      <button class="mini-btn danger" data-del-activity="${i}">✕</button>
    </div>`).join('');

  // --- 釣果(WaterSpotがある場合のみ表示) ---
  const spotMap = new Map(spots.map(s => [s.id, s]));
  const renderCatchList = () => (trip.catches || []).map((c, i) => `
    <div class="list-row card slim">
      <div>
        <b>${esc(c.species || '?')}</b> ${c.size ? esc(c.size) : ''}
        <div class="list-row-sub">${esc(spotMap.get(c.waterSpotId)?.name || '')} ${esc(c.time || '')} ${c.bait ? '／餌: ' + esc(c.bait) : ''}</div>
        ${c.memo ? `<div class="memo-text">${esc(c.memo)}</div>` : ''}
      </div>
      <button class="mini-btn danger" data-del-catch="${i}">✕</button>
    </div>`).join('');

  const catchesSection = spots.length === 0 ? '' : `
    <details class="section">
      <summary>🎣 釣果ログ <span class="count">${(trip.catches || []).length}</span></summary>
      <div id="catchList">${renderCatchList()}</div>
      <div class="add-form">
        <label class="field"><span>スポット</span>
          <select id="catchSpot">${spots.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
        </label>
        <div class="field-row">
          <label class="field"><span>魚種</span><input id="catchSpecies" placeholder="Rainbow Trout"></label>
          <label class="field"><span>サイズ</span><input id="catchSize" placeholder="25cm"></label>
        </div>
        <div class="field-row">
          <label class="field"><span>時間帯</span><input id="catchTime" placeholder="早朝"></label>
          <label class="field"><span>餌・ルアー</span><input id="catchBait" placeholder="Powerbait"></label>
        </div>
        <label class="field"><span>メモ</span><input id="catchMemo"></label>
        <button class="btn btn-secondary btn-block" id="addCatch">+ 釣果を追加</button>
      </div>
    </details>`;

  view.innerHTML = `
    <div class="page">
      <details class="section" open>
        <summary>📋 基本情報</summary>
        <div class="field-row">
          <label class="field"><span>サイト番号</span><input id="tripSite" value="${esc(trip.siteNumber || '')}" placeholder="#12"></label>
        </div>
        <div class="field-row">
          <label class="field"><span>開始日</span><input id="tripStart" type="date" value="${esc(trip.startDate || '')}"></label>
          <label class="field"><span>終了日</span><input id="tripEnd" type="date" value="${esc(trip.endDate || '')}"></label>
        </div>
        <div class="field"><span>総合評価</span>${starPicker('tripRating', trip.rating || 0)}</div>
      </details>

      <details class="section" open>
        <summary>⛺ サイトレビュー</summary>
        ${reviewHtml}
      </details>

      <details class="section">
        <summary>🎒 ギアチェック</summary>
        ${gearHtml}
        <div class="hint">壊れた・残少にすると買い物リストに自動追加されます</div>
      </details>

      <details class="section">
        <summary>💰 経費 <span class="count">${(trip.expenses || []).length}</span></summary>
        <div id="expenseList">${renderExpenseList()}</div>
        <div class="add-form">
          <div class="field"><span>費目</span>${pillGroup('expCat', EXPENSE_CATEGORIES, EXPENSE_CATEGORIES[0])}</div>
          <div class="field-row">
            <label class="field"><span>金額(USD)</span><input id="expAmount" type="number" step="0.01" inputmode="decimal"></label>
            <label class="field"><span>メモ</span><input id="expMemo"></label>
          </div>
          <button class="btn btn-secondary btn-block" id="addExpense">+ 経費を追加</button>
        </div>
      </details>

      <details class="section">
        <summary>🍳 アクティビティ・食事 <span class="count">${(trip.activities || []).length}</span></summary>
        <div id="activityList">${renderActivityList()}</div>
        <div class="add-form">
          <div class="field"><span>種類</span>${pillGroup('actType', ['食事', '遊び'], '食事')}</div>
          <label class="field"><span>タイトル</span><input id="actTitle" placeholder="焚き火ステーキ"></label>
          <div class="field"><span>評価(任意)</span>${starPicker('actRating', 0)}</div>
          <label class="field"><span>メモ</span><input id="actMemo"></label>
          <button class="btn btn-secondary btn-block" id="addActivity">+ 追加</button>
        </div>
      </details>

      ${catchesSection}

      <button class="btn btn-danger btn-block" id="tripDelete">この記録を削除</button>
    </div>`;

  // ---- 基本情報 ----
  view.querySelector('#tripSite').onchange = e => { trip.siteNumber = e.target.value.trim(); saveToast(); };
  view.querySelector('#tripStart').onchange = e => { trip.startDate = e.target.value; saveToast(); };
  view.querySelector('#tripEnd').onchange = e => { trip.endDate = e.target.value; saveToast(); };

  // ---- ★評価(共通ハンドラ) ----
  view.querySelectorAll('.star-picker').forEach(picker => {
    picker.addEventListener('click', e => {
      const btn = e.target.closest('.star');
      if (!btn) return;
      const val = Number(btn.dataset.value);
      picker.querySelectorAll('.star').forEach(s =>
        s.classList.toggle('on', Number(s.dataset.value) <= val));
      picker.dataset.selected = val;
      if (picker.dataset.starName === 'tripRating') { trip.rating = val; saveToast(); }
    });
  });

  // ---- サイトレビュー(ピル+メモ) ----
  view.querySelectorAll('.review-item').forEach(item => {
    const key = item.dataset.reviewKey;
    item.querySelector('.pill-group').addEventListener('click', e => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      item.querySelectorAll('.pill').forEach(p => p.classList.toggle('on', p === pill));
      trip.review[key] = { ...(trip.review[key] || {}), value: pill.dataset.value };
      saveToast();
    });
    item.querySelector('.review-memo').onchange = e => {
      trip.review[key] = { ...(trip.review[key] || {}), memo: e.target.value.trim() };
      saveToast();
    };
  });

  // ---- ギアチェック ----
  view.querySelectorAll('.gear-row').forEach(row => {
    const gearId = row.dataset.gearId;
    const getUsage = () => {
      let u = (trip.gearUsage || []).find(x => x.gearId === gearId);
      if (!u) { u = { gearId, brought: false, used: false, condition: null }; trip.gearUsage.push(u); }
      return u;
    };
    row.querySelectorAll('[data-gear-toggle]').forEach(btn => {
      btn.onclick = () => {
        const u = getUsage();
        const field = btn.dataset.gearToggle;
        u[field] = !u[field];
        if (field === 'brought' && !u.brought) { u.used = false; u.condition = null; }
        btn.classList.toggle('on', u[field]);
        const usedBtn = row.querySelector('[data-gear-toggle="used"]');
        usedBtn.disabled = !u.brought;
        usedBtn.classList.toggle('on', u.used);
        row.querySelector('.gear-cond').classList.toggle('hidden', !u.brought);
        if (!u.brought) row.querySelectorAll('[data-gear-cond]').forEach(b => b.classList.remove('on'));
        saveToast();
      };
    });
    row.querySelectorAll('[data-gear-cond]').forEach(btn => {
      btn.onclick = async () => {
        const u = getUsage();
        const cond = btn.dataset.gearCond;
        u.condition = (u.condition === cond) ? null : cond;
        row.querySelectorAll('[data-gear-cond]').forEach(b =>
          b.classList.toggle('on', b.dataset.gearCond === u.condition));
        await save();
        if (u.condition === 'broken' || u.condition === 'low') {
          const gear = allGear.find(g => g.id === gearId);
          const added = await addToShopping(gear, u.condition);
          toast(added ? `「${gear.name}」を買い物リストに追加しました` : '保存しました');
        } else {
          toast('保存しました');
        }
      };
    });
  });

  // ---- 経費 ----
  const refreshExpenses = async () => {
    await save();
    view.querySelector('#expenseList').innerHTML = renderExpenseList();
    bindExpenseDeletes();
  };
  const bindExpenseDeletes = () => {
    view.querySelectorAll('[data-del-expense]').forEach(btn => {
      btn.onclick = () => { trip.expenses.splice(Number(btn.dataset.delExpense), 1); refreshExpenses(); };
    });
  };
  bindExpenseDeletes();
  view.querySelector('#addExpense').onclick = () => {
    const amount = Number(view.querySelector('#expAmount').value);
    if (!amount) { toast('金額を入力してください'); return; }
    const category = view.querySelector('[data-pill-name="expCat"] .pill.on')?.dataset.value || 'その他';
    trip.expenses.push({ category, amount, memo: view.querySelector('#expMemo').value.trim() });
    view.querySelector('#expAmount').value = '';
    view.querySelector('#expMemo').value = '';
    refreshExpenses();
    toast('追加しました');
  };

  // ---- アクティビティ ----
  const refreshActivities = async () => {
    await save();
    view.querySelector('#activityList').innerHTML = renderActivityList();
    bindActivityDeletes();
  };
  const bindActivityDeletes = () => {
    view.querySelectorAll('[data-del-activity]').forEach(btn => {
      btn.onclick = () => { trip.activities.splice(Number(btn.dataset.delActivity), 1); refreshActivities(); };
    });
  };
  bindActivityDeletes();
  view.querySelector('#addActivity').onclick = () => {
    const title = view.querySelector('#actTitle').value.trim();
    if (!title) { toast('タイトルを入力してください'); return; }
    const typeLabel = view.querySelector('[data-pill-name="actType"] .pill.on')?.dataset.value;
    const ratingPicker = view.querySelector('[data-star-name="actRating"]');
    trip.activities.push({
      type: typeLabel === '遊び' ? 'activity' : 'meal',
      title,
      rating: Number(ratingPicker.dataset.selected) || 0,
      memo: view.querySelector('#actMemo').value.trim(),
    });
    view.querySelector('#actTitle').value = '';
    view.querySelector('#actMemo').value = '';
    ratingPicker.dataset.selected = 0;
    ratingPicker.querySelectorAll('.star').forEach(s => s.classList.remove('on'));
    refreshActivities();
    toast('追加しました');
  };

  // ---- 釣果 ----
  if (spots.length > 0) {
    const refreshCatches = async () => {
      await save();
      view.querySelector('#catchList').innerHTML = renderCatchList();
      bindCatchDeletes();
    };
    const bindCatchDeletes = () => {
      view.querySelectorAll('[data-del-catch]').forEach(btn => {
        btn.onclick = () => { trip.catches.splice(Number(btn.dataset.delCatch), 1); refreshCatches(); };
      });
    };
    bindCatchDeletes();
    view.querySelector('#addCatch').onclick = () => {
      const species = view.querySelector('#catchSpecies').value.trim();
      if (!species) { toast('魚種を入力してください'); return; }
      trip.catches.push({
        waterSpotId: view.querySelector('#catchSpot').value,
        species,
        size: view.querySelector('#catchSize').value.trim(),
        time: view.querySelector('#catchTime').value.trim(),
        bait: view.querySelector('#catchBait').value.trim(),
        memo: view.querySelector('#catchMemo').value.trim(),
      });
      ['#catchSpecies', '#catchSize', '#catchTime', '#catchBait', '#catchMemo']
        .forEach(sel => view.querySelector(sel).value = '');
      refreshCatches();
      toast('追加しました');
    };
  }

  // ---- 削除 ----
  view.querySelector('#tripDelete').onclick = async () => {
    if (!confirm('このキャンプ記録を削除しますか?')) return;
    await remove('trips', trip.id);
    toast('削除しました');
    location.hash = '#/';
  };
}
