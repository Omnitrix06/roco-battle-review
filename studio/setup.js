// 配队与复盘使用同一套 60 级面板刻度。
window.setupTeams=({root,db,esc,start})=>{
 const q=s=>root.querySelector(s);
 const panel=document.createElement('section');panel.id='builder';panel.hidden=true;root.append(panel);
 const key='replay.lastSquad.v1';
 let saved=null,source=null;
 try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 const nats=natures.map(n=>`<option value="${n.name}">${n.name}　↑${stats[n.up]} ↓${stats[n.down]}</option>`).join('');
 panel.innerHTML=`<div class="builderInner">
 <div class="builderTitle"><div><small>手动复盘　 /　 60 级</small><h1>配置双方阵容</h1></div>
 <button id="restore">沿用我方阵容</button><button id="readSave">读取存档</button>
 <button id="backToGame">返回对局</button><button id="begin">开始对局 →</button></div>
 ${[0,1].map(s=>`<section class="squad ${s?'awayTeam':''}">
 <div class="sideTitle"><b>${s?'对手':'我方'}</b><span id="ready${s}">0 / 6</span>${s?'只需选择宠物。已知的性格和加点可提前填写，留空项随对局推算。':'每只选择一种性格、三项加点。点击首发切换开场宠物。'}</div>
 <div class="teamGrid">${Array.from({length:6},(_,j)=>{
  const i=6*s+j;
  return `<div class="member" data-slot="${i}">
   <div class="petHead"><span class="face"></span><div><label><input type="radio" name="first${s}" value="${i}"> 首发</label><div class="fullHP"></div></div></div>
   <input list="pets" class="species" aria-label="${s?'对手':'我方'}第${j+1}只" placeholder="搜索宠物" autocomplete="off">
   <select class="temper" aria-label="性格"><option value="">${s?'性格 ？':'选择性格'}</option>${nats}</select>
   <div class="traits">${stats.map((stat,k)=>`<button data-k="${k}">${stat}</button>`).join('')}</div>
  </div>`}).join('')}</div></section>`).join('')}
 <div class="builderBottom"><span id="setupHint" role="status"></span><button id="newSquad">另开一局</button><button id="setupFile">＋ 选择录像（可选）</button></div></div>`;
 const cards=[...panel.querySelectorAll('.member')];
 const get=(el,s)=>el.querySelector(s);
 const hint=t=>q('#setupHint').textContent=t;
 function paint(el){
  const i=+el.dataset.slot,n=get(el,'.species').value.trim(),pet=Object.hasOwn(db.pets,n)&&db.pets[n],icon=db.icons[n]||db.icons[n.split('（')[0]];
  const nat=natures.find(x=>x.name===get(el,'.temper').value);
  const selected=[...el.querySelectorAll('.point')].map(b=>+b.dataset.k);
  const hpSign=nat?.up===0?1:nat?.down===0?-1:0;
  const hp=pet&&nat&&(i<6||selected.length===3||selected.includes(0))&&scale('hp',pet[1][0]).find(x=>x.pt===selected.includes(0)&&x.sign===hpSign).v;
  get(el,'.fullHP').textContent='生命 '+(hp||'？');
  get(el,'.face').innerHTML=pet&&icon?`<img src="/图标库/${esc(icon)}" alt="">`:String(i%6+1).padStart(2,'0');
  el.classList.toggle('ready',!!pet&&(i>=6||!!nat&&selected.length===3));
  el.querySelectorAll('[data-k]').forEach((b,k)=>{
   b.setAttribute('aria-pressed',String(selected.includes(k)));
   b.textContent=stats[k]+(nat?.up===k?'↑':nat?.down===k?'↓':'');
  });
  q('#ready'+Number(i>=6)).textContent=cards.slice(i<6?0:6,i<6?6:12).filter(c=>c.classList.contains('ready')).length+' / 6';
 }
 function populate(el,i,data){
  const pin=data?.pins?.[i],n=data?.names?.[i]||'';
  get(el,'.species').value=n;get(el,'.temper').value=pin?.nature||'';
  get(el,'input[type=radio]').checked=(data?.lead?.[+(i>=6)]??(i<6?0:6))===i;
  el.querySelectorAll('[data-k]').forEach((b,k)=>b.classList.toggle('point',pin?.iv?.[k]===true));
  paint(el);
 }
 const normal='点击加点项选中或取消。未确定的对手配置显示为 ？';
 function open(data){
  source=data||null;
  panel.hidden=false;panel.scrollTop=0;hint(normal);
  cards.forEach((el,i)=>populate(el,i,source));
  q('#restore').disabled=!saved;
  q('#backToGame').hidden=!window.reviewData;
  q('#begin').textContent=source?'应用修改 →':'开始对局 →';
  q('#newSquad').hidden=!source;
 }
 panel.oninput=e=>{const el=e.target.closest('.member');if(el){paint(el);hint(normal)}};
 panel.addEventListener('click',e=>{
  const b=e.target.closest('[data-k]');if(!b)return;
  const el=b.closest('.member');
  if(!b.classList.contains('point')&&el.querySelectorAll('.point').length>=3){hint('最多三项加点，请先取消一项。');return}
  b.classList.toggle('point');paint(el);hint(normal);
 });
 q('#restore').onclick=()=>cards.slice(0,6).forEach((el,i)=>populate(el,i,saved));
 q('#setupFile').onclick=()=>q('#video').click();
 q('#readSave').onclick=()=>q('#import').click();
 q('#newSquad').onclick=()=>{open(null);q('#restore').click()};
 q('#backToGame').onclick=()=>panel.hidden=true;
 q('#begin').onclick=()=>{
  try{
   const names=cards.map(el=>get(el,'.species').value.trim()),pins={},moves={},hp=Array(12).fill(0);
   cards.forEach((el,i)=>{
    const n=names[i],where=(i<6?'我方':'对手')+'第 '+(i%6+1)+' 只';
    if(!Object.hasOwn(db.pets,n)){get(el,'.species').focus();throw Error(where+'请选择图鉴内的宠物')}
    const nature=get(el,'.temper').value,pt=[...el.querySelectorAll('[data-k]')].map(b=>b.classList.contains('point')),cnt=pt.filter(Boolean).length;
    if(i<6&&(!nature||cnt!==3))throw Error(where+' '+n+' 需要选择性格和三项加点');
    const same=n===source?.names?.[i],prev=same&&source?.pins?.[i];
    const iv=pt.map((v,k)=>v?true:cnt===3?false:prev?.iv?.[k]===false&&Object.values(prev.iv).filter(Boolean).length!==3?false:null);
    if(nature||iv.some(v=>v!=null))pins[i]={nature,iv};
    if(same)hp[i]=source.hp[i];
    if(same&&source.moves?.[i])moves[i]=source.moves[i];
    else if(!source&&i<6&&saved?.names?.[i]===n&&saved.moves?.[i])moves[i]=saved.moves[i];
   });
   const lead=[0,1].map(s=>+q('[name=first'+s+']:checked').value);
   const next={...source,board:true,names,pins,hp,moves,lead,intro:source?.intro||0,rows:source?.rows||[]};
   if(source&&names.some((n,i)=>n!==source.names[i]&&next.rows.some(r=>r.p===i||r.target===i)))throw Error('这只宠物已有事件，请先删除相关记录或另开一局。');
   const test=buildMatch(db,next,'',0);createSolver(test)(0);
   start(next,!!source);remember(next);panel.hidden=true;
  }catch(e){hint(e.message)}
 };
 function remember(data){
  saved={names:data.names.slice(0,6),lead:[data.lead[0]],pins:{},moves:{}};
  for(let i=0;i<6;i++){saved.pins[i]=data.pins?.[i];saved.moves[i]=data.moves?.[i]}
  try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
 }
 return {open,remember,hide:()=>panel.hidden=true,visible:()=>!panel.hidden,file:s=>q('#setupFile').textContent=s};
};
