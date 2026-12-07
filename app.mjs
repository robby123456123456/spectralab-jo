import {ions,defaults,copyBands,parseSpectrum,fit,demo,factor} from './engine.mjs';
import {createPlot} from './plot.mjs';
import {catalogs,catalogSources,getCatalog,catalogBand,mergeBands,mediumMD} from './catalog-fit.mjs';
import {sourceLink,listedBands,exclusionSummary,candidateFields,connectPicker} from './catalog-ui.mjs';
import {emission,radiationPreset} from './radiation.mjs';
import {openMultiFit} from './multi-fit-ui.mjs';
import {openRadiative} from './radiative-ui.mjs';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const paths={
  layout:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 10h18M10 10v11"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  book:'<path d="M12 6c-2-2-6-2-9-1v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1Zm0 0v14"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.1 1.9c-1 .8-1.6 1-1.6 3M12 17h.01"/>',
  flask:'<path d="M9 3h6m-5 0v6L4 18a2 2 0 0 0 1.7 3h12.6a2 2 0 0 0 1.7-3l-6-9V3M7 15h10"/>',
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  wave:'<path d="M2 14h4l3-7 3 13 4-17 3 11h3"/>',
  tag:'<path d="m3 4 8-.3 9.5 9.5-7.3 7.3L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  shrink:'<path d="M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  sliders:'<path d="M3 7h7m4 0h7M3 17h11m4 0h3"/><circle cx="12" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
  settings:'<path d="m9 3-.6 2.4-2 .9-2.3-.7-2 3.4 1.7 1.8v2.4l-1.7 1.7 2 3.5 2.3-.7 2 .9.6 2.4h4l.7-2.4 2-.9 2.3.7 2-3.5-1.7-1.7v-2.4L21 9l-2-3.4-2.3.7-2-.9L14 3z"/><circle cx="11.6" cy="12" r="3.2"/>',
  fit:'<path d="M3 3v17h18M6 15l4-5 4 2 6-8"/>',
  play:'<path d="m7 4 13 8-13 8z" fill="currentColor" stroke-width="0"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/>',
  edit:'<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15z"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  rms:'<path d="M2 12h4l2-6 3 12 3-15 3 16 2-7h3"/>'
};

function icon(name){
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${paths[name]||''}</svg>`;
}

function icons(){
  for(const node of $$('[data-icon]'))node.outerHTML=icon(node.dataset.icon);
}
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(x,d=3)=>Number.isFinite(x)?x.toFixed(d):'—';
const state={
  points:demo(),
  ion:'er',
  bands:presetBands('er'),
  options:{...defaults},
  filename:'Er3_absorption_demo.csv',
  isDemo:true,
  axis:'nm',
  labels:true,
  result:null,
  msg:'',
  draft:false
};
state.emission=radiationPreset('er');
const plot=createPlot(()=>state);
let timer;

function toast(msg){
  clearTimeout(timer);
  $('#toast').textContent=msg;
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,3300);
}

function modal(title,html,wide=false){
  const box=$('#modal');
  if(box.open)box.close();
  $('#modalTitle').textContent=title;
  $('#modalContent').innerHTML=html;
  box.classList.toggle('wide',wide);
  box.showModal();
  icons();
}

function close(){
  if($('#modal').open)$('#modal').close();
}
$('#modal .close').onclick=close;
$('#modal').addEventListener('click',e=>{
  if(e.target===$('#modal')){
    const b=e.target.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
  }
});

function go(page){
  if(!['work','ref','theory'].includes(page))page='work';
  for(const p of ['work','ref','theory'])$('#'+p+'Page').hidden=p!==page;
  for(const b of $$('.nav-item')){
    b.classList.toggle('on',b.dataset.page===page);
    if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  if(page==='work')plot.draw();
  if(page==='ref')renderRef();
  window.scrollTo(0,0);
}
document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-page]');
  if(nav){
    location.hash=nav.dataset.page;
    go(nav.dataset.page);
  }
});
window.addEventListener('hashchange',()=>go(location.hash.slice(1)));

function readOpt(){
  state.options={...state.options,n:$('#n').valueAsNumber,l:$('#l').valueAsNumber,c:$('#c').valueAsNumber};
}

function ionOptions(selected, includeCustom = true){
  return Object.entries(ions)
    .filter(([key])=>includeCustom || key!=='custom')
    .map(([key, ion])=>`<option value="${key}" ${key===selected?'selected':''}>${esc(ion.full)}</option>`)
    .join('');
}
function presetBands(key){
  const records=copyBands(key),ion=ions[key];
  for(const row of records){
    row.source??=ion.source;
    row.url??=ion.url;
  }
  return records;
}

function setForm(){
  for(const k of ['n','l','c']){
    const v=state.options[k],f=num(v,k==='c'?3:2);
    $('#'+k).value=Number.isFinite(v)?(Number(f)===v?f:String(v)):'';
  }
  $('#ion').value=state.ion;
}

function calc(showToast=false){
  readOpt();
  state.draft=false;
  try{
    if(!state.points.length)throw Error('请先导入 '+ions[state.ion].name+' 的实测吸收光谱。');
    const unconfirmed=state.bands.find(b=>b.enabled && b.mdRequired && !b.mdConfirmed);
    if(unconfirmed)throw Error(unconfirmed.label+' 的磁偶极贡献待核对。请在编辑跃迁中填写 fMD 或取消该吸收带。');
    state.result=fit(state.points,state.bands,state.options);
    const r=state.result;
    state.msg=r.omega.some(x=>x<0)?'拟合得到负强度参量，请核对基线、样品参数及跃迁归属。':r.count===3?'仅使用 3 条跃迁，拟合剩余自由度为 0。建议加入更多独立吸收带检验拟合。':state.isDemo?'':'按当前参考区间完成初步拟合，请根据实测峰形复核跃迁归属和积分边界。';
    if(showToast)toast('拟合已完成');
  }catch(e){
    state.result=null;
    state.msg=e.message;
  }
  render();
}

function dirty(){
  state.result=null;
  state.draft=true;
  state.msg='参数已修改。点击「计算 J–O 参量」更新结果。';
  render();
}

function readout(){
  const p=state.points;
  $('#spectrum').classList.toggle('no-spectrum',!p.length);
  $('#spectrumEmpty').hidden=!!p.length;
  $('#openCatalog').hidden=!catalogs[state.ion];
  $('#exampleBtn').disabled=state.ion!=='custom'&&!ions[state.ion].bands.length;
  $('#calc').disabled=!p.length;
  $('#fileName').textContent=state.filename;
  $('#pointCount').textContent=`${p.length.toLocaleString('en-US')} 个采样点`;
  $('#spanText').textContent=p.length?`${+p[0][0].toFixed(1)}–${+p.at(-1)[0].toFixed(1)} nm`:'';
  $('#demoTag').hidden=!state.isDemo || !p.length;
}

function spark(idx,r,color){
  if(!r)return '';
  const rows=r.rows.filter(b=>b.enabled).sort((a,b)=>a.nm-b.nm);
  const vals=rows.map(b=>idx===3?b.resid:b.u[idx]*r.omega[idx]*factor(state.options.n,state.options.j,b.nm)*1e6),peak=Math.max(1e-12,...vals.map(Math.abs));
  const title=idx===3?'各跃迁的拟合残差':'各跃迁的该阶振子强度贡献';
  let bars='';
  if(idx===3){
    vals.forEach((v,i)=>{
      const y=15-12*v/peak;
      bars+=`<line x1="${i*74/(vals.length-1)+2}" x2="${i*74/(vals.length-1)+2}" y1="15" y2="${y}" stroke="${color}" stroke-width="3"/>`;
    });
    bars+=`<path d="M0 15h80" stroke="${color}" opacity=".45"/>`;
  }else{
    const a=rows[0].nm,b=rows.at(-1).nm;
    const coords=rows.map((v,i)=>`${4+70*(v.nm-a)/(b-a)},${28-24*Math.abs(vals[i])/peak}`);
    const p=`M0,29 L${coords.join(' L')} L78,29`;
    bars=`<path d="${p}Z" fill="${color}" opacity=".1"/><path d="${p}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>`;
  }
  return `<svg class="spark" viewBox="0 0 80 32" role="img" aria-label="${title}"><title>${title}</title>${bars}</svg>`;
}

function render(){
  const r=state.result;
  renderEmission();
  readout();
  plot.draw();
  $('#notice').hidden=!state.msg;
  $('#notice').textContent=state.msg;
  $('#export').disabled=!r;
  $('#status').classList.toggle('pending',!r||r.omega.some(x=>x<0));
  $('#status').innerHTML=r?(r.omega.some(x=>x<0)?icon('clock')+'需复核':icon('check')+'拟合完成'):icon('clock')+(state.draft?'待计算':'待检查');
  const cards=[['Ω₂','二阶强度参量','#de6b32','#fff0e5'],['Ω₄','四阶强度参量','#5b7fa7','#eaf1fa'],['Ω₆','六阶强度参量','#5b9588','#e7f4ee'],[icon('rms'),'均方根误差','#8674aa','#f2edf8']];
  $('#metrics').innerHTML=cards.map(([sym,l,color,wash],i)=>`<article class="metric" style="--accent:${color};--wash:${wash}"><div class="metric-head"><span class="metric-symbol">${sym}</span><label>${l}</label></div><div class="metric-value">${num(r?(i<3?r.omega[i]:r.rms):null,i===3?4:3)}</div><div class="metric-unit">${i===3?'RMS · ×10⁻⁶':'×10⁻²⁰ cm²'}</div>${spark(i,r,color)}</article>`).join('');
  const rows=r?r.rows:state.bands;
  $('#bandCount').textContent=`${state.bands.filter(b=>b.enabled).length} / ${rows.length}`;
  $('#bandRows').innerHTML=rows.map((b,i)=>`<tr class="${b.enabled?'':'off-row'}"><td><input type="checkbox" aria-label="参与拟合 ${esc(b.label)}" data-band="${i}" ${b.enabled?'checked':''}></td><td>${esc(ions[state.ion].ground)} → ${esc(b.label)}</td><td class="mono">${b.lo}–${b.hi}</td><td class="mono">${num(b.nm,1)}</td><td class="mono">${num(b.exp)}</td><td class="mono">${num(b.calc)}</td><td class="mono">${Number.isFinite(b.resid)&&b.resid>0?'+':''}${num(b.resid)}</td></tr>`).join('')||'<tr><td colspan="7">请在「编辑跃迁」中添加跃迁和对应矩阵元。</td></tr>';
  $('#detailsFoot').innerHTML=`<span>基态 J = <b>${state.options.j}</b></span><span>拟合自由度 <b>${r?r.count-3:'—'}</b></span><span>决定系数 R² <b>${num(r?.r2,5)}</b></span><span>品质因子 Ω₄/Ω₆ <b>${num(r?.quality)}</b></span>`;
}

function applyIon(key){
  state.ion=key;
  state.emission=radiationPreset(key);
  state.bands=presetBands(key);
  state.options.j=ions[key].j;
  if(key!=='custom')$('#refIon').value=key;
  for(const b of state.bands)b.enabled=covered(b,state.points) && (!b.mdRequired||b.mdConfirmed);
}
function covered(b,points){
  return points.length>0 && b.lo>=points[0][0] && b.hi<=points.at(-1)[0];
}
$('#ion').onchange=()=>{
  const key=$('#ion').value;
  if(state.isDemo && key!=='custom'){
    state.points=ions[key].bands.length?demo(key):[];
    state.filename=state.points.length?sampleFilename(key):'';
    plot.reset();
  }
  applyIon(key);
  dirty();
  if(!state.points.length)calc();
  if(state.ion==='custom')editBands();
};
$('#bandRows').onchange=e=>{
  if(e.target.dataset.band!==undefined){
    state.bands[+e.target.dataset.band].enabled=e.target.checked;
    calc();
  }
};
for(const k of ['n','l','c'])$('#'+k).oninput=()=>{
  readOpt();
  dirty();
};
$('#calc').onclick=()=>calc(true);
$('#labelToggle').onclick=()=>{
  state.labels=!state.labels;
  $('#labelToggle').setAttribute('aria-pressed',state.labels);
  plot.draw();
};
for(const b of $$('[data-axis]'))b.onclick=()=>{
  state.axis=b.dataset.axis;
  for(const t of $$('[data-axis]'))t.classList.toggle('sel',t===b);
  plot.reset();
};

function expand(on){
  $('#spectrum').classList.toggle('expanded-chart',on);
  document.body.classList.toggle('no-scroll',on);
  $('#expand').innerHTML=icon(on?'shrink':'expand');
  $('#expand').title=on?'收起光谱':'展开光谱';
  $('#expand').setAttribute('aria-label',$('#expand').title);
  plot.draw();
}
$('#expand').onclick=()=>expand(!$('#spectrum').classList.contains('expanded-chart'));
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('#spectrum').classList.contains('expanded-chart'))expand(false);
});

function saveFile(name,content,mime='text/csv;charset=utf-8'){
  const url=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:mime})),a=document.createElement('a');
  a.href=url;
  a.download=name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function csvCell(v){
  if(typeof v==='number')return Number.isFinite(v)?v:'';
  let s=String(v??'');
  if(/^[=+@\-\t\r]/.test(s))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
$('#export').onclick=()=>{
  const r=state.result;
  if(!r)return;
  const o=state.options,rows=[
    ['SpectraLab Judd–Ofelt 拟合报告'],
    ['源文件',state.filename],
    ['数据类型',state.isDemo?'合成演示光谱':'导入数据'],
    ['稀土离子',ions[state.ion].name],
    ['折射率 n',o.n],
    ['光程 cm',o.l],
    ['浓度 mol/L',o.c],
    ['初态 J',o.j],
    ['基线',o.baseline==='linear'?'波数域端点连线':'无'],
    ['拟合方法','无权重无约束最小二乘'],
    ['实验积分','波数域梯形积分'],
    ['矩阵元参考',ions[state.ion].url||'用户提供'],
    ['示例或参考矩阵元可由使用者编辑'],
    ['参量','数值','单位'],
    ...r.omega.map((v,i)=>['Ω'+[2,4,6][i],v,'10^-20 cm^2']),
    ['RMS',r.rms,'10^-6'],
    ['R²',r.r2],
    ['Ω4/Ω6',r.quality],
    ['拟合跃迁数',r.count],
    ['拟合自由度',r.count-3],
    [],
    ['参与拟合','终态','区间下限 nm','区间上限 nm','重心波长 nm','|U2|²','|U4|²','|U6|²','fMD (10^-6)','吸光度积分 (cm^-1)','fexp (10^-6)','fcal (10^-6)','残差 (10^-6)','S (10^-20 cm^2)','矩阵元参考','来源链接','组成分量（编号、能级、波长 nm、矩阵元平方）','矩阵元修改','磁偶极状态'],
    ...r.rows.map(b=>[b.enabled?'是':'否',b.label,b.lo,b.hi,b.nm,...b.u,b.mdRequired&&!b.mdConfirmed?'':b.md,b.area,b.exp,b.calc,b.resid,b.strength,b.source||'用户输入',b.url||'',b.components?JSON.stringify(b.components):'',b.userEdited?'用户已修改':'',b.mdRequired?(b.mdConfirmed?'用户已核对':'待核对'):'按本行设置'])
  ];
  appendEmissionReport(rows);
  saveFile(state.filename.replace(/\.[^.]+$/,'')+'_JO_results.csv',rows.map(row=>row.map(csvCell).join(',')).join('\r\n'));
  toast('CSV 结果已导出');
};

function sampleFilename(key){
  return key[0].toUpperCase()+key.slice(1)+'3_absorption_demo.csv';
}

function sampleReset(key,points){
  state.points=points;
  state.options={...defaults};
  applyIon(key);
  state.isDemo=true;
  state.filename=sampleFilename(key);
  setForm();
  plot.reset();
  calc();
  toast(`已载入 ${ions[key].name} 合成示例`);
}
$('#exampleBtn').onclick=()=>{
  const key=state.ion==='custom'?'er':state.ion, ion=ions[key], points=demo(key);
  modal('载入示例光谱',`<div class="guide"><h3>${ion.name} 吸收光谱</h3><p>此示例为合成数据，覆盖 ${points[0][0]}–${points.at(-1)[0]} nm，含 ${points.length.toLocaleString('en-US')} 个采样点及 ${ion.bands.length} 条参考跃迁。载入后将使用示例的样品参数和积分区间。</p></div><div class="modal-actions"><button class="btn secondary" id="sampleDownload">下载示例 CSV</button><button class="btn primary" id="loadSample">载入示例</button></div>`);
  $('#sampleDownload').onclick=()=>downloadSample(key,points);
  $('#loadSample').onclick=()=>{
    close();
    sampleReset(key,points);
  };
};

function downloadSample(key,points=demo(key)){
  saveFile(sampleFilename(key),'wavelength_nm,absorbance\r\n'+points.map(([x,y])=>x+','+y.toFixed(8)).join('\r\n'));
}

function showError(s){
  const target=$('#modalError');
  target.textContent=s;
  target.hidden=!s;
}

function importModal(){
  readOpt();
  modal('导入吸收光谱',`<input hidden type="file" id="file" accept=".csv,.txt,.tsv,.dat,text/plain,text/csv"><button class="drop" id="drop">${icon('upload')}<strong id="dropTitle">点击选择或拖入光谱文件</strong><small id="dropInfo">CSV、TXT、TSV 或 DAT · 最大 5 MB</small></button><p class="hint">文件应包含两列数值，可用逗号、制表符或空格分隔。支持一行表头。 <button class="link" id="template">下载示例</button></p><div class="form-pair"><label class="field">第一列 · 横坐标<select id="xUnit"><option value="nm">波长（nm）</option><option value="wn">波数（cm⁻¹）</option></select></label><label class="field">第二列 · 光谱量<select id="yUnit"><option value="A">吸光度（Abs.）</option><option value="T">透过率（%）</option></select></label></div><label class="field">稀土离子<select id="importIon">${ionOptions(state.ion)}</select></label><p class="hint">请核对本次测量的样品参数。导入后按参考跃迁区间积分。</p><div class="modal-grid3">${[['n','折射率 n'],['l','光程 (cm)'],['c','浓度 (mol/L)']].map(([k,s])=>`<label class="field">${s}<span class="input-wrap"><input id="imp_${k}" type="number" min="0" step="any" value="${Number.isFinite(state.options[k])?state.options[k]:''}"></span></label>`).join('')}</div><div class="err" hidden id="modalError" role="alert"></div><div class="modal-actions"><button class="btn secondary" id="cancelImport">取消</button><button class="btn primary" id="doImport">导入并计算</button></div>`);
  let selected=null;
  const file=$('#file'),drop=$('#drop');
  function choose(f){
    if(!f)return;
    if(f.size>5*1024*1024){
      showError('文件超过 5 MB，请减少采样点或导出所需波段。');
      return;
    }
    selected=f;
    $('#dropTitle').textContent=f.name;
    $('#dropInfo').textContent=`${(f.size/1024).toFixed(1)} KB · 点击可重新选择`;
    showError('');
  }
  file.onchange=()=>choose(file.files[0]);
  drop.onclick=()=>file.click();
  drop.ondragover=e=>{
    e.preventDefault();
    drop.classList.add('over');
  };
  drop.ondragleave=()=>drop.classList.remove('over');
  drop.ondrop=e=>{
    e.preventDefault();
    drop.classList.remove('over');
    choose(e.dataTransfer.files[0]);
  };
  $('#template').onclick=()=>{
    const key=$('#importIon').value;
    if(ions[key].bands.length)downloadSample(key);
    else saveFile('spectrum_template.csv','wavelength_nm,absorbance\r\n');
  };
  $('#cancelImport').onclick=close;
  $('#doImport').onclick=async()=>{
    const btn=$('#doImport');
    try{
      if(!selected)throw Error('请先选择光谱文件。');
      const opt=Object.fromEntries(['n','l','c'].map(k=>[k,$('#imp_'+k).valueAsNumber]));
      if(!Object.values(opt).every(v=>Number.isFinite(v)&&v>0))throw Error('折射率、光程和浓度必须为正数。');
      btn.disabled=true;
      const ion=$('#importIon').value,x=$('#xUnit').value,y=$('#yUnit').value,f=selected;
      const points=parseSpectrum(await f.text(),x,y);
      if(!$('#modal').open||!btn.isConnected)return;
      state.points=points;
      state.filename=f.name;
      state.isDemo=false;
      state.options={...state.options,...opt};
      if(ion!==state.ion)applyIon(ion);
      else for(const b of state.bands)b.enabled=covered(b,points) && (!b.mdRequired||b.mdConfirmed) && (!b.components||b.enabled);
      setForm();
      plot.reset();
      close();
      calc();
      toast(`已导入 ${points.length.toLocaleString('en-US')} 个采样点`);
      if(!state.bands.length)editBands(!!catalogs[state.ion]);
    }catch(e){
      if(btn.isConnected)showError(e.message);
    }finally{
      btn.disabled=false;
    }
  };
}
$('#importBtn').onclick=importModal;
$('#importEmpty').onclick=importModal;

function sourceOptions(key){
  return catalogSources(key).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
}
function editBands(openPicker=false){
  const draft=structuredClone(state.bands);
  modal('编辑跃迁与积分区间',`<p class="hint">区间以 nm 填写。矩阵列为约化矩阵元平方。磁偶极项 f<sub>MD</sub> 采用已含介质修正的振子强度，以 10⁻⁶ 为单位。</p><div class="form-pair"><label class="field">初态总角动量 J<span class="input-wrap"><input id="jInput" type="number" step="0.5" min="0" value="${state.options.j}"></span></label></div><div class="table-scroll"><table class="edit-table"><thead><tr><th>选择</th><th>终态能级</th><th>起点 nm</th><th>终点 nm</th><th>|U⁽²⁾|²</th><th>|U⁽⁴⁾|²</th><th>|U⁽⁶⁾|²</th><th>f<sub>MD</sub></th><th></th></tr></thead><tbody id="editRows"></tbody></table></div><div class="edit-actions"><button class="btn secondary small" id="addBand">＋ 添加跃迁</button></div><div class="err" hidden id="modalError" role="alert"></div><div class="modal-actions"><button class="btn secondary" id="cancelEdit">取消</button><button class="btn primary" id="saveBands">保存并拟合</button></div>`,true);
  const originals=new Map();
  let redrawPicker=()=>{};
  if(catalogs[state.ion]){
    const section=document.createElement('details');
    section.className='catalog-panel';
    section.open=openPicker===true;
    section.innerHTML=`<summary>从跃迁库选择</summary><label class="field catalog-source">矩阵元来源<select id="pickerSource">${sourceOptions(state.ion)}</select></label>${candidateFields()}<div class="catalog-credit" id="pickerCredit"></div>`;
    $('#modalContent').prepend(section);
    const bind=()=>{
      const sourceId=$('#pickerSource').value,cat=getCatalog(state.ion,sourceId);
      $('#pickerCredit').innerHTML=sourceLink(cat);
      redrawPicker=connectPicker(cat,state.points,()=>[...originals.values()],(records,grouped)=>{
        try{
          const rows=records.map(v=>catalogBand(state.ion,v.id,state.points,sourceId,state.options.n));
          const list=grouped?[mergeBands(rows)]:rows;
          for(const b of list)row(b);
          showError('');
          toast(`已加入 ${list.length} 个积分区间，请核对区间和磁偶极项，再勾选参与拟合。`);
          return true;
        }catch(err){showError(err.message);return false;}
      });
    };
    $('#pickerSource').onchange=bind;
    bind();
  }
  function row(b){
    const tr=document.createElement('tr');
    originals.set(tr,b);
    tr.innerHTML=`<td><input data-key="enabled" aria-label="参与拟合" type="checkbox" ${b.enabled?'checked':''}></td><td><input aria-label="终态能级" data-key="label" class="edit-name" value="${esc(b.label)}" maxlength="80"></td>`+[['lo',b.lo,'起点'],['hi',b.hi,'终点'],['u2',b.u[0],'二阶矩阵元平方'],['u4',b.u[1],'四阶矩阵元平方'],['u6',b.u[2],'六阶矩阵元平方'],['md',b.md,'磁偶极项']].map(([k,v,name])=>`<td><input aria-label="${name}" type="number" step="any" data-key="${k}" value="${v??''}"></td>`).join('')+`<td><button class="del" title="删除此行" aria-label="删除此行">${icon('x')}</button></td>`;
    const mdInput=tr.querySelector('[data-key="md"]');
    const mediumTerm=mediumMD(b,state.options.n);
    if(Number.isFinite(mediumTerm))mdInput.value=mediumTerm;
    if(b.mdRequired&&!b.mdConfirmed){mdInput.value='';mdInput.placeholder='待核对';mdInput.title='填写介质中的 fMD。若可忽略，请明确输入 0。';}
    if(b.components?.length>1){
      for(const k of ['u2','u4','u6'])tr.querySelector(`[data-key="${k}"]`).readOnly=true;
    }
    if(b.source){
      const note=document.createElement('small');
      note.className='source-note';
      note.textContent=b.components?.length>1?`${b.components.length} 个分量 · ${b.source}`:b.source;
      note.title=b.source;
      tr.children[1].append(note);
    }
    tr.querySelector('.del').onclick=()=>{tr.remove();originals.delete(tr);redrawPicker();};
    $('#editRows').append(tr);
  }
  draft.forEach(row);
  redrawPicker();
  $('#addBand').onclick=()=>{
    row({label:'',lo:'',hi:'',u:['','',''],md:0,enabled:true});
    $('#editRows tr:last-child .edit-name').focus();
  };
  $('#cancelEdit').onclick=close;
  $('#saveBands').onclick=()=>{
    try{
      const j=$('#jInput').valueAsNumber;
      if(!Number.isFinite(j)||j<0||!Number.isInteger(2*j))throw Error('J 必须为非负整数或半整数。');
      const bands=$$('#editRows tr').map((tr,i)=>{
        const field=k=>tr.querySelector(`[data-key="${k}"]`),val=k=>field(k).valueAsNumber;
        const label=field('label').value.trim(),lo=val('lo'),hi=val('hi'),u=['u2','u4','u6'].map(val),md=val('md');
        const b=originals.get(tr),enabled=field('enabled').checked;
        const mdMissing=b.mdRequired && field('md').value==='';
        if(enabled && mdMissing)throw Error(`第 ${i+1} 行的磁偶极项待核对。请填写介质 fMD，若可忽略可输入 0。`);
        if(!label||![lo,hi,...u].every(Number.isFinite)||lo<=0||hi<=lo||(!mdMissing&&!Number.isFinite(md))||md<0||u.some(x=>x<0))throw Error(`第 ${i+1} 行有误。请填写终态、正向波长区间与非负矩阵元和磁偶极项。`);
        const edited=label!==b.label||u.some((v,k)=>v!==b.u[k]);
        const changedMD=Number.isFinite(md) && md!==mediumMD(b,state.options.n);
        return {...b,label,lo,hi,center:b.center??(lo+hi)/2,u,md:mdMissing?null:md,mdConfirmed:b.mdRequired?!mdMissing:b.mdConfirmed,enabled,userEdited:b.userEdited||edited,source:b.source||'用户输入',...(changedMD?{md0:null,mdReferenceNm:null,mdOverride:true}:{})};
      });
      state.options.j=j;
      state.bands=bands;
      close();
      calc(true);
    }catch(e){
      showError(e.message);
    }
  };
}
$('#editBands').onclick=()=>editBands();
$('#openCatalog').onclick=()=>editBands(true);
$('#fitOptions').onclick=()=>{
  modal('拟合设置',`<label class="field">积分基线<select id="baseMode"><option value="linear">各吸收带两端连线（波数域）</option><option value="none">不扣除基线（已校正光谱）</option></select></label><p class="hint">选区须覆盖完整吸收带。对磁偶极贡献显著的跃迁，请在「编辑跃迁」中填写 f<sub>MD</sub>。</p><div class="modal-actions"><button class="btn secondary" id="cancelOptions">取消</button><button class="btn primary" id="saveOptions">应用并计算</button></div>`);
  $('#baseMode').value=state.options.baseline;
  $('#cancelOptions').onclick=close;
  $('#saveOptions').onclick=()=>{
    state.options.baseline=$('#baseMode').value;
    close();
    calc(true);
  };
};

function renderRef(){
  const key=$('#refIon').value,sources=$('#refSource');
  if(sources.dataset.ion!==key){sources.innerHTML=sourceOptions(key);sources.dataset.ion=key;}
  const cat=getCatalog(key,sources.value),q=$('#refSearch'),range=$('#refRange');
  range.disabled=!state.points.length;
  if(range.disabled)range.checked=false;
  const list=listedBands(cat,q.value,range.checked,state.points);
  $('#catalogCoverage').textContent=`${Object.keys(catalogs).length} 种三价镧系离子的基态吸收跃迁。参考波长用于寻找谱带，积分边界以实测峰形为准。`;
  const info=`<div class="ref-foot"><strong>${esc(ions[key].name)} · 显示 ${list.length} / ${cat.bands.length} 条基态跃迁</strong><br>${sourceLink(cat)}${exclusionSummary(cat)}</div>`;
  $('#refTable').innerHTML=info+`<div class="table-scroll"><table><thead><tr><th>基态 → 终态</th><th>参考波长 (nm)</th><th>|U⁽²⁾|²</th><th>|U⁽⁴⁾|²</th><th>|U⁽⁶⁾|²</th></tr></thead><tbody>${list.map(b=>`<tr><td>${esc(cat.ground)} → ${esc(b.label)}</td><td class="mono">${Number(b.center.toFixed(2))}</td>${b.u.map(v=>`<td class="mono">${v}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="5">当前条件下没有候选跃迁。</td></tr>'}</tbody></table></div>`;
}
$('#refIon').onchange=renderRef;
$('#refSource').onchange=renderRef;
$('#refSearch').oninput=renderRef;
$('#refRange').onchange=renderRef;
for(const button of $$('[data-multi-fit]'))button.onclick=()=>{
  const key=button.closest('#refPage')?$('#refIon').value:state.ion;
  openMultiFit({key,n:state.options.n,modal,saveFile});
};
for(const button of $$('[data-radiative]'))button.onclick=()=>{
  const key=button.closest('#refPage')?$('#refIon').value:state.ion;
  const same=key===state.ion;
  openRadiative({key,n:state.options.n,omega:same?state.result?.omega:null,modal,saveFile,
    onUse:same?(cfg)=>{state.emission=cfg;close();renderEmission();toast('已采用该上能级的发射通道。');}:undefined});
};
$('#help').onclick=()=>modal('使用指南',`<div class="guide"><h3>准备光谱</h3><p>导出两列 CSV 或文本数据，第一列为波长（nm）或波数（cm⁻¹），第二列为十进吸光度或透过率（%）。请先完成仪器暗信号与参比校正。</p><h3>输入样品参数</h3><p>选择稀土离子，填写实测折射率、光程（cm）与稀土离子浓度（mol/L）。摩尔分数和掺杂百分比需要先换算成体积摩尔浓度。</p><h3>核对跃迁并拟合</h3><p>打开「编辑跃迁」核对归属、积分范围与 U 矩阵元。选取至少 3 条线性独立的跃迁。自定义离子还需输入基态 J。默认在各区间内扣除线性基线。</p><h3>检查与导出</h3><p>查看 Ω₂、Ω₄、Ω₆ 与各吸收带的振子强度残差。「导出结果」会保存包含输入参数、跃迁矩阵和拟合结果的 CSV 文件。数据仅在当前浏览器页面中计算，刷新会恢复示例。</p></div>`);
$('#ion').innerHTML=ionOptions(state.ion);
$('#refIon').innerHTML=ionOptions(state.ion,false);
icons();
setForm();
calc();
go(location.hash.slice(1));

function renderEmission(){
  const cfg=state.emission,r=emission(state.result?.omega,state.options.n,cfg);
  let base=r?`<div class="table-scroll"><table><thead><tr><th>发射跃迁</th><th>波长 (nm)</th><th>S (10⁻²⁰ cm²)</th><th>A<sub>ED</sub> (s⁻¹)</th><th>A<sub>MD</sub> (s⁻¹)</th><th>A (s⁻¹)</th><th>分支比 β</th></tr></thead><tbody>${r.lines.map(l=>`<tr><td>${esc(cfg.upper)} → ${esc(l.label)}</td><td class="mono">${l.nm}</td><td class="mono">${num(l.s)}</td><td class="mono">${num(l.ed,2)}</td><td class="mono">${num(l.md,2)}</td><td class="mono">${num(l.a,2)}</td><td class="mono">${l.beta===null?'—':num(100*l.beta,2)+'%'}</td></tr>`).join('')}</tbody></table></div><div class="detail-foot"><span>上能级 Jᵤ = <b>${cfg.j}</b></span><span>总辐射速率 <b>${num(r.total,2)} s⁻¹</b></span><span>辐射寿命 τ<sub>rad</sub> <b>${num(r.ms,3)} ms</b></span></div>`:`<div class="ref-foot">${cfg.channels.length?'完成物理有效的吸收谱拟合后显示辐射参量。':'请设置同一上能级的发射通道与矩阵元。'}</div>`;
  if(r)base+=`<div class="emission-note">${cfg.complete?'按所列完整通道组计算。':'通道组未标记完整，仅报告各支路速率。'}发射波长与矩阵元可在「设置发射通道」中核对。</div>`;
  if(cfg.source)base+='<div class="ref-foot">'+sourceLink(cfg)+'</div>';
  $('#emissionOutput').innerHTML=base;
}

function appendEmissionReport(rows){
  const cfg=state.emission,rad=emission(state.result?.omega,state.options.n,cfg);
  if(!rad)return;
  if(cfg.source)rows.push([],['发射矩阵来源',cfg.source,cfg.url],['径向参数来源',cfg.radialUrl]);
  rows.push([],['辐射跃迁','按设置的发射通道与固定折射率计算'],['上能级',cfg.upper],['Ju',cfg.j],['通道完整',cfg.complete?'是':'否'],['终态','发射波长 nm','U2²','U4²','U6²','真空 AMD s^-1','S (10^-20 cm^2)','AED s^-1','介质 AMD s^-1','A s^-1','β'],...rad.lines.map(l=>[l.label,l.nm,...l.u,l.md0,l.s,l.ed,l.md,l.a,l.beta]),['总辐射速率 s^-1',rad.total],['辐射寿命 ms',rad.ms]);
}
$('#editEmission').onclick=()=>{
  const cfg=state.emission;
  modal('设置发射通道',`<p class="hint">列出同一上能级的发射支路。λ 为真空发射波长；A<sub>MD,0</sub> 为该波长下的真空磁偶极速率（s⁻¹），介质修正为 n³。使用工作台当前的折射率。</p><div class="form-pair"><label class="field">上能级<span class="input-wrap"><input id="emUpper" maxlength="80" value="${esc(cfg.upper)}"></span></label><label class="field">上能级 Jᵤ<span class="input-wrap"><input id="emJ" type="number" min="0" step=".5" value="${cfg.j}"></span></label></div><div class="table-scroll"><table class="edit-table"><thead><tr><th>终态</th><th>λ (nm)</th><th>|U⁽²⁾|²</th><th>|U⁽⁴⁾|²</th><th>|U⁽⁶⁾|²</th><th>A<sub>MD,0</sub></th><th></th></tr></thead><tbody id="emRows"></tbody></table></div><div class="edit-actions"><button id="emAdd" class="btn secondary small">＋ 添加通道</button></div><label class="complete-check"><input id="emComplete" type="checkbox" ${cfg.complete?'checked':''}>已包含该上能级的所有辐射支路</label><p class="hint">完整通道组可计算分支比和辐射寿命。${state.ion==='er'?'Er³⁺ 预设采用 1528 nm 参考跃迁。<a href="https://www.sciengine.com/parse/pdf/1002-185X/B33E3E455AB34ADD9F40D1D9790DA036.pdf" target="_blank" rel="noopener">矩阵元表</a> · <a href="https://doi.org/10.1103/PhysRevB.86.125102" target="_blank" rel="noopener">磁偶极速率表 III</a>':state.ion==='nd'?'Nd³⁺ 预设波长为近似参考值。<a href="https://dspace.ut.ee/server/api/core/bitstreams/ade7812e-0a22-4428-971c-a1bf86e85fe3/content#page=31" target="_blank" rel="noopener">矩阵元表 1</a>':''}</p><div class="err" id="modalError" hidden role="alert"></div><div class="modal-actions"><button id="emCancel" class="btn secondary">取消</button><button id="emSave" class="btn primary">保存发射参数</button></div>`,true);
  const changed=()=>$('#emComplete').checked=false;
  function row(vals,fromModel=false){
    const tr=document.createElement('tr');
    tr.innerHTML=vals.map((v,i)=>`<td><input aria-label="${['终态','波长','U2平方','U4平方','U6平方','真空磁偶极速率'][i]}" ${i?'type="number" step="any"':'class="edit-name" maxlength="80"'} value="${esc(v)}"></td>`).join('')+`<td><button class="del" aria-label="删除通道">${icon('x')}</button></td>`;
    if(fromModel){
      const inputs=tr.querySelectorAll('input');
      let override=false;
      inputs[5].oninput=()=>{override=true;};
      inputs[1].oninput=()=>{
        const nm=inputs[1].valueAsNumber;
        if(!override&&nm>0)inputs[5].value=vals[5]*(vals[1]/nm)**3;
      };
    }
    tr.querySelector('button').onclick=()=>{
      changed();
      tr.remove();
    };
    $('#emRows').append(tr);
  }
  cfg.channels.forEach(vals=>row(vals,!!cfg.model));
  $('#emUpper').oninput=changed;
  $('#emAdd').onclick=()=>{
    changed();
    row(['','','','','',0]);
  };
  $('#emCancel').onclick=close;
  $('#emSave').onclick=()=>{
    try{
      const upper=$('#emUpper').value.trim(),j=$('#emJ').valueAsNumber;
      if(!upper||!Number.isFinite(j)||j<0||!Number.isInteger(2*j))throw Error('请输入上能级及其非负整数或半整数 J。');
      const channels=$$('#emRows tr').map((tr,i)=>{
        const v=[...tr.querySelectorAll('input')].map((el,k)=>k?el.valueAsNumber:el.value.trim());
        if(!v[0]||v[1]<=0||!v.slice(1).every(n=>Number.isFinite(n)&&n>=0))throw Error(`请核对第 ${i+1} 条支路的终态、波长、矩阵元和速率。`);
        return v;
      });
      if(!channels.length)throw Error('至少需要一条发射支路。');
      state.emission={upper,j,channels,complete:$('#emComplete').checked};
      close();
      renderEmission();
      toast('发射通道已更新');
    }catch(e){
      showError(e.message);
    }
  };
};
