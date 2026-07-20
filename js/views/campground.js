import { getAll, get, put, remove, uuid } from '../db.js';
import { esc, setHeader, toast, starsText, fmtDateRange, pillGroup } from '../ui.js';

const SPOT_TYPES = { lake: '湖', river: '川', creek: '小川' };
const FISHING_LABELS = { yes: '釣りOK', no: '釣り不可', unknown: '釣り不明' };

// ---- キャンプ場一覧 ----
export async function renderCampgrounds(view) {
  setHeader('キャンプ場', false);
  const campgrounds = await getAll('campgrounds');
  campgrounds.sort((a, b) => a.name.localeCompare(b.name, 'ja'));

  const listHtml = campgrounds.length === 0
    ? `<div class="empty-state"><p>キャンプ場が未登録です。</p></div>`
    : campgrounds.map(c => `
      <a class="card list-row" href="#/campground/${c.id}">
        <div>
          <div class="list-row-title">${esc(c.name)}</div>
          <div class="list-row-sub">
            ${c.driveTimeMinutes ? `車で${esc(c.driveTimeMinutes)}分` : ''}
            ${c.fcfs && c.fcfs.hasFcfs ? '<span class="chip chip-green">FCFS有</span>' : ''}
          </div>
        </div>
        <span class="row-arrow">›</span>
      </a>`).join('');

  view.innerHTML = `
    <div class="page">
      <a class="btn btn-primary btn-block" href="#/campground/new">+ キャンプ場を追加</a>
      ${listHtml}
    </div>`;
}

// ---- キャンプ場詳細 ----
export async function renderCampgroundDetail(view, id) {
  const cg = await get('campgrounds', id);
  if (!cg) { location.hash = '#/campgrounds'; return; }
  setHeader(cg.name, true);

  const [spots, trips] = await Promise.all([getAll('waterspots'), getAll('trips')]);
  const mySpots = spots.filter(s => s.campgroundId === id);
  const myTrips = trips.filter(t => t.campgroundId === id)
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));

  const hasGeo = cg.latitude != null && cg.longitude != null && cg.latitude !== '' && cg.longitude !== '';
  const mapHtml = hasGeo ? `
    <div class="map-links">
      <a class="btn btn-secondary" href="https://www.google.com/maps?q=${cg.latitude},${cg.longitude}" target="_blank" rel="noopener">🗺️ Google Maps</a>
      <a class="btn btn-secondary" href="geo:${cg.latitude},${cg.longitude}">📍 Organic Maps</a>
    </div>` : '';

  const fcfs = cg.fcfs || {};
  const fcfsHtml = fcfs.hasFcfs ? `
    <div class="card">
      <div class="card-label">FCFS(先着順サイト)</div>
      ${fcfs.count ? `<div><b>${esc(fcfs.count)}サイト</b> ${esc(fcfs.siteNumbers || '')}</div>` : ''}
      ${fcfs.memo ? `<div class="memo-text">💡 ${esc(fcfs.memo)}</div>` : ''}
    </div>` : `<div class="card muted">FCFSなし(全サイト予約制)</div>`;

  const spotsHtml = mySpots.length === 0
    ? `<div class="empty-state small"><p>水辺スポット未登録</p></div>`
    : mySpots.map(s => {
      const hasSpotGeo = s.latitude != null && s.latitude !== '' && s.longitude != null && s.longitude !== '';
      return `<div class="card spot-card" data-spot-id="${s.id}">
        <div class="list-row-title">${esc(s.name)}
          <span class="chip">${SPOT_TYPES[s.type] || esc(s.type || '')}</span>
          ${s.fishingAllowed === 'yes' ? '<span class="chip chip-green">釣りOK</span>' : ''}
          ${s.fishingAllowed === 'no' ? '<span class="chip chip-red">釣り不可</span>' : ''}
        </div>
        ${s.access ? `<div class="list-row-sub">${esc(s.access)}</div>` : ''}
        ${s.memo ? `<div class="memo-text">${esc(s.memo)}</div>` : ''}
        <div class="row-actions">
          ${hasSpotGeo ? `<a class="mini-btn" href="https://www.google.com/maps?q=${s.latitude},${s.longitude}" target="_blank" rel="noopener">🗺️ 地図</a>` : ''}
          <button class="mini-btn" data-edit-spot="${s.id}">編集</button>
          <button class="mini-btn danger" data-del-spot="${s.id}">削除</button>
        </div>
      </div>`;
    }).join('');

  const tripsHtml = myTrips.length === 0
    ? `<div class="empty-state small"><p>まだ記録がありません</p></div>`
    : myTrips.map(t => `
      <a class="card list-row" href="#/trip/${t.id}">
        <div>
          <div class="list-row-title">${esc(fmtDateRange(t.startDate, t.endDate))}</div>
          <div class="list-row-sub">${t.siteNumber ? `サイト ${esc(t.siteNumber)}` : ''}</div>
        </div>
        <span>${starsText(t.rating)}</span>
      </a>`).join('');

  view.innerHTML = `
    <div class="page">
      ${mapHtml}
      <div class="card">
        ${cg.driveTimeMinutes ? `<div>🚗 自宅から <b>${esc(cg.driveTimeMinutes)}分</b></div>` : ''}
        ${cg.recommendedSites ? `<div class="memo-text">⛺ ${esc(cg.recommendedSites)}</div>` : ''}
        ${cg.notes ? `<div class="memo-text">📝 ${esc(cg.notes)}</div>` : ''}
      </div>
      ${fcfsHtml}
      <div class="row-actions">
        <a class="mini-btn" href="#/campground/${id}/edit">✏️ 編集</a>
      </div>
      <h2 class="section-title">水辺スポット</h2>
      ${spotsHtml}
      <button class="btn btn-secondary btn-block" data-add-spot>+ 水辺スポットを追加</button>
      <h2 class="section-title">過去のキャンプ</h2>
      ${tripsHtml}
      <a class="btn btn-primary btn-block" href="#/trip/new/${id}">+ ここでキャンプする</a>
    </div>`;

  view.querySelector('[data-add-spot]').onclick = () => openSpotForm(view, id, null);
  view.querySelectorAll('[data-edit-spot]').forEach(btn => {
    btn.onclick = () => {
      const spot = mySpots.find(s => s.id === btn.dataset.editSpot);
      openSpotForm(view, id, spot);
    };
  });
  view.querySelectorAll('[data-del-spot]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('この水辺スポットを削除しますか?')) return;
      await remove('waterspots', btn.dataset.delSpot);
      toast('削除しました');
      renderCampgroundDetail(view, id);
    };
  });
}

// ---- 水辺スポット追加・編集フォーム(モーダル的に差し替え) ----
function openSpotForm(view, campgroundId, spot) {
  const s = spot || { type: 'lake', fishingAllowed: 'unknown' };
  setHeader(spot ? '水辺スポットを編集' : '水辺スポットを追加', true);
  view.innerHTML = `
    <div class="page">
      <label class="field"><span>名前 *</span><input id="spName" value="${esc(s.name || '')}" placeholder="例: Rock Creek Lake"></label>
      <div class="field"><span>種類</span>${pillGroup('spType', ['lake', 'river', 'creek'].map(t => SPOT_TYPES[t]), SPOT_TYPES[s.type])}</div>
      <label class="field"><span>アクセス</span><input id="spAccess" value="${esc(s.access || '')}" placeholder="例: 車で6分"></label>
      <div class="field"><span>釣り</span>${pillGroup('spFishing', ['可', '不可', '不明'], { yes: '可', no: '不可', unknown: '不明' }[s.fishingAllowed])}</div>
      <div class="field-row">
        <label class="field"><span>緯度(任意)</span><input id="spLat" type="number" step="any" value="${esc(s.latitude ?? '')}"></label>
        <label class="field"><span>経度(任意)</span><input id="spLng" type="number" step="any" value="${esc(s.longitude ?? '')}"></label>
      </div>
      <label class="field"><span>メモ</span><textarea id="spMemo" rows="2" placeholder="例: 朝イチは岸釣り。餌はTom's Placeで調達">${esc(s.memo || '')}</textarea></label>
      <button class="btn btn-primary btn-block" id="spSave">保存</button>
      <button class="btn btn-secondary btn-block" id="spCancel">キャンセル</button>
    </div>`;

  const typeRev = { '湖': 'lake', '川': 'river', '小川': 'creek' };
  const fishRev = { '可': 'yes', '不可': 'no', '不明': 'unknown' };

  view.querySelector('#spSave').onclick = async () => {
    const name = view.querySelector('#spName').value.trim();
    if (!name) { toast('名前を入力してください'); return; }
    const typeLabel = view.querySelector('[data-pill-name="spType"] .pill.on')?.dataset.value;
    const fishLabel = view.querySelector('[data-pill-name="spFishing"] .pill.on')?.dataset.value;
    const lat = view.querySelector('#spLat').value;
    const lng = view.querySelector('#spLng').value;
    await put('waterspots', {
      id: s.id || uuid(),
      campgroundId,
      name,
      type: typeRev[typeLabel] || 'lake',
      access: view.querySelector('#spAccess').value.trim(),
      fishingAllowed: fishRev[fishLabel] || 'unknown',
      latitude: lat === '' ? null : Number(lat),
      longitude: lng === '' ? null : Number(lng),
      memo: view.querySelector('#spMemo').value.trim(),
    });
    toast('保存しました');
    renderCampgroundDetail(view, campgroundId);
  };
  view.querySelector('#spCancel').onclick = () => renderCampgroundDetail(view, campgroundId);
}

// ---- キャンプ場追加・編集フォーム ----
export async function renderCampgroundForm(view, id) {
  const cg = id ? await get('campgrounds', id) : null;
  if (id && !cg) { location.hash = '#/campgrounds'; return; }
  setHeader(cg ? 'キャンプ場を編集' : 'キャンプ場を追加', true);
  const fcfs = (cg && cg.fcfs) || {};

  view.innerHTML = `
    <div class="page">
      <label class="field"><span>キャンプ場名 *</span><input id="cgName" value="${esc(cg?.name || '')}" placeholder="例: Rock Creek Campground"></label>
      <div class="field-row">
        <label class="field"><span>緯度</span><input id="cgLat" type="number" step="any" value="${esc(cg?.latitude ?? '')}" placeholder="37.4567"></label>
        <label class="field"><span>経度</span><input id="cgLng" type="number" step="any" value="${esc(cg?.longitude ?? '')}" placeholder="-118.7431"></label>
      </div>
      <label class="field"><span>自宅からの所要時間(分)</span><input id="cgDrive" type="number" value="${esc(cg?.driveTimeMinutes ?? '')}" placeholder="90"></label>
      <label class="field"><span>おすすめサイトメモ</span><textarea id="cgSites" rows="2" placeholder="例: #12は川沿い最高">${esc(cg?.recommendedSites || '')}</textarea></label>
      <h2 class="section-title">FCFS(先着順)情報</h2>
      <div class="field"><span>FCFSサイト</span>${pillGroup('cgFcfs', ['あり', 'なし(全予約制)'], fcfs.hasFcfs ? 'あり' : (cg ? 'なし(全予約制)' : undefined))}</div>
      <div id="fcfsFields" class="${fcfs.hasFcfs ? '' : 'hidden'}">
        <div class="field-row">
          <label class="field"><span>サイト数</span><input id="cgFcfsCount" type="number" value="${esc(fcfs.count ?? '')}"></label>
          <label class="field"><span>サイト番号</span><input id="cgFcfsNums" value="${esc(fcfs.siteNumbers || '')}" placeholder="#1〜#8"></label>
        </div>
        <label class="field"><span>攻略メモ</span><textarea id="cgFcfsMemo" rows="2" placeholder="例: 金曜昼までに着けば取れる">${esc(fcfs.memo || '')}</textarea></label>
      </div>
      <label class="field"><span>次回への申し送り</span><textarea id="cgNotes" rows="2">${esc(cg?.notes || '')}</textarea></label>
      <button class="btn btn-primary btn-block" id="cgSave">保存</button>
      ${cg ? `<button class="btn btn-danger btn-block" id="cgDelete">このキャンプ場を削除</button>` : ''}
    </div>`;

  view.querySelector('[data-pill-name="cgFcfs"]').addEventListener('click', e => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    view.querySelector('#fcfsFields').classList.toggle('hidden', pill.dataset.value !== 'あり');
  });

  view.querySelector('#cgSave').onclick = async () => {
    const name = view.querySelector('#cgName').value.trim();
    if (!name) { toast('キャンプ場名を入力してください'); return; }
    const hasFcfs = view.querySelector('[data-pill-name="cgFcfs"] .pill.on')?.dataset.value === 'あり';
    const lat = view.querySelector('#cgLat').value;
    const lng = view.querySelector('#cgLng').value;
    const drive = view.querySelector('#cgDrive').value;
    const newId = cg?.id || uuid();
    await put('campgrounds', {
      id: newId,
      name,
      latitude: lat === '' ? null : Number(lat),
      longitude: lng === '' ? null : Number(lng),
      driveTimeMinutes: drive === '' ? null : Number(drive),
      recommendedSites: view.querySelector('#cgSites').value.trim(),
      fcfs: {
        hasFcfs,
        count: hasFcfs ? Number(view.querySelector('#cgFcfsCount').value) || null : null,
        siteNumbers: hasFcfs ? view.querySelector('#cgFcfsNums').value.trim() : '',
        memo: hasFcfs ? view.querySelector('#cgFcfsMemo').value.trim() : '',
      },
      notes: view.querySelector('#cgNotes').value.trim(),
    });
    toast('保存しました');
    location.hash = `#/campground/${newId}`;
  };

  const delBtn = view.querySelector('#cgDelete');
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm('このキャンプ場を削除しますか?\n(紐づくTripや水辺スポットは残りますが表示されなくなります)')) return;
      await remove('campgrounds', cg.id);
      toast('削除しました');
      location.hash = '#/campgrounds';
    };
  }
}
