import {catalogs} from './jo-catalog.mjs';
import {radiativeCatalogs} from './jo-radiative.mjs';
export {catalogs};

const absorptionModels = new Map();
const modelKey = key => key.charAt(0).toUpperCase() + key.slice(1) + '3+';
export function radiativeModel(key) {
  return radiativeCatalogs[modelKey(key)];
}
export function catalogSources(key) {
  const list = [];
  if (catalogs[key]) list.push({id:'reference', name:'文献吸收表 · LOMS'});
  if (Object.hasOwn(radiativeCatalogs,modelKey(key))) list.push({id:'model', name:'中间耦合计算 · AMELI'});
  return list;
}
export function getCatalog(key, sourceId='reference') {
  if (sourceId==='reference') return catalogs[key];
  if (sourceId!=='model') return undefined;
  if (absorptionModels.has(key)) return absorptionModels.get(key);
  const model = radiativeModel(key);
  if (!model) return undefined;
  const base = model.levels[0], bands = [], excluded = [];
  const source = 'AMELI 角矩阵与 YALIP 径向参数计算的多重态';
  const url = 'https://doi.org/10.1063/5.0335592';
  for (const upper of model.levels.slice(1)) {
    const channel = upper.channels.find(c=>c.to===0);
    const center=1e7/(upper.energyCm1-base.energyCm1);
    const entry = {id:key+'-model-'+upper.id,label:upper.label,center,j:upper.J,energy:upper.energyCm1,source,url};
    if (!channel || ![channel.u2,channel.u4,channel.u6].some(v=>v>0)) {
      excluded.push({...entry,reason:'模型中该基态吸收的电偶极矩阵元全零。'});
      continue;
    }
    // Einstein A to vacuum absorption f, with wavelength in nm, then f in 10^-6.
    const md0 = 1.4991938e-8 * channel.lambdaNm**2 * (2*upper.J+1)/(2*base.J+1) * channel.mdVac;
    bands.push({...entry, center:channel.lambdaNm,u:[channel.u2,channel.u4,channel.u6],md0});
  }
  const result = {...catalogs[key],j:base.J,ground:base.label,bands,excluded,source,url};
  absorptionModels.set(key,result);
  return result;
}

export function catalogBand(key,id,points=[],sourceId='reference',n=1.5) {
  const catalog = getCatalog(key,sourceId);
  const entry = catalog?.bands.find(b=>String(b.id)===String(id));
  if (!entry) throw Error('该跃迁不在当前可用的吸收表中。');
  const {center,label,md0}=entry;
  // Suggested integration bounds are independent of data coverage. Clipping to
  // the measured interval could silently integrate only part of an absorption band.
  const halfWidth=Math.max(1,center*0.012);
  const lo=Number((center-halfWidth).toFixed(3)), hi=Number((center+halfWidth).toFixed(3));
  const mdRequired=md0===null||md0===undefined;
  return {label,center,lo,hi,u:[...entry.u],md:mdRequired?null:md0*n,md0,mdReferenceNm:center,
    mdRequired,mdConfirmed:!mdRequired,enabled:false,ionKey:key,sourceId,
    source:catalog.source,url:catalog.url,components:[{id:entry.id,label,center,u:[...entry.u]}]};
}

export function mediumMD(b,n,nm) {
  if(!Number.isFinite(b.md0))return b.md;
  const ratio=Number.isFinite(nm)&&nm>0&&b.mdReferenceNm>0?b.mdReferenceNm/nm:1;
  return n*b.md0*ratio;
}

export function mergeBands(bands) {
  if (bands.length<2) throw Error('请选择至少两条无法分辨的跃迁。');
  const first=bands[0], seen=new Set(), components=[];
  for (const band of bands) {
    if (band.ionKey!==first.ionKey || band.sourceId!==first.sourceId)
      throw Error('请选择同一离子、同一数据来源的跃迁合并积分。');
    for (const c of band.components||[{id:band.label,label:band.label,center:band.center,u:band.u}]) {
      if (seen.has(c.id)) throw Error('同一条跃迁被重复选择。');
      seen.add(c.id);
      components.push(structuredClone(c));
    }
  }
  const needsMD=bands.some(b=>b.mdRequired&&!b.mdConfirmed);
  return {...first,enabled:false,components,label:components.map(c=>c.label).join(' + '),
    center:components.reduce((a,c)=>a+c.center,0)/components.length,
    lo:Math.min(...bands.map(b=>b.lo)),hi:Math.max(...bands.map(b=>b.hi)),
    u:[0,1,2].map(i=>bands.reduce((a,b)=>a+b.u[i],0)),
    md0:bands.every(b=>Number.isFinite(b.md0))?bands.reduce((a,b)=>a+b.md0,0):null,
    md:needsMD?null:bands.reduce((a,b)=>a+b.md,0),mdReferenceNm:null,mdRequired:needsMD,mdConfirmed:!needsMD};
}
