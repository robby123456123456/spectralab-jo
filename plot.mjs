import {lower} from './engine.mjs';
const ns='http://www.w3.org/2000/svg';

function el(tag,attrs={},value){
  const node=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  if(value!==undefined)node.textContent=value;
  return node;
}

function interval(span,count){
  const raw=span/count,base=10**Math.floor(Math.log10(raw)),step=raw/base;
  return (step<=1?1:step<=2?2:step<=2.5?2.5:step<=5?5:10)*base;
}

function ticks(lo,hi,step){
  const out=[];
  for(let i=Math.ceil(lo/step-1e-10);i<=Math.floor(hi/step+1e-10);i++)out.push(i*step);
  return out;
}

function thin(points,max){
  if(points.length<=max)return points;
  const out=[];
  for(let i=0;i<points.length;){
    const end=Math.min(points.length,i+Math.ceil(points.length/(max/2)));
    let low=i,high=i;
    for(let j=i+1;j<end;j++){
      if(points[j][1]<points[low][1])low=j;
      if(points[j][1]>points[high][1])high=j;
    }
    out.push(points[Math.min(low,high)]);
    if(low!==high)out.push(points[Math.max(low,high)]);
    i=end;
  }
  return out;
}
export function createPlot(getState){
  const svg=document.querySelector('#chart'),overview=document.querySelector('#overview'),frame=svg.parentElement,tip=document.querySelector('#tooltip'),min=document.querySelector('#minRange'),max=document.querySelector('#maxRange');
  let source,axis,all,geom,queued=false;
  function draw(){
    queued=false;
    const state=getState();
    if(frame.clientWidth<10 || !state.points.length)return;
    if(source!==state.points||axis!==state.axis){
      source=state.points;
      axis=state.axis;
      all=axis==='nm'?source:source.map(([x,y])=>[1e7/x,y]).reverse();
    }
    const w=frame.clientWidth,h=frame.clientHeight,pad={l:w<450?42:50,r:17,t:26,b:40};
    const fullLo=all[0][0],fullHi=all.at(-1)[0],xlo=fullLo+(fullHi-fullLo)*min.value/1000,xhi=fullLo+(fullHi-fullLo)*max.value/1000;
    const view=all.slice(Math.max(0,lower(all,xlo)-1),Math.min(all.length,lower(all,xhi)+2));
    let bottom=0,top=0;
    for(const row of view){
      bottom=Math.min(bottom,row[1]);
      top=Math.max(top,row[1]);
    }
    if(top===bottom)top=bottom+1;
    const dy=interval(top-bottom,5),ylo=Math.floor(bottom/dy)*dy,yhi=Math.ceil((top-bottom)*.04/dy+top/dy)*dy;
    const pw=w-pad.l-pad.r,ph=h-pad.t-pad.b,xx=x=>pad.l+(x-xlo)/(xhi-xlo)*pw,yy=y=>pad.t+(yhi-y)/(yhi-ylo)*ph;
    geom={xx,yy,xlo,xhi,pad,pw,ph};
    svg.replaceChildren();
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.setAttribute('aria-label',`吸收光谱。横轴${axis==='nm'?'波长（nm）':'波数（cm⁻¹）'}，纵轴吸光度。`);
    const defs=el('defs'),grad=el('linearGradient',{id:'fill',x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
    grad.append(el('stop',{offset:'0%','stop-color':'#fca974','stop-opacity':'.54'}),el('stop',{offset:'100%','stop-color':'#fac9a6','stop-opacity':'.19'}));
    const clip=el('clipPath',{id:'plotclip'});
    clip.append(el('rect',{x:pad.l,y:pad.t,width:pw,height:ph}));
    defs.append(grad,clip);
    svg.append(defs);
    svg.append(el('text',{x:pad.l,y:13,class:'axis-title'},'吸光度 (Abs.)'));
    for(const y of ticks(ylo,yhi,dy)){
      const py=yy(y);
      svg.append(el('line',{x1:pad.l,x2:w-pad.r,y1:py,y2:py,stroke:'#e1e6e9','stroke-dasharray':'3 4'}),el('text',{x:pad.l-9,y:py+4,'text-anchor':'end',class:'tick'},Math.abs(y)<1e-12?'0':Number(y.toPrecision(4))));
    }
    const dx=interval(xhi-xlo,Math.max(3,Math.floor(pw/68)));
    for(const x of ticks(xlo,xhi,dx)){
      const px=xx(x);
      svg.append(el('line',{x1:px,x2:px,y1:pad.t,y2:h-pad.b,stroke:'#e8ecee','stroke-dasharray':'3 4'}),el('text',{x:px,y:h-pad.b+15,'text-anchor':'middle',class:'tick'},Number(x.toPrecision(6))));
    }
    svg.append(el('line',{x1:pad.l,x2:w-pad.r,y1:h-pad.b,y2:h-pad.b,stroke:'#bfc8cc'}),el('text',{x:pad.l+pw/2,y:h-5,'text-anchor':'middle',class:'axis-title'},axis==='nm'?'波长 λ (nm)':'波数 ν̃ (cm⁻¹)'));
    const points=thin(view,Math.ceil(2*pw)),path=points.map(([x,y],i)=>`${i?'L':'M'}${xx(x).toFixed(2)},${yy(y).toFixed(2)}`).join(' '),trace=el('g',{'clip-path':'url(#plotclip)'});
    trace.append(el('path',{d:`${path} L${xx(points.at(-1)[0])},${yy(0)} L${xx(points[0][0])},${yy(0)}Z`,fill:'url(#fill)'}),el('path',{d:path,fill:'none',stroke:'#e66b30','stroke-width':2.05,'stroke-linejoin':'round'}));
    svg.append(trace);
    if(state.labels){
      const marks=state.bands.filter(b=>b.enabled&&b.lo>=source[0][0]&&b.hi<=source.at(-1)[0]).map(b=>{
        let best=lower(source,b.lo);
        for(let i=best+1;i<source.length&&source[i][0]<=b.hi;i++)if(source[i][1]>source[best][1])best=i;
        return source[best];
      }).filter(Boolean).sort((a,b)=>b[1]-a[1]);
      const occupied=[];
      for(const [nm,y] of marks){
        const x=axis==='nm'?nm:1e7/nm,px=xx(x),py=yy(y);
        if(x<xlo||x>xhi||occupied.length>=(w<450?4:6)||occupied.some(v=>Math.abs(v-px)<(w<450?44:58)))continue;
        occupied.push(px);
        const label=`${Math.round(x)}`,bw=label.length*6.9+13,bx=Math.max(pad.l+bw/2,Math.min(w-pad.r-bw/2,px)),by=Math.max(pad.t+1,py-29);
        svg.append(el('line',{x1:px,x2:bx,y1:py-3,y2:by+17,stroke:'#d8ab8a','stroke-dasharray':'2 2'}),el('circle',{cx:px,cy:py,r:2.7,fill:'#e66b30',stroke:'white','stroke-width':1}),el('rect',{x:bx-bw/2,y:by,width:bw,height:17,rx:3,fill:'#fff6eb',stroke:'#f3ddc7'}),el('text',{x:bx,y:by+12,'text-anchor':'middle',fill:'#a55d30','font-size':10.5},label));
      }
    }
    const vline=el('line',{id:'hoverLine',y1:pad.t,y2:h-pad.b,stroke:'#7c898e','stroke-dasharray':'3 3',visibility:'hidden'});
    svg.append(vline);
    tip.hidden=true;
    const ow=overview.clientWidth,oh=overview.clientHeight,mini=thin(all,Math.max(50,ow)),low=Math.min(0,...mini.map(p=>p[1])),high=Math.max(low+.000001,...mini.map(p=>p[1])),outline=mini.map(([x,y],i)=>`${i?'L':'M'}${((x-fullLo)/(fullHi-fullLo)*ow).toFixed(1)},${(oh-2-(y-low)/(high-low)*(oh-4)).toFixed(1)}`).join(' ');
    overview.setAttribute('viewBox',`0 0 ${ow} ${oh}`);
    overview.replaceChildren(el('path',{d:`${outline} L${ow},${oh} L0,${oh}Z`,fill:'#f9d8c4'}),el('path',{d:outline,stroke:'#d99570','stroke-width':1,fill:'none'}));
    document.querySelector('#shadeL').style.width=`${min.value/10}%`;
    document.querySelector('#shadeR').style.width=`${100-max.value/10}%`;
    const range=document.querySelector('#rangeHighlight');
    range.style.left=`${min.value/10}%`;
    range.style.right=`${100-max.value/10}%`;
  }
  function queue(){
    if(!queued){
      queued=true;
      requestAnimationFrame(draw);
    }
  }
  min.addEventListener('input',()=>{
    min.value=Math.min(+min.value,+max.value-15);
    queue();
  });
  max.addEventListener('input',()=>{
    max.value=Math.max(+max.value,+min.value+15);
    queue();
  });
  frame.addEventListener('pointermove',e=>{
    if(!geom)return;
    const {xx,yy,xlo,xhi,pad,pw,ph}=geom,r=frame.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,line=svg.querySelector('#hoverLine');
    if(!line)return;
    if(mx<pad.l||mx>pw+pad.l||my<pad.t||my>ph+pad.t){
      tip.hidden=true;
      line.setAttribute('visibility','hidden');
      return;
    }
    const target=xlo+(mx-pad.l)/pw*(xhi-xlo),i=Math.min(all.length-1,lower(all,target));
    const [vx,vy]=i>0&&target-all[i-1][0]<all[i][0]-target?all[i-1]:all[i];
    line.setAttribute('x1',xx(vx));
    line.setAttribute('x2',xx(vx));
    line.setAttribute('visibility','visible');
    tip.hidden=false;
    tip.textContent=`${vx.toFixed(1)} ${axis==='nm'?'nm':'cm⁻¹'} · ${vy.toFixed(4)} Abs.`;
    tip.style.left=`${Math.max(2,Math.min(mx+10,r.width-tip.offsetWidth-3))}px`;
    tip.style.top=`${Math.max(2,Math.min(yy(vy)-32,r.height-tip.offsetHeight))}px`;
  });
  frame.addEventListener('pointerleave',()=>{
    tip.hidden=true;
    svg.querySelector('#hoverLine')?.setAttribute('visibility','hidden');
  });
  new ResizeObserver(queue).observe(frame);
  return {draw:queue,reset(){
    min.value=0;
    max.value=1000;
    queue();
  }};
}
