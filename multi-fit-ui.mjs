import {radiativeModel} from './catalog-fit.mjs';
import {loadFullModel} from './model-full.mjs';
import {fitMeasuredLines,rememberMultiFit} from './multi-fit.mjs';

const symbols='Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb'.split(' ');
const drafts=new Map();
const lastIon=new Map();
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const displayLevel=level=>`#${level.id} ${level.label} · ${Number(level.energyCm1.toFixed(1))} cm⁻¹`;
const valueField=field=>field.value===''?null:field.valueAsNumber;
const decimal=v=>Number.isFinite(v)?Number(v.toPrecision(6)):'—';
const asCsv=rows=>rows.map(row=>row.map(x=>'"'+String(x??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');

export function openMultiFit({key,n,modal,saveFile}){
  let active=lastIon.get(key)||((symbols.some(s=>s.toLowerCase()===key))?key:'er');
  modal('多能级吸收拟合',`<p class="hint">输入同一样品、同一离子位点的实验吸收振子强度 f<sub>exp</sub>（×10⁻⁶）。激发态吸收须按初态布居校正。发射计数及相对峰高不能直接代入。</p>
    <div class="form-pair"><label class="field">三价镧系离子<select id="mfIon">${symbols.map(s=>`<option value="${s.toLowerCase()}">${s}³⁺</option>`).join('')}</select></label><label class="field">样品折射率 n<span class="input-wrap"><input id="mfN" type="number" step="any" min="0"></span></label></div>
    <div class="edit-actions"><button class="btn secondary small" id="mfFull">载入完整 4f 组态</button><span class="hint" id="mfCoverage"></span></div>
    <div class="form-pair"><label class="field">吸收初态<select id="mfFrom"></select></label><label class="field">吸收终态<select id="mfTo"></select></label></div>
    <p class="hint" id="mfPair"></p>
    <div class="form-pair"><label class="field">实测重心波长（nm）<span class="input-wrap"><input type="number" id="mfNm" min="0" step="any" placeholder="可按实测值修订"></span></label><label class="field">实测 f<sub>exp</sub>（×10⁻⁶）<span class="input-wrap"><input id="mfF" min="0" step="any" type="number"></span></label></div>
    <div class="edit-actions"><button class="btn secondary small" id="mfAdd">加入实测跃迁</button></div>
    <div class="table-scroll"><table class="edit-table"><thead><tr><th>初态 → 终态</th><th>λ（nm）</th><th>f<sub>exp</sub></th><th>f<sub>MD</sub></th><th>f<sub>cal</sub></th><th>残差</th><th></th></tr></thead><tbody id="mfRows"></tbody></table></div>
    <p class="hint" id="mfMsg" role="status"></p><div class="detail-foot" id="mfResult"></div>
    <div class="modal-actions"><button class="btn secondary" id="mfExport" disabled>导出 CSV</button><button class="btn primary" id="mfCalc">拟合 Ω₂、Ω₄、Ω₆</button></div>`,true);
  const root=document.querySelector('#modalContent');
  const $=s=>root.querySelector(s);
  let current,cat,result,loadSequence=0;
  const message=m=>{$('#mfMsg').textContent=m;};
  const geometry=()=>cat?.levels[Number($('#mfTo').value)]?.channels.find(ch=>ch.to===Number($('#mfFrom').value));
  function clearResult(invalidate=true){
    if(invalidate){
      current.fit=null;
      rememberMultiFit(active,null);
    }
    result=null;
    $('#mfResult').textContent='';
    $('#mfExport').disabled=true;
    for(const el of root.querySelectorAll('[data-output]'))el.textContent='—';
    const fixed=active==='ce'||active==='yb';
    $('#mfCalc').disabled=fixed||current.rows.length<3||!cat;
    message(fixed?'该离子的 4f 组态只有一对多重态，不能单独求出三个 Ω。':`已录入 ${current.rows.length} 条吸收跃迁。三个 Ω 至少需要三个线性独立的实测约束。`);
  }
  function renderRows(restore=false){
    $('#mfRows').innerHTML=current.rows.map((row,i)=>{
      const lower=cat.levels[row.from],upper=cat.levels[row.to];
      const label=displayLevel(lower)+' → '+displayLevel(upper);
      return `<tr data-row="${i}"><td>${escape(label)}</td><td><input aria-label="波长 ${i+1}" type="number" step="any" min="0" data-field="nm" value="${escape(row.nm)}"></td><td><input aria-label="实测强度 ${i+1}" type="number" step="any" min="0" data-field="f" value="${escape(row.f)}"></td><td data-output="md">—</td><td data-output="calc">—</td><td data-output="resid">—</td><td><button class="del" aria-label="删除第 ${i+1} 条" data-remove>×</button></td></tr>`;
    }).join('')||'<tr><td colspan="7">尚未加入实测跃迁。</td></tr>';
    clearResult(!restore);
    if(restore&&current.fit)showFit(current.fit);
  }
  function updatePair(keepInput=false){
    const ch=geometry();
    if(!ch){$('#mfPair').textContent='请选择能量升高的跃迁。';$('#mfAdd').disabled=true;return;}
    current.to=Number($('#mfTo').value);
    const isED=ch.u2>0||ch.u4>0||ch.u6>0;
    $('#mfPair').textContent=`参考 λ ${decimal(ch.lambdaNm)} nm · |U⁽²⁾|² = ${decimal(ch.u2)} · |U⁽⁴⁾|² = ${decimal(ch.u4)} · |U⁽⁶⁾|² = ${decimal(ch.u6)}${isED?'':' · 电偶极项全零，无法约束 Ω'}`;
    if(!keepInput){current.nm=decimal(ch.lambdaNm);current.f='';}
    $('#mfNm').value=current.nm??decimal(ch.lambdaNm);
    $('#mfF').value=current.f??'';
    $('#mfAdd').disabled=!isED;
  }
  function selectEnds(keepInput=false){
    current.from=Number($('#mfFrom').value);
    const candidates=cat.levels.slice(current.from+1);
    $('#mfTo').innerHTML=candidates.map(l=>`<option value="${l.id}">${escape(displayLevel(l))}</option>`).join('');
    $('#mfTo').value=candidates.some(l=>l.id===current.to)?current.to:candidates[0]?.id;
    updatePair(keepInput);
  }
  function renderLevels(){
    const maxEnergy=cat.levels.at(-1).energyCm1;
    $('#mfCoverage').textContent=`${cat.fullConfiguration?'完整组态':'光学范围'} · ${cat.levels.length} 个多重态 · 最高 ${Math.round(maxEnergy)} cm⁻¹`;
    const complete=cat.fullConfiguration || cat.totalMultiplets===cat.levels.length;
    $('#mfFull').disabled=complete;
    $('#mfFull').textContent=complete?'已覆盖完整组态':'载入完整 4f 组态';
    $('#mfFrom').innerHTML=cat.levels.slice(0,-1).map(l=>`<option value="${l.id}">${escape(displayLevel(l))}</option>`).join('');
    $('#mfFrom').value=current.from;
    selectEnds(true);
    renderRows(true);
  }
  function selectIon(){
    loadSequence++;
    active=$('#mfIon').value;
    lastIon.set(key,active);
    if(!drafts.has(active))drafts.set(active,{from:0,to:1,rows:[],n:Number.isFinite(n)&&n>0?n:1.5});
    current=drafts.get(active);
    cat=current.full||radiativeModel(active);
    $('#mfN').value=current.n??'';
    if(!cat){clearResult();message('该离子的模型数据尚未载入，请稍后重新打开。');return;}
    renderLevels();
  }
  $('#mfIon').onchange=selectIon;
  $('#mfFrom').onchange=()=>selectEnds();
  $('#mfTo').onchange=()=>updatePair();
  $('#mfNm').oninput=e=>{current.nm=e.target.value;};
  $('#mfF').oninput=e=>{current.f=e.target.value;};
  $('#mfN').oninput=e=>{current.n=valueField(e.target);clearResult();};
  $('#mfFull').onclick=async()=>{
    const run=++loadSequence,button=$('#mfFull');
    button.disabled=true;button.textContent='正在载入…';
    try{
      const full=await loadFullModel(active);
      if(run!==loadSequence||!button.isConnected)return;
      cat=full;current.full=full;renderLevels();
    }catch(err){
      if(run!==loadSequence||!button.isConnected)return;
      button.disabled=false;button.textContent='重试载入完整组态';
      message('未能载入完整组态。'+err.message);
    }
  };
  $('#mfAdd').onclick=()=>{
    const from=Number($('#mfFrom').value),to=Number($('#mfTo').value),nm=valueField($('#mfNm')),f=valueField($('#mfF'));
    if(!geometry()||!(nm>0&&f>0)){message('请填写正的实测重心波长和实验吸收振子强度。');return;}
    if(current.rows.some(r=>r.from===from&&r.to===to)){message('表中已有这对多重态。请直接编辑原记录。');return;}
    current.rows.push({from,to,nm,f});
    current.f='';$('#mfF').value='';
    renderRows();
  };
  $('#mfRows').oninput=e=>{
    const row=e.target.closest('tr[data-row]'),field=e.target.dataset.field;
    if(!row||!['nm','f'].includes(field))return;
    current.rows[Number(row.dataset.row)][field]=valueField(e.target);
    clearResult();
  };
  $('#mfRows').onclick=e=>{
    const target=e.target.closest('[data-remove]');
    if(!target)return;
    current.rows.splice(Number(target.closest('tr').dataset.row),1);renderRows();
  };
  function showFit(value){
      result=value;
      $('#mfResult').textContent=result.omega.map((v,i)=>`Ω${['₂','₄','₆'][i]} = ${decimal(v)}`).join(' · ')+'（×10⁻²⁰ cm²）'+` · RMS = ${decimal(result.rms)}（×10⁻⁶）`;
      for(const tr of root.querySelectorAll('#mfRows tr[data-row]')){
        const row=result.rows[Number(tr.dataset.row)];
        for(const el of tr.querySelectorAll('[data-output]'))el.textContent=decimal(row[el.dataset.output]);
      }
      const flags=[];
      if(result.count===3)flags.push('剩余自由度为零');
      if(result.omega.some(v=>v<0))flags.push('出现负 Ω，请复核跃迁归属与强度标定');
      message(`拟合使用 ${result.count} 条跃迁${flags.length?'。'+flags.join('。'):''}。`);
      $('#mfExport').disabled=false;
  }
  $('#mfCalc').onclick=()=>{
    try{
      clearResult();
      const fitted=fitMeasuredLines(cat,current.rows,current.n);
      current.fit=fitted;
      rememberMultiFit(active,fitted,current.n);
      showFit(fitted);
    }catch(err){message(err.message);}
  };
  $('#mfExport').onclick=()=>{
    if(!result)return;
    const rows=[['SpectraLab 多能级实测吸收振子强度拟合'],['离子',active+'3+'],['折射率',current.n],['能级范围',cat.fullConfiguration?'完整 4f 组态':'内置光学范围'],['角矩阵来源','AMELI','https://doi.org/10.1063/5.0335592'],['Ω₂','Ω₄','Ω₆','单位'],[...result.omega,'10^-20 cm^2'],['RMS (10^-6)',result.rms],['自由度',result.count-3],['初态编号','初态','初态重心 cm^-1','终态编号','终态','终态重心 cm^-1','实测 λ nm','参考 λ nm','U2²','U4²','U6²','实测 f (10^-6)','介质 fMD (10^-6)','fcal (10^-6)','残差 (10^-6)']];
    for(const row of result.rows){
      const lower=cat.levels[row.from],upper=cat.levels[row.to],ch=upper.channels.find(c=>c.to===row.from);
      rows.push([lower.id,lower.label,lower.energyCm1,upper.id,upper.label,upper.energyCm1,row.nm,ch.lambdaNm,ch.u2,ch.u4,ch.u6,row.f,row.md,row.calc,row.resid]);
    }
    saveFile(active+'_multilevel_JO.csv',asCsv(rows));
  };
  $('#mfIon').value=active;selectIon();
}
