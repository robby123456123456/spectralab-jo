const normalize=value=>String(value).normalize('NFKC').toLowerCase().replace(/[\s_^{}]/g,'');
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function matching(band,query,rangeOnly,points){
  if(rangeOnly && (!points.length || band.center<points[0][0] || band.center>points.at(-1)[0]))return false;
  const needle=normalize(query);
  if(!needle)return true;
  if(/^\d+(\.\d+)?$/.test(needle)){
    return Math.abs(band.center-Number(needle))<=Math.max(1,Number(needle)*0.01);
  }
  return normalize(band.label).includes(needle);
}
export function sourceLink(record){
  const url=record?.url||'';
  return /^https?:\/\//.test(url)?`<a href="${escape(url)}" target="_blank" rel="noopener">${escape(record.source||'参考文献')}</a>`:escape(record?.source||'用户输入');
}
export function listedBands(catalog,query,rangeOnly,points){
  return catalog.bands.filter(band=>matching(band,query,rangeOnly,points)).sort((a,b)=>a.center-b.center);
}
export function exclusionSummary(catalog){
  const excluded=catalog.excluded||[];
  if(!excluded.length)return '';
  return `<details class="catalog-exclusions"><summary>另有 ${excluded.length} 条记录未纳入拟合库</summary><ul>${excluded.map(b=>`<li>${escape(b.label)} · ${escape(b.reason)}</li>`).join('')}</ul></details>`;
}
export function candidateFields(){
  return `<div class="catalog-filters"><label class="field">终态或参考波长（nm）<input type="search" id="bandSearch" placeholder="如 4I11/2 或 975"></label><label class="catalog-check"><input type="checkbox" id="bandRange">当前光谱范围内</label></div>
    <div class="catalog-status" id="catalogStatus" aria-live="polite"></div>
    <div class="table-scroll catalog-scroll"><table><thead><tr><th>加入</th><th>终态</th><th>λ 参考（nm）</th><th>|U²|²</th><th>|U⁴|²</th><th>|U⁶|²</th></tr></thead><tbody id="catalogChoices"></tbody></table></div>
    <div class="edit-actions"><button class="btn secondary small" id="addCandidates">分别加入</button><button class="btn secondary small" id="groupCandidates">作为一个重叠带加入</button></div>`;
}
export function connectPicker(catalog,points,existing,add){
  const $=s=>document.querySelector(s);
  const chosen=new Set();
  const range=$('#bandRange'),search=$('#bandSearch'),choices=$('#catalogChoices');
  range.checked=!!points.length;
  range.disabled=!points.length;
  function refresh(){
    const ids=new Set(existing().flatMap(b=>(b.components||[]).map(c=>String(c.id))));
    const visible=listedBands(catalog,search.value,range.checked,points);
    choices.innerHTML=visible.map(b=>{
      const id=String(b.id),already=ids.has(id);
      if(already)chosen.delete(id);
      const desc=already?'已加入':b.label;
      return `<tr><td><input aria-label="${escape(desc)}" type="checkbox" data-id="${escape(id)}" ${already?'disabled checked':chosen.has(id)?'checked':''}></td><td>${escape(b.label)}${already?' <small>已加入</small>':''}</td><td>${Number(b.center.toFixed(2))}</td>${b.u.map(v=>`<td>${v}</td>`).join('')}</tr>`;
    }).join('')||'<tr><td colspan="6">当前条件下没有候选跃迁。</td></tr>';
    $('#catalogStatus').textContent=`显示 ${visible.length} / ${catalog.bands.length} 条候选；已选 ${chosen.size} 条`;
    $('#addCandidates').disabled=chosen.size===0;
    $('#groupCandidates').disabled=chosen.size<2;
  }
  choices.onchange=e=>{
    const id=e.target.dataset.id;
    if(id===undefined)return;
    if(e.target.checked)chosen.add(id);else chosen.delete(id);
    refresh();
  };
  for(const [selector,grouped] of [['#addCandidates',false],['#groupCandidates',true]]){
    $(selector).onclick=()=>{
      const bands=catalog.bands.filter(b=>chosen.has(String(b.id)));
      if(add(bands,grouped)){
        chosen.clear();
        refresh();
      }
    };
  }
  search.oninput=refresh;
  range.onchange=refresh;
  refresh();
  return refresh;
}
