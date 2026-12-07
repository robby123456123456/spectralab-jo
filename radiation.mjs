const templates={
  er:{upper:'⁴I₁₃/₂',j:6.5,complete:true,channels:[['⁴I₁₅/₂',1528,.0195,.1173,1.4316,10.17]]},
  nd:{upper:'⁴F₃/₂',j:1.5,complete:true,channels:[['⁴I₉/₂',880,0,.2293,.0548,0],['⁴I₁₁/₂',1060,0,.1136,.4104,0],['⁴I₁₃/₂',1330,0,0,.2085,0],['⁴I₁₅/₂',1850,0,0,.0288,0]]},
  custom:{upper:'',j:0,complete:false,channels:[]}
};
export function radiationPreset(key){
  return structuredClone(templates[key] ?? templates.custom);
}
export function emission(omega,n,config){
  if(!omega||omega.some(v=>!Number.isFinite(v)||v<0)||!config.channels.length)return null;
  const e=1.602176634e-19,h=6.62607015e-34,epsilon=8.8541878188e-12;
  const k=64*Math.PI**4*e**2/(4*Math.PI*epsilon*3*h*(2*config.j+1))*n*(n*n+2)**2/9;
  const lines=config.channels.map(([label,nm,u2,u4,u6,md0])=>{
    const s=omega[0]*u2+omega[1]*u4+omega[2]*u6,ed=k*s*1e-24/(nm*1e-9)**3,md=n**3*md0;
    return {label,nm,u:[u2,u4,u6],md0,s,ed,md,a:ed+md};
  });
  const sum=lines.reduce((v,l)=>v+l.a,0);
  if(!Number.isFinite(sum)||sum<=0)return null;
  for(const l of lines)l.beta=config.complete?l.a/sum:null;
  return {lines,total:config.complete?sum:null,ms:config.complete?1000/sum:null};
}
