(()=>{
const PROF=[[0.0,293],[0.0068,302],[0.0139,307],[0.0214,312],[0.0289,315],[0.0361,317],[0.0447,322],[0.0517,328],[0.0594,335],[0.0604,339],[0.0636,338],[0.0699,339],[0.0763,345],[0.0821,358],[0.09,374],[0.0971,388],[0.1048,398],[0.1109,404],[0.1176,408],[0.1257,412],[0.1269,414],[0.1282,414],[0.1293,414],[0.1297,415],[0.1304,417],[0.1319,422],[0.1382,428],[0.1462,435],[0.1528,442],[0.1593,450],[0.1673,459],[0.1755,467],[0.1833,475],[0.19,482],[0.1964,489],[0.2042,496],[0.2115,503],[0.2183,510],[0.2261,517],[0.2325,525],[0.2402,533],[0.2469,542],[0.2537,550],[0.2616,557],[0.2683,565],[0.275,573],[0.2834,583],[0.2906,594],[0.2989,603],[0.3058,612],[0.3129,618],[0.3206,622],[0.3252,623],[0.3256,623],[0.3258,623],[0.3261,623],[0.3268,623],[0.3272,623],[0.3277,624],[0.3283,624],[0.329,624],[0.3296,624],[0.33,624],[0.3305,624],[0.3325,625],[0.3393,629],[0.3463,636],[0.3549,646],[0.3622,658],[0.3692,669],[0.3778,678],[0.3852,684],[0.3935,690],[0.401,698],[0.4078,706],[0.413,713],[0.4206,719],[0.4275,726],[0.435,735],[0.4417,744],[0.4493,754],[0.4558,763],[0.4632,772],[0.4712,781],[0.4758,786],[0.4762,790],[0.4765,791],[0.4768,791],[0.4784,790],[0.4787,790],[0.4841,790],[0.4935,790],[0.5024,792],[0.5103,796],[0.5191,801],[0.5267,807],[0.5352,814],[0.5424,821],[0.5497,828],[0.558,835],[0.5651,842],[0.5725,850],[0.5812,855],[0.5845,859],[0.5863,861],[0.5869,863],[0.5873,864],[0.588,865],[0.5887,865],[0.5892,866],[0.5895,867],[0.5897,868],[0.5946,869],[0.603,869],[0.6115,869],[0.6214,868],[0.6296,870],[0.6378,871],[0.6475,873],[0.6558,875],[0.6654,876],[0.6738,877],[0.6819,878],[0.69,882],[0.6945,891],[0.7009,904],[0.7078,919],[0.7143,930],[0.7227,937],[0.7247,941],[0.7248,942],[0.725,942],[0.7258,943],[0.7262,944],[0.7292,946],[0.7366,949],[0.7445,953],[0.7519,957],[0.7595,961],[0.7674,965],[0.7741,968],[0.7811,972],[0.7899,978],[0.7974,984],[0.8066,990],[0.8136,997],[0.8206,1003],[0.8283,1008],[0.8354,1011],[0.8418,1015],[0.8499,1018],[0.8567,1022],[0.8648,1026],[0.8731,1030],[0.8807,1033],[0.8885,1037],[0.895,1040],[0.9008,1042],[0.9039,1044],[0.9043,1044],[0.9045,1044],[0.9046,1044],[0.905,1044],[0.9054,1044],[0.9065,1044],[0.907,1044],[0.9075,1047],[0.9101,1052],[0.9149,1061],[0.9199,1071],[0.924,1080],[0.9292,1089],[0.9338,1097],[0.9387,1104],[0.9445,1113],[0.949,1120],[0.9527,1130],[0.9565,1139],[0.9607,1149],[0.9636,1161],[0.9677,1172],[0.9712,1184],[0.9753,1196],[0.979,1206],[0.9849,1217],[0.9898,1225],[0.991,1230],[0.9912,1233],[0.9913,1233],[0.9914,1234],[0.9921,1234],[0.9937,1235],[0.9948,1236],[0.9955,1236],[0.9961,1236],[0.9981,1236],[0.9986,1236],[0.9992,1236],[0.9994,1236],[0.9998,1236],[1.0,1236],[1,1236]], KM=11.8, T0='02h30', T1='06h38';
const sec=document.querySelector('.section_home-trail'); if(!sec||sec.dataset.subida) return; sec.dataset.subida=1;
const $=(s,r=sec)=>r.querySelector(s), $$=(s,r=sec)=>[...r.querySelectorAll(s)];
const stg=$('.home-trail_sticky'),track=$('.home-trail_track'),svg=$('.home-trail_svg'),base=$('.home-trail_path-base'),prog=$('.home-trail_path-light'),lamp=$('.home-trail_lamp'),beats=$$('.home-trail_item'),end=$('.home-trail_end');
ScrollTrigger.getAll().filter(s=>s.trigger===sec).forEach(s=>{if(s.animation)s.animation.progress(0).kill();s.kill()});
gsap.set([track,lamp],{clearProps:'transform'});
const st=document.createElement('style');st.textContent=[
'.sb_ground{fill:rgb(246 248 243 / .035);stroke:none}',
'.sb_hud{position:absolute;right:var(--gx);top:calc(var(--nav) + clamp(28px,5vh,64px));z-index:3;display:flex;gap:clamp(24px,3vw,56px);align-items:flex-end;color:var(--w);pointer-events:none;font-variant-numeric:tabular-nums}',
'.sb_hud div{display:grid;gap:6px}',
'.sb_hud small{font:500 12px/1 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:rgb(246 248 243 / .5)}',
'.sb_hud b{font:800 clamp(34px,3.6vw,64px)/.9 var(--exo);letter-spacing:-.02em}',
'.sb_hud b i{font-style:normal;font-size:.42em;letter-spacing:0;margin-left:.15em;color:rgb(246 248 243 / .55)}',
'.sb_mark{position:absolute;font:500 12px/1.35 var(--sans);letter-spacing:.04em;text-transform:uppercase;color:rgb(246 248 243 / .5);white-space:nowrap;transform:translate(0,14px)}',
'.sb_mark.is-top{transform:translate(-100%,16px);text-align:right}',
'.sb_mark strong{display:block;font-weight:600;color:var(--lamp)}',
'@media (max-width:899px){.sb_hud,.sb_mark,.sb_ground{display:none}}'].join('\n');
document.head.appendChild(st);
const hud=document.createElement('div');hud.className='sb_hud';hud.setAttribute('aria-hidden','true');
hud.innerHTML='<div><small>Altitude</small><b class="sb_alt">293<i>m</i></b></div><div><small>Percorrido</small><b class="sb_km">0,0<i>km</i></b></div>';stg.appendChild(hud);
const ground=document.createElementNS('http://www.w3.org/2000/svg','path');ground.setAttribute('class','sb_ground');svg.insertBefore(ground,svg.firstChild);
const m0=document.createElement('div'),m1=document.createElement('div');m0.className='sb_mark';m1.className='sb_mark is-top';
m0.innerHTML='<strong>A ponte</strong>293 m · '+T0;m1.innerHTML='<strong>Colcurinho</strong>1236 m · '+T1;track.append(m0,m1);
const altEl=$('.sb_alt',hud),kmEl=$('.sb_km',hud);
const eAt=f=>{let i=PROF.findIndex(p=>p[0]>=f);if(i<=0)return PROF[0][1];const a=PROF[i-1],b=PROF[i];return a[1]+(b[1]-a[1])*((f-a[0])/((b[0]-a[0])||1))};
let dist=0,xs=[],X0=0,X1=0,W=0,H=0;
const yOf=e=>H*(.64-(e-293)/(1236-293)*.42);
function build(){
 W=track.offsetWidth;H=stg.offsetHeight;const vw=stg.offsetWidth;
 svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('width',W);svg.setAttribute('height',H);
 X0=vw*.5;X1=W-vw*.18;
 const P=PROF.map(p=>[X0+p[0]*(X1-X0),yOf(p[1])]);
 const d='M0 '+yOf(293).toFixed(1)+' L'+P.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' L')+' L'+W+' '+P[P.length-1][1].toFixed(1);
 base.setAttribute('d',d);prog.setAttribute('d',d);
 ground.setAttribute('d',d+' L'+W+' '+H+' L0 '+H+' Z');
 beats.forEach(b=>{b.classList.remove('is-up');b.classList.add('is-down')});
 xs=beats.map(b=>{const x=b.offsetLeft,f=Math.min(1,Math.max(0,(x-X0)/(X1-X0)));b.style.setProperty('--y',yOf(eAt(f))+'px');return x});
 end.style.setProperty('--ye',(yOf(eAt(Math.min(1,(end.offsetLeft+70-X0)/(X1-X0))))+84)+'px');
 m0.style.left=X0+'px';m0.style.top=yOf(293)+'px';m1.style.left=X1+'px';m1.style.top=yOf(1236)+'px';
 dist=Math.max(0,W-vw);sec.style.height=(H+dist)+'px';
}
build();
const tl=gsap.timeline({defaults:{ease:'none',duration:1}}).to(track,{x:()=>-dist},0).fromTo(prog,{drawSVG:'0%'},{drawSVG:'100%'},0).to(lamp,{motionPath:{path:prog,align:prog,alignOrigin:[.5,.5]}},0);
ScrollTrigger.create({trigger:sec,start:'top top',end:'bottom bottom',scrub:.5,animation:tl,invalidateOnRefresh:true,onRefreshInit:build,
});
tl.eventCallback('onUpdate',()=>{const lx=gsap.getProperty(lamp,'x');beats.forEach((b,i)=>b.classList.toggle('on',lx>=xs[i]-10));
  const f=Math.min(1,Math.max(0,(lx-X0)/(X1-X0)));altEl.firstChild.nodeValue=Math.round(eAt(f));kmEl.firstChild.nodeValue=(f*KM).toFixed(1).replace('.',',');});
ScrollTrigger.refresh();
window.__sb={sec};
})();
