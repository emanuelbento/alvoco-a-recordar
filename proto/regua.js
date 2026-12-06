(()=>{
const sec=document.querySelector('.section_home-year'); if(!sec||sec.querySelector('.yr')) return;
const list=sec.querySelector('.home-year_list'), items=[...list.querySelectorAll('.home-year_item')];
const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const DIM=[31,28,31,30,31,30,31,31,30,31,30,31];
const pos=(m,d)=>{let t=0;for(let i=0;i<m-1;i++)t+=DIM[i];return (t+d-1)/365*100};
const ev=items.map(i=>{const date=i.querySelector('.home-year_date').textContent.trim(),m=+i.dataset.mes,dm=date.match(/(\d{1,2}) de/),ou=/ ou /.test(date);
 const d=dm?+dm[1]:ou?DIM[m-1]:15;
 return {m,d,x:pos(m,d),date,title:i.querySelector('.home-year_title').textContent.trim(),desc:i.querySelector('.home-year_description').textContent.trim(),href:i.querySelector('a').getAttribute('href')}});
// lanes: events closer than 4% go up a lane
const now=new Date(),tx=pos(now.getMonth()+1,now.getDate());
let next=ev.findIndex(e=>e.x>tx); if(next<0)next=0;
const css=`
.yr{margin-top:var(--s5);--h:clamp(150px,13vw,200px)}
.yr_scroll{overflow:visible}
.yr_ruler{position:relative;height:var(--h);border-bottom:1.5px solid currentColor;margin-bottom:44px;touch-action:pan-y}
.yr_weeks{position:absolute;left:0;right:0;bottom:0;height:9px;background:repeating-linear-gradient(90deg,currentColor 0 1px,transparent 1px calc(100%/52));opacity:.28;transform-origin:0 50%}
.yr_month{position:absolute;bottom:0;width:0;height:22px;border-left:1px solid currentColor;transform-origin:50% 100%}
.yr_month span{position:absolute;top:calc(100% + 12px);left:0;font:600 12px/1 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--t-2);white-space:nowrap}
.yr_pin{all:unset;position:absolute;bottom:0;width:0;cursor:pointer;height:calc(48px + var(--lane)*46px)}
.yr_pin::before{content:"";position:absolute;left:-.75px;bottom:0;top:0;width:1.5px;background:currentColor;opacity:.4;transition:opacity .3s,background-color .3s}
.yr_pin b{position:absolute;bottom:calc(100% + 8px);left:-1px;font:800 clamp(12px,.9vw,15px)/1 var(--exo);text-transform:uppercase;letter-spacing:.01em;white-space:nowrap;opacity:.45;transition:opacity .3s,color .3s}
.yr_pin.is-r b{left:auto;right:-1px}
.yr_pin:hover b,.yr_pin:focus-visible b{opacity:.85}
.yr_pin.is-on::before{opacity:1;background:var(--v)}
.yr_pin.is-on b{opacity:1;color:var(--v)}
.yr_pin:focus-visible{outline:none}.yr_pin:focus-visible b{outline:2px solid var(--v);outline-offset:4px}
.yr_needle{position:absolute;left:0;bottom:-6px;top:0;width:0;pointer-events:none}
.yr_needle::before{content:"";position:absolute;left:-1.5px;top:0;bottom:0;width:3px;background:var(--v)}
.yr_needle::after{content:"";position:absolute;left:-6px;bottom:-6px;width:12px;height:12px;border-radius:50%;background:var(--v)}
.yr_today{position:absolute;bottom:0;width:0;height:100%;pointer-events:none}
.yr_today::before{content:"";position:absolute;left:0;top:0;bottom:0;border-left:1px dashed var(--t-3)}
.yr_today span{position:absolute;top:0;left:8px;font:600 11px/1 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--t-3);white-space:nowrap}
.yr_today.is-r span{left:auto;right:8px}
.yr_detail{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,7fr) minmax(0,4fr);gap:var(--gap);align-items:end}
.yr_date{font:800 clamp(15px,1.25vw,21px)/1.1 var(--exo);text-transform:uppercase;color:var(--v);align-self:start;padding-top:.6em}
.yr_title{font:800 clamp(40px,5.4vw,100px)/.94 var(--exo);text-transform:uppercase;letter-spacing:-.025em;margin:0;overflow:hidden;padding:.1em 0 .14em;min-height:calc(2*.94em + .24em);display:flex;align-items:flex-end}
.yr_title span{display:block}
.yr_side{display:grid;gap:18px;justify-items:start}
.yr_desc{font-size:16px;line-height:1.5;color:var(--t-2);margin:0;max-width:40ch}
.yr_link{font:600 15px/1 var(--sans);color:inherit;text-decoration:none;border-bottom:1.5px solid currentColor;padding-bottom:4px}
@media (max-width:991px){
 .yr_scroll{overflow-x:auto;overflow-y:hidden;margin-inline:calc(var(--gx)*-1);padding-inline:var(--gx);scrollbar-width:none;padding-top:8px}
 .yr_scroll::-webkit-scrollbar{display:none}
 .yr_ruler{width:260vw}
 .yr_detail{grid-template-columns:1fr;gap:14px;align-items:start}
 .yr_date{padding-top:0}
 .yr_title{min-height:0}
}
@media (prefers-reduced-motion:reduce){.yr *{transition:none!important}}
`;
const st=document.createElement('style');st.id='yr-css';st.textContent=css;document.head.appendChild(st);
const w=document.createElement('div');w.className='yr';
w.innerHTML=`<div class="yr_scroll"><div class="yr_ruler" role="tablist" aria-label="Atividades ao longo do ano">
<div class="yr_weeks"></div>
${MES.map((n,i)=>`<i class="yr_month" style="left:${pos(i+1,1)}%"><span>${n}</span></i>`).join('')}
<div class="yr_today${tx>85?' is-r':''}" style="left:${tx}%"><span>Hoje</span></div>
${ev.map((e,k)=>`<button class="yr_pin${e.x>80?' is-r':''}" role="tab" aria-selected="false" id="yrp${k}" style="left:${e.x}%"><b>${e.title}</b></button>`).join('')}
<div class="yr_needle"></div></div></div>
<div class="yr_detail" role="tabpanel" aria-live="polite"><div class="yr_date"></div><h3 class="yr_title"><span></span></h3><div class="yr_side"><p class="yr_desc"></p><a class="yr_link" href="/agenda">Ver na agenda</a></div></div>`;
list.after(w); list.hidden=true;
const pins=[...w.querySelectorAll('.yr_pin')];
const lay=()=>{const occ=[];pins.forEach(p=>{const b=p.querySelector('b'),r=b.getBoundingClientRect(),a=r.left-12,z=r.right+12;let l=0;while(occ.some(o=>o.l===l&&a<o.z&&z>o.a))l++;occ.push({l,a,z});p.style.setProperty('--lane',l)})};
pins.forEach(p=>p.style.setProperty('--lane',0));lay();addEventListener('resize',()=>{pins.forEach(p=>p.style.setProperty('--lane',0));lay()});
const _p=pins,nd=w.querySelector('.yr_needle'),ru=w.querySelector('.yr_ruler'),sc=w.querySelector('.yr_scroll');
const D={date:w.querySelector('.yr_date'),t:w.querySelector('.yr_title span'),desc:w.querySelector('.yr_desc'),a:w.querySelector('.yr_link')};
const g=window.gsap; let cur=-1;
function set(k,inst){ if(k===cur)return; const dir=k>cur?1:-1; cur=k; const e=ev[k];
 pins.forEach((p,i)=>{p.classList.toggle('is-on',i===k);p.setAttribute('aria-selected',i===k)});
 const fill=()=>{D.date.textContent=e.date+(k===next?'  ·  a seguir':'');D.t.textContent=e.title;D.desc.textContent=e.desc;D.a.href=e.href};
 if(inst||!g){nd.style.left=e.x+'%';fill();return}
 g.to(nd,{left:e.x+'%',duration:.9,ease:'expo.out',overwrite:true});
 g.timeline({overwrite:true}).to([D.t,D.date,D.desc],{yPercent:-dir*40,opacity:0,duration:.18,ease:'power2.in'})
  .add(fill).fromTo(D.t,{yPercent:dir*100,opacity:1},{yPercent:0,duration:.7,ease:'expo.out'})
  .fromTo([D.date,D.desc],{yPercent:dir*30,opacity:0},{yPercent:0,opacity:1,duration:.6,ease:'expo.out',stagger:.04},'<.05');
 if(sc.scrollWidth>sc.clientWidth){const px=ru.offsetWidth*e.x/100-sc.clientWidth/2;sc.scrollTo({left:px,behavior:'smooth'})}
}
pins.forEach((p,i)=>{p.addEventListener('click',()=>set(i));p.addEventListener('focus',()=>set(i))});
ru.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const k=(cur+(e.key==='ArrowRight'?1:-1)+ev.length)%ev.length;pins[k].focus()}});
if(matchMedia('(hover:hover)').matches) ru.addEventListener('pointermove',e=>{const r=ru.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*100;let b=0,bd=1e9;ev.forEach((v,i)=>{const d=Math.abs(v.x-x);if(d<bd){bd=d;b=i}});set(b)});
// entry: ruler draws, needle travels from "hoje" to the next activity
set(next,true);
if(g&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
 const months=w.querySelectorAll('.yr_month'),labels=w.querySelectorAll('.yr_pin');
 g.set(w.querySelector('.yr_weeks'),{scaleX:0});g.set(months,{scaleY:0});g.set(labels,{opacity:0,y:12});g.set(nd,{left:tx+'%',opacity:0});
 const play=()=>{g.timeline()
  .to(w.querySelector('.yr_weeks'),{scaleX:1,duration:1.4,ease:'expo.inOut'})
  .to(months,{scaleY:1,duration:.6,ease:'expo.out',stagger:.05},'<.2')
  .to(labels,{opacity:1,y:0,duration:.6,ease:'expo.out',stagger:.06},'<.3')
  .to(nd,{opacity:1,duration:.2},'<.2')
  .to(nd,{left:ev[next].x+'%',duration:1.2,ease:'expo.inOut'},'<')};
 const io=new IntersectionObserver(([en])=>{if(en.isIntersecting){io.disconnect();play()}},{rootMargin:'0px 0px -25% 0px'});io.observe(w);
}
window.__yr={set,ev};
})();
