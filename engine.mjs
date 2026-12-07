import {additionalPresets} from './absorption-presets.mjs';
import {catalogs,mediumMD} from './catalog-fit.mjs';

// Wavelengths and integration limits are in nm. Matrix entries are already squared.
const entries = rows => rows.map(([label, center, lo, hi, ...u]) => ({label, center, lo, hi, u, md:0, enabled:true}));
export const ions = {
  ...Object.fromEntries(Object.entries(catalogs).map(([key,ion])=>[key,{...ion,bands:[]}])),
  er:{
  name:'Er³⁺',
  full:'Er³⁺ · 铒离子',
  j:7.5,
  ground:'⁴I₁₅/₂',
  source:'Judd–Ofelt and energy-transfer analysis of Er³⁺ doped in CaSc₂O₄ ceramic samples, Journal of Luminescence 167 (2015), Table 1',
  url:'https://doi.org/10.1016/j.jlumin.2015.06.028',
  bands:entries([
    ['⁴G₁₁/₂',381,370,397,.92059,.52702,.11708],
    ['²H₉/₂',409,398,425,0,.01999,.22962],
    ['⁴F₃/₂ + ⁴F₅/₂',453,435,467,0,0,.35491],
    ['⁴F₇/₂',491,473,506,0,.14701,.62364],
    ['²H₁₁/₂',524,507,538,.70836,.41081,.09488],
    ['⁴S₃/₂',551,539,570,0,0,.21588],
    ['⁴F₉/₂',658,631,681,0,.52743,.45662],
    ['⁴I₉/₂',803,775,828,0,.18049,.01114],
    ['⁴I₁₁/₂',975,943,997,.03008,.00046,.39360]
  ])
},
  nd:{
  name:'Nd³⁺',
  full:'Nd³⁺ · 钕离子',
  j:4.5,
  ground:'⁴I₉/₂',
  source:'F. B. Costa, UNESP, Apêndice A, Tabelas A.1–A.2',
  url:'https://repositorio.unesp.br/bitstream/11449/139559/3/costa_fb_dr_ilha.pdf#page=83',
  bands:entries([
    ['⁴G₇/₂ + ⁴G₉/₂ + ²K₁₃/₂',526,500,548,.0665,.2182,.1271],
    ['⁴G₅/₂ + ²G₇/₂',585,560,610,.9736,.5941,.0673],
    ['⁴F₉/₂',682,666,700,.0009,.0092,.0417],
    ['⁴F₇/₂ + ⁴S₃/₂',748,723,772,.0010,.0450,.6598],
    ['⁴F₅/₂ + ²H₉/₂',804,777,830,.0102,.2451,.5127],
    ['⁴F₃/₂',874,850,905,0,.2293,.0548]
  ])
},
  ...additionalPresets(entries),
  custom:{name:'自定义',full:'自定义离子',j:0,ground:'基态',source:'使用者提供的跃迁归属与矩阵元',bands:[]}
};
export const defaults={n:1.50,l:1.00,c:.200,j:7.5,baseline:'linear'};
export const copyBands=key=>structuredClone(ions[key].bands);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const mass=9.1093837139e-31, light=299792458, planck=6.62607015e-34;
export function factor(n,j,lambda){
  return 8*Math.PI**2*mass*light/(3*planck*(2*j+1)*lambda*1e-9)*(n*n+2)**2/(9*n)*1e-24;
}
export function parseSpectrum(input,xUnit='nm',yUnit='A'){
  const raw=input.replace(/^\uFEFF/,'').split(/\r?\n|\r/),points=[];
  let header=false;
  for(let i=0;i<raw.length;i++){
    const line=raw[i].trim();
    if(!line||line.startsWith('#')||line.startsWith('//'))continue;
    const fields=(/[,;\t，]/.test(line)?line.split(/[,;\t，]/):line.split(/\s+/)).map(s=>s.trim().replace(/^"(.*)"$/,'$1'));
    if(!header&&!points.length&&fields.length>=2&&fields.slice(0,2).every(s=>s&&!Number.isFinite(Number(s)))){
      header=true;
      continue;
    }
    if(fields.length!==2||fields.some(s=>s==='')||!fields.every(s=>Number.isFinite(Number(s))))throw Error(`第 ${i+1} 行需要两列有效数值。请检查分隔符，数值使用小数点。`);
    const [x,y]=fields.map(Number);
    if(x<=0)throw Error(`第 ${i+1} 行的波长或波数必须大于零。`);
    if(yUnit==='T'&&(y<=0||y>100))throw Error(`第 ${i+1} 行的透过率应大于 0 且不超过 100%。`);
    points.push([xUnit==='wn'?1e7/x:x,yUnit==='T'?-Math.log10(y/100):y]);
  }
  if(points.length<5)throw Error('至少需要 5 个采样点。请使用两列光谱数据。');
  points.sort((a,b)=>a[0]-b[0]);
  for(let i=1;i<points.length;i++)if(points[i][0]===points[i-1][0])throw Error('检测到重复的横坐标，请先合并同一波长的测量值。');
  return points;
}
export function lower(points,x){
  let a=0,b=points.length;
  while(a<b){
    const m=(a+b)>>1;
    if(points[m][0]<x)a=m+1;else b=m;
  }
  return a;
}

function interp(p,x){
  const i=lower(p,x);
  if(p[i]?.[0]===x)return p[i][1];
  const a=p[i-1],b=p[i];
  return a[1]+(x-a[0])/(b[0]-a[0])*(b[1]-a[1]);
}
export function measure(p,b,opt){
  if(b.lo<p[0][0]||b.hi>p.at(-1)[0])return {reason:'未完整覆盖'};
  const start=lower(p,b.lo),end=lower(p,b.hi);
  if(end-start<3)return {reason:'采样点不足'};
  const a0=interp(p,b.lo),a1=interp(p,b.hi),nu0=1e7/b.lo,nu1=1e7/b.hi;
  const net=(x,y)=>y-(opt.baseline==='linear'?a0+(a1-a0)*(1e7/x-nu0)/(nu1-nu0):0);
  let prevV=nu0,prevA=net(b.lo,a0),area=0,moment=0,peak=b.lo,peakA=prevA;
  for(let i=start;i<=end;i++){
    const [x,y]=i===end?[b.hi,a1]:p[i];
    if(x===b.lo)continue;
    const v=1e7/x,a=net(x,y),dv=prevV-v;
    area+=dv*(prevA+a)/2;
    moment+=dv*(prevV*prevA+v*a)/2;
    if(a>peakA){
      peakA=a;
      peak=x;
    }
    prevA=a;
    prevV=v;
  }
  if(!(area>0&&moment>0))return {reason:'积分非正'};
  const nm=1e7*area/moment;
  if(nm<b.lo||nm>b.hi)return {reason:'重心超出区间'};
  return {nm,peak,area,exp:4.318e-9*area/(opt.l*opt.c)*1e6};
}
// Modified Gram–Schmidt with reorthogonalization. Parameters are scaled to 10⁻²⁰ cm².

export function solve(A,y){
  const cols=[0,1,2].map(i=>A.map(a=>a[i])),q=[],r=[[0,0,0],[0,0,0],[0,0,0]];
  const scale=Math.max(...cols.map(v=>Math.sqrt(dot(v,v))));
  for(let k=0;k<3;k++){
    const v=[...cols[k]];
    for(let pass=0;pass<2;pass++)for(let i=0;i<k;i++){
      const s=dot(q[i],v);
      r[i][k]+=s;
      for(let j=0;j<v.length;j++)v[j]-=s*q[i][j];
    }
    r[k][k]=Math.sqrt(dot(v,v));
    if(r[k][k]<=scale*1e-9)throw Error('跃迁矩阵秩不足或接近奇异。请选择对三个参量具有独立约束的跃迁。');
    q.push(v.map(x=>x/r[k][k]));
  }
  const out=q.map(v=>dot(v,y));
  for(let k=2;k>=0;k--){
    for(let i=k+1;i<3;i++)out[k]-=r[k][i]*out[i];
    out[k]/=r[k][k];
  }
  return out;
}
export function fit(p,bands,opt){
  if(![opt.l,opt.n,opt.c].every(v=>Number.isFinite(v)&&v>0)||!Number.isFinite(opt.j)||opt.j<0||!Number.isInteger(2*opt.j))throw Error('请填写正的折射率、光程和浓度，J 应为非负整数或半整数。');
  if(p.length<5)throw Error('请先导入当前离子的吸收光谱。');
  const rows=bands.map(b=>{
    const observed=measure(p,b,opt);
    return {...b,...observed,md:mediumMD(b,opt.n,observed.nm)};
  }),sel=rows.filter(b=>b.enabled);
  if(sel.length<3)throw Error('至少选择 3 条线性独立的跃迁。请在「跃迁明细」中检查积分区间。');
  const included=new Set();
  for(const b of sel){
    if((b.mdRequired&&!b.mdConfirmed)||!Number.isFinite(b.md)||b.md<0)throw Error(b.label+' 的磁偶极项尚待确认，请在「编辑跃迁」中核对。');
    if(!b.u.some(x=>x>0))throw Error(b.label+' 的电偶极矩阵元全零，不能提供 Ω 约束。');
    for(const component of b.components||[]){
      if(included.has(component.id))throw Error('同一跃迁同时出现在多个选中带中，请核对合并带。');
      included.add(component.id);
    }
    if(b.reason)throw Error(`${b.label} ${b.reason}，请调整区间或取消该跃迁。`);
    if(b.exp<=b.md)throw Error(`${b.label} 的磁偶极修正过大，请核对 fMD 和积分区间。`);
  }
  const sorted=[...sel].sort((a,b)=>a.lo-b.lo);
  if(sorted.some((b,i)=>i&&b.lo<sorted[i-1].hi))throw Error('选中的积分区间重叠，请调整边界，避免重复积分。');
  const A=sel.map(b=>b.u.map(v=>v*factor(opt.n,opt.j,b.nm)*1e6)),omega=solve(A,sel.map(b=>b.exp-b.md));
  for(const b of rows)if(!b.reason&&Number.isFinite(b.md)&&(!b.mdRequired||b.mdConfirmed)){
    b.strength=dot(b.u,omega);
    b.calc=factor(opt.n,opt.j,b.nm)*1e6*b.strength+b.md;
    b.resid=b.exp-b.calc;
  }
  const ss=sel.reduce((v,b)=>v+b.resid**2,0),mean=sel.reduce((v,b)=>v+b.exp,0)/sel.length,total=sel.reduce((v,b)=>v+(b.exp-mean)**2,0);
  if(!omega.every(Number.isFinite)||!Number.isFinite(ss))throw Error('计算超出数值范围，请核对输入的数量级。');
  return {
    omega,
    rows,
    rms:Math.sqrt(ss/sel.length),
    r2:total>0?1-ss/total:null,
    quality:omega[2]!==0?omega[1]/omega[2]:null,
    count:sel.length
  };
}
function presetDemo(ion){
  if(!ion?.bands.length)throw Error('此离子没有预设的示例光谱。');
  const lo=Math.floor(Math.min(...ion.bands.map(b=>b.lo))/10)*10-10;
  const hi=Math.ceil(Math.max(...ion.bands.map(b=>b.hi))/10)*10+10;
  const points=Array.from({length:(hi-lo)*2+1},(_,i)=>[lo+i/2,.02]);
  const options={...defaults,j:ion.j};
  // An illustrative parameter set in units of 10⁻²⁰ cm², independent of any measured host.
  const omega=[4,2,3];
  for(const band of ion.bands){
    const radius=.9*Math.min(band.center-band.lo,band.hi-band.center);
    const shape=points.map(([nm])=>{
      const offset=(nm-band.center)/radius;
      const absorbance=Math.abs(offset)<1?Math.cos(Math.PI*offset/2)**4:0;
      return [nm,absorbance];
    });
    const measured=measure(shape,band,options);
    const oscillatorStrength=dot(band.u,omega)*factor(options.n,ion.j,measured.nm)*1e6+band.md;
    const amplitude=oscillatorStrength/measured.exp;
    points.forEach((point,i)=>point[1]+=amplitude*shape[i][1]);
  }
  return points;
}
export function demo(key='er'){
  if(key!=='er')return presetDemo(ions[key]);
  const bands=copyBands('er'),sig=[4.0,2.5,3.6,4.6,4.0,3.4,5.2,5.2,6.4],delta=[1.008,1.035,.96,1.012,.982,1.024,.99,1.025,.978];
  const p=Array.from({length:1301},(_,i)=>[350+i*.5,0]);
  bands.forEach((b,k)=>{
    const shape=p.map(([x])=>{
      const t=(x-b.center)/sig[k];
      return [x,Math.exp(-.5*t*t)+.23*Math.exp(-.5*((t-1.3)/.62)**2)+.18*Math.exp(-.5*((t+.85)/.35)**2)];
    });
    const g=measure(shape,b,defaults),f=dot(b.u,[4.25,1.82,2.36])*factor(defaults.n,defaults.j,g.nm)*1e6;
    const amp=f/g.exp*delta[k];
    p.forEach((r,i)=>r[1]+=shape[i][1]*amp);
  });
  p.forEach(([x],i)=>{
    p[i][1]+=.018+.047*Math.exp(-(x-350)/130)+.002*(Math.sin(3.7*x)+.63*Math.sin(1.16*x));
  });
  return p;
}
