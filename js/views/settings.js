import { getAll, put, remove, uuid, exportAll, importAll } from '../db.js';
import { esc, setHeader, toast, pillGroup } from '../ui.js';
import { GEAR_CATEGORIES } from './gear.js';

const catLabel = key => GEAR_CATEGORIES.find(c => c.key === key)?.label || key || '';

// ---- 設定: ギアマスタ管理 + JSONエクスポート/インポート ----
export async function renderSettings(view) {
  setHeader('設定', false);
  const gear = await getAll('gear');
  const active = gear.filter(g => g.active !== false);
  const retired = gear.filter(g => g.active === false);

  const gearRow = g => `
    <div class="list-row card slim">
      <div>${esc(g.name)} <span class="chip">${esc(catLabel(g.category))}</span></div>
      <div class="row-actions">
        <button class="mini-btn" data-toggle-gear="${g.id}">${g.active === false ? '戻す' : '外す'}</button>
        <button class="mini-btn danger" data-del-gear="${g.id}">削除</button>
      </div>
    </div>`;

  view.innerHTML = `
    <div class="page">
      <h2 class="section-title">🎒 ギアマスタ</h2>
      <div class="add-form card">
        <label class="field"><span>アイテム名</span><input id="gearName" placeholder="例: 2ルームテント"></label>
        <div class="field"><span>カテゴリ</span>${pillGroup('gearCat', GEAR_CATEGORIES.map(c => c.label), GEAR_CATEGORIES[0].label)}</div>
        <button class="btn btn-primary btn-block" id="gearAdd">+ ギアを追加</button>
      </div>
      ${active.map(gearRow).join('')}
      ${retired.length > 0 ? `
        <details class="sub-details"><summary>持ち物から外したギア (${retired.length})</summary>
        ${retired.map(gearRow).join('')}
        </details>` : ''}

      <h2 class="section-title">💾 バックアップ</h2>
      <div class="card">
        <p class="hint">全データ(キャンプ場・記録・ギア・買い物リスト)を JSON ファイルで保存・復元します。機種変更前に必ずエクスポートしてください。</p>
        <button class="btn btn-secondary btn-block" id="exportBtn">⬇️ エクスポート(JSON保存)</button>
        <button class="btn btn-secondary btn-block" id="importBtn">⬆️ インポート(JSON読込)</button>
        <input type="file" id="importFile" accept=".json,application/json" class="hidden">
      </div>
      <div class="hint center">Camp Log v1</div>
    </div>`;

  // ギア追加
  view.querySelector('#gearAdd').onclick = async () => {
    const name = view.querySelector('#gearName').value.trim();
    if (!name) { toast('アイテム名を入力してください'); return; }
    const label = view.querySelector('[data-pill-name="gearCat"] .pill.on')?.dataset.value;
    const category = GEAR_CATEGORIES.find(c => c.label === label)?.key || 'other';
    await put('gear', { id: uuid(), name, category, active: true });
    toast('追加しました');
    renderSettings(view);
  };

  // ギア 外す/戻す・削除
  view.querySelectorAll('[data-toggle-gear]').forEach(btn => {
    btn.onclick = async () => {
      const g = gear.find(x => x.id === btn.dataset.toggleGear);
      g.active = g.active === false;
      await put('gear', g);
      renderSettings(view);
    };
  });
  view.querySelectorAll('[data-del-gear]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('このギアを完全に削除しますか?\n(過去の使用記録との紐づけも失われます)')) return;
      await remove('gear', btn.dataset.delGear);
      toast('削除しました');
      renderSettings(view);
    };
  });

  // エクスポート
  view.querySelector('#exportBtn').onclick = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `camp-log-backup-${data.exportedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('エクスポートしました');
  };

  // インポート
  const fileInput = view.querySelector('#importFile');
  view.querySelector('#importBtn').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'camp-log') { toast('Camp Log のバックアップではありません'); return; }
      if (!confirm('現在のデータをすべて置き換えます。よろしいですか?')) return;
      await importAll(data);
      toast('インポートしました');
      renderSettings(view);
    } catch (e) {
      toast('読み込みに失敗しました');
    }
    fileInput.value = '';
  };
}
