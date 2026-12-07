import {factor,solve} from './engine.mjs';
const recent=new Map();
export function rememberMultiFit(key,result,n) {
  if(!result){recent.delete(key);return;}
  recent.set(key,{omega:[...result.omega],n});
}
export function getLastMultiFit(key){return recent.get(key)??null;}

// f, f_MD and residuals in 10^-6. The column factor uses the absorbing
// level degeneracy, including when an excited multiplet is populated.
export function fitMeasuredLines(cat,rows,n) {
  if(!Number.isFinite(n)||n<=0)throw Error('折射率须为正数。');
  if(rows.length<3)throw Error('至少需要 3 条线性独立、定量测得的吸收跃迁。');
  const used=new Set();
  const measured=rows.map(({from,to,nm,f})=>{
    const initial=cat.levels[from], upper=cat.levels[to];
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=to||!initial||!upper)throw Error('吸收跃迁的终态能量须高于初态。');
    const id=from+'-'+to;
    if(used.has(id))throw Error('同一能级对重复加入了拟合。');
    used.add(id);
    if(!Number.isFinite(nm)||nm<=0||!Number.isFinite(f)||f<=0)throw Error('请填写正的波长和实验振子强度。');
    const c=upper.channels[from], u=[c.u2,c.u4,c.u6];
    if(!u.some(v=>v>0))throw Error(initial.label+' → '+upper.label+' 的电偶极矩阵元全零。');
    const strengthFactor=factor(n,initial.J,nm)*1e6;
    // Vacuum reference A_MD divided by frequency cubed is invariant for
    // a fixed model matrix element. Convert to f_abs at the input wavelength.
    const md=1.4991938e-8*n*(2*upper.J+1)/(2*initial.J+1)*c.mdVac*c.lambdaNm**3/nm;
    if(f<=md)throw Error(initial.label+' → '+upper.label+' 的实验强度未超过磁偶极贡献，请核对强度单位与归属。');
    return {from,to,nm,f,md,u,coeff:u.map(v=>v*strengthFactor)};
  });
  const omega=solve(measured.map(b=>b.coeff),measured.map(b=>b.f-b.md));
  if(!omega.every(Number.isFinite))throw Error('结果超出数值范围，请核对输入。');
  const fitted=measured.map(b=>{
    const calc=b.md+b.coeff.reduce((sum,v,i)=>sum+v*omega[i],0);
    return {...b,calc,resid:b.f-calc};
  });
  const rms=Math.sqrt(fitted.reduce((sum,b)=>sum+b.resid**2,0)/fitted.length);
  return {omega,rms,count:rows.length,rows:fitted};
}
