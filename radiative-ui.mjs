import {radiativeModel} from './catalog-fit.mjs';
import {loadFullModel} from './model-full.mjs';
import {getLastMultiFit} from './multi-fit.mjs';
import {emission} from './radiation.mjs';

const ions = ['ce','pr','nd','pm','sm','eu','gd','tb','dy','ho','er','tm','yb'];
const symbol = key => key[0].toUpperCase() + key.slice(1) + '³⁺';
const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const decimal = (value, digits = 5) => Number(value.toPrecision(digits)).toString();
const cell = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
const label = level => `${level.label} · #${level.id} · ${level.energyCm1.toFixed(1)} cm⁻¹`;
const validFit = fit => Array.isArray(fit?.omega) && fit.omega.length === 3 &&
  fit.omega.every(value => Number.isFinite(value) && value >= 0) && Number.isFinite(fit.n) && fit.n > 0;
const primaryLabels = {nd:'⁴F3/2', eu:'⁵D0', sm:'⁴G5/2', gd:'⁶P7/2', tb:'⁵D4', dy:'⁴F9/2', ho:'⁵I7', er:'⁴I13/2', tm:'³F4'};

export function openRadiative({key, n, omega, modal, saveFile, onUse}) {
  const originalKey = key;
  const initialKey = ions.includes(key) ? key : 'er';
  modal('辐射跃迁库', `<div id="radiativeBrowser">
    <div class="form-pair">
      <label class="field">离子<select id="radIon">${ions.map(k=>`<option value="${k}" ${k===initialKey?'selected':''}>${symbol(k)}</option>`).join('')}</select></label>
      <label class="field">上能级范围<select id="radScope"><option value="optical">常用光学窗口 · ≤ 50,000 cm⁻¹</option><option value="full">完整 4fⁿ 组态</option></select></label>
    </div>
    <label class="field">发射上能级<select id="radUpper"></select></label>
    <label class="field">计算使用的样品参数<select id="radFit"></select></label>
    <p id="radNote" class="hint" aria-live="polite"></p>
    <div id="radBranches"></div><div id="radCredit" class="catalog-credit"></div>
    <div class="modal-actions">
      <button class="btn secondary" id="radExport">导出所列分支 CSV</button>
      <button class="btn primary" id="radUse">在工作台使用此通道组</button>
    </div></div>`, true);
  const root = document.getElementById('radiativeBrowser');
  const $ = s => root.querySelector(s);
  const ion = $('#radIon'), scope = $('#radScope'), upper = $('#radUpper'), fitSelect = $('#radFit');
  const note = $('#radNote'), branches = $('#radBranches'), credit = $('#radCredit');
  const use = $('#radUse'), download = $('#radExport');
  let catalog, cfg, result, available, request = 0;
  const datasetNames = {main:'工作台当前吸收谱拟合', multi:'多能级实验拟合结果'};

  function setParameterOptions() {
    available = {};
    if (ion.value === originalKey && validFit({omega,n})) available.main = {omega,n};
    const multi = getLastMultiFit(ion.value);
    if (validFit(multi)) available.multi = multi;
    const ids = Object.keys(available);
    fitSelect.innerHTML = '<option value="">仅查看矩阵元和真空磁偶极速率</option>' +
      ids.map(id=>`<option value="${id}">${datasetNames[id]}</option>`).join('');
    fitSelect.value = ids.length === 1 ? ids[0] : '';
  }

  function render() {
    const level = catalog?.levels[Number(upper.value)];
    if (!level || !level.id) return;
    const fit = available[fitSelect.value];
    cfg = {upper:label(level), upperId:level.id, j:level.J, ionKey:ion.value, complete:level.complete,
      source:catalog.source, url:catalog.datasetUrl, radialUrl:catalog.radialUrl, model:'AMELI 4fⁿ · ED + MD',
      channels:level.channels.map(c=>[label(catalog.levels[c.to]),c.lambdaNm,c.u2,c.u4,c.u6,c.mdVac])};
    result = fit ? emission(fit.omega,fit.n,cfg) : null;
    const params = fit ? `${datasetNames[fitSelect.value]} · Ω₂ / Ω₄ / Ω₆ = ${fit.omega.map(v=>decimal(v)).join(' / ')}（10⁻²⁰ cm²） · n = ${fit.n}。` :
      Object.keys(available).length ? '可选择上方的样品拟合结果计算辐射速率。' : '此离子尚无可用的样品 Ω 参数。';
    note.textContent = `${params} 上态 J = ${level.J}；列出全部 ${level.channels.length} 个低能级，含模型强度为零的通道。`;
    const extras = result ? '<th>A<sub>ED</sub> (s⁻¹)</th><th>A<sub>MD</sub> (s⁻¹)</th><th>β (%)</th>' : '';
    branches.innerHTML = `<div class="table-scroll catalog-scroll"><table><thead><tr><th>终态 · 编号</th><th>λ (nm)</th><th>|U⁽²⁾|²</th><th>|U⁽⁴⁾|²</th><th>|U⁽⁶⁾|²</th><th>A<sub>MD,0</sub> (s⁻¹)</th>${extras}</tr></thead><tbody>` +
      level.channels.map((c,i) => {
        const line = result?.lines[i], dest = catalog.levels[c.to];
        const fields = [c.lambdaNm,c.u2,c.u4,c.u6,c.mdVac];
        if (line) fields.push(line.ed,line.md,100*line.beta);
        return `<tr><td>${escape(dest.label)} · #${dest.id}</td>${fields.map(x=>`<td class="mono">${decimal(x)}</td>`).join('')}</tr>`;
      }).join('') + '</tbody></table></div>' +
      (result ? `<p class="hint">总辐射速率 ${decimal(result.total)} s⁻¹ · 辐射寿命 τ<sub>rad</sub> = ${decimal(result.ms)} ms</p>` :
        fit ? '<p class="hint">该模型与所选 Ω 的总辐射速率为零，分支比与有限辐射寿命未定义。</p>' : '');
    credit.innerHTML = `<p>${escape(catalog.note)}。参考能量为计算的多重态重心。谱项为占比最大的 LS 分量（本能级 ${(100*level.weight).toFixed(1)}%）。A<sub>MD,0</sub> 对应所列波长及真空，介质中乘以 n³。</p>` +
      (catalog.fullConfiguration ? `<p>${escape(catalog.caution)}</p>` : '') +
      `<p>数据由 Reinhard Caspary 的 AMELI 角矩阵和 YALIP 径向参数计算、整理。<a href="${escape(catalog.datasetUrl)}" target="_blank" rel="noopener">角矩阵数据</a> · <a href="${escape(catalog.radialUrl)}" target="_blank" rel="noopener">径向参数文献</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a></p>` +
      (fitSelect.value==='multi' && ion.value===originalKey ? '<p>采用通道组后，工作台会使用当前吸收谱的 Ω 与折射率重新计算。</p>' : '');
    use.hidden = ion.value !== originalKey || typeof onUse !== 'function';
    use.disabled = false;
    download.disabled = false;
  }

  async function load(keepLevel) {
    const token = ++request, selected = ion.value, prev = Number(upper.value);
    const full = scope.value==='full';
    catalog = cfg = result = null;
    use.disabled = download.disabled = upper.disabled = true;
    use.hidden = selected !== originalKey || typeof onUse !== 'function';
    upper.replaceChildren();
    branches.replaceChildren();
    credit.replaceChildren();
    note.textContent = full ? '正在读取该离子的完整 4fⁿ 组态…' : '';
    try {
      const value = full ? await loadFullModel(selected) : radiativeModel(selected);
      if (token !== request || !root.isConnected) return;
      if (!value?.levels?.[1]) throw new Error('该离子暂无可用的辐射跃迁数据。');
      catalog = value;
      upper.innerHTML = value.levels.slice(1).map(l=>`<option value="${l.id}">${escape(label(l))}</option>`).join('');
      const first = value.levels.find(l=>l.id && l.label===primaryLabels[selected]) || value.levels[1];
      upper.value = String(keepLevel && prev>0 && value.levels[prev] ? prev : first.id);
      upper.disabled = false;
      render();
    } catch (err) {
      if (token===request && root.isConnected) note.textContent = `读取失败。可切换至常用光学窗口，或重新选择完整组态。 ${err.message}`;
    }
  }

  download.onclick = () => {
    if (!catalog || !cfg) return;
    const fit = available[fitSelect.value];
    const rows = [['离子',symbol(ion.value)],['上能级',cfg.upper],['Ju',cfg.j],['模型',cfg.source],['径向参数',catalog.note,catalog.radialUrl],
      ['数据出处',catalog.datasetUrl],['数据作者','Reinhard Caspary (AMELI)'],['衍生数据许可','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'],
      ['范围',scope.value==='full'?'完整 4fⁿ 组态':'至 50,000 cm^-1'],['拟合来源',datasetNames[fitSelect.value]||'未选用']];
    if (fit) rows.push(['n',fit.n],['Ω2, Ω4, Ω6 (10^-20 cm^2)',...fit.omega]);
    rows.push(['终态（含编号和重心）','λ (nm)','|U2|²','|U4|²','|U6|²','A_MD,0 (s^-1)','A_ED (s^-1)','A_MD (s^-1)','A_total (s^-1)','β']);
    cfg.channels.forEach((c,i)=>{const line=result?.lines[i];rows.push([...c,line?.ed,line?.md,line?.a,line?.beta]);});
    if (result) rows.push(['总辐射速率 (s^-1)',result.total],['辐射寿命 (ms)',result.ms]);
    saveFile(`${ion.value}_level_${cfg.upperId}_radiative.csv`,rows.map(r=>r.map(cell).join(',')).join('\r\n'));
  };
  use.onclick = () => { if (ion.value===originalKey && cfg && onUse) onUse(cfg); };
  upper.onchange = fitSelect.onchange = render;
  scope.onchange = () => load(true);
  ion.onchange = () => {setParameterOptions();load(false);};
  setParameterOptions();
  load(false);
}
