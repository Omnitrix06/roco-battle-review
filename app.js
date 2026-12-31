"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const video=$('#video'), modal=$('#dialog'), seek=$('#seek');
const offline=!!window.reviewSource.board;
let cursor=custom.seek||0;
if(!offline){
 document.body.classList.add('cast');
 video.addEventListener('loadedmetadata',()=>{
  if(video.videoWidth&&video.videoHeight)document.documentElement.style.setProperty('--source-ratio',video.videoWidth+'/'+video.videoHeight);
 });
 video.src=custom?.url||video.dataset.video;
}
else document.body.classList.add('liveBoard');
if(!window.reviewSource.sample){
 video.removeAttribute('poster');
 document.title='洛克复盘'; $('footer span').textContent='本地录像';$('#player').setAttribute('aria-label','本地对局录像');
 $('.selectionBG').remove();
 $('#opening').classList.add('matchView');
 $('#opening').style.background='linear-gradient(82deg,#126398 49.5%,#172435 49.6% 50.5%,#a54813 50.6%)';
 }
video.addEventListener('loadedmetadata',()=>jumpTo(custom.seek||0),{once:true});
const icon=name=>`<svg aria-hidden="true" class="ico"><use href="#i-${name}"/></svg>`;
const pic=(name,cls='')=>(custom.icons[name]?`<img class="${cls}" src="${custom.icons[name]}" alt="">`:`<b>${name[0]}</b>` );
const portrait=(p,down=false)=>`<span class="portrait${down?' defeated':''}">${pic(p)}</span>`;
const pad=n=>String(n).padStart(2,'0');
const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
const stamp=t=>clock(t)+(Number.isInteger(t)?'':(t%1).toFixed(2).slice(1).replace(/0$/,''));
const duration=()=>offline?Math.max(1,...project.rows.map(r=>r.t)):video.duration||420.87;
const wiki=p=>'https://wiki.biligame.com/nrc/'+encodeURIComponent(p==='岚鸟'?'岚鸟（春天的样子）':p);
const link=(url,name)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
let castlog,historyRows,first,renderTimes,broadcasts;
const tNow=()=>offline?cursor:video.currentTime||0;
window.reviewClock=tNow;
const lastBefore=(rows,t)=>rows.filter(r=>r.t<=t).at(-1);
let state='',playing=false;
function refreshLogs(){
castlog=events.map(e=>{
 const index=events.filter(a=>a.t<=e.t&&a.pet===e.pet&&a.skill===e.skill).length;
 const kind=e.skill==='聚能'?'通用行动':index===1?'新技能':'再次使用';
 let note=effects[e.skill];
 
 return {...e,kind,index,note,title:e.pet+' · '+e.skill};
});
historyRows=notes.map(([t,kind,note])=>({t,kind,note})).concat(castlog).sort((a,b)=>a.t-b.t);
first=castlog.filter(r=>r.kind==='新技能');
renderTimes=[...new Set([...tests.map(r=>r[0]),...powerEvents.map(r=>r.t),...historyRows.map(r=>r.t),...sides.flat().map(r=>r[0]),...clues.map(r=>r.t),...vitalLog.map(r=>r.t),...ownCasts.map(r=>r.t),...Object.values(defeats),...slowWindows.flat(),...openingPairs.map(r=>r.start),0,7,14,introEnd])].sort((a,b)=>a-b);
const banners=[];
broadcasts=[...vitalLog.filter(r=>r.t&&healthTrace[r.p].some(row=>row[0]===r.t)).map(r=>({t:r.t,kind:r.p,note:r.detail+'　·　'+r.label})),...historyRows,...banners,...powerEvents,...vitalLog.filter(r=>r.switchNote).map(r=>({t:r.t,kind:r.p,note:r.switchNote}))].sort((a,b)=>a.t-b.t);
}
refreshLogs();
function hearts(list,t){
 const count=4-list.filter(p=>isOut(p,t)).length;
 return [1,2,3,4].map(i=>'<span class="'+(i>count?'empty':'')+'">'+icon('heart')+'</span>').join('');
}
function usageAt(p,t){
 return (myTeam.includes(p)?ownCasts:events).filter(e=>e.pet===p&&e.t<=t);
}
function slot(p,s,seen){
 if(!s&&window.reviewSource.manual&&!document.body.classList.contains('clean'))return '<button class="slot" aria-label="添加技能"><div class="unknown">＋</div></button>';
 if(!s)return '<div class="slot" aria-label="未见技能"><div class="unknown">?</div></div>';
 const label=seen.length?stamp(seen[0].t)+' 首次出现':'查看配招画面';
 return `<button class="slot" data-skill="${s}" data-owner="${p}" title="${s} · ${label}">${pic(s)}<span>${s}</span>${seen.length>1?`<sup>${seen.length}</sup>`:''}</button>`;
}
function statusBadge({name,kind}){
 const key={ice:'冻结',fire:'灼烧',charm:'萌化',check:'萌化'}[kind];
 const tip={exit:'随下场清除或提前结算',keep:'下场保留，回场继续生效',field:'场地印记，换宠保留',history:'已触发的特性记录',note:'录像观察，未确认生效'}[statusPolicy[kind]];
 return '<span class="condition '+kind+'" title="'+tip+'">'+(key&&custom.icons[key]?pic(key):'')+name+'</span>';
}
const barValue=v=>'<span class="barPct" title="'+(v.origin||'未知')+'">'+(v.label==='？'?'？':(v.approx?'≈':'')+(v.observed?v.ratio:Number(v.ratio.toFixed(1)))+'%')+'</span>';
const appearance=(p,t)=>custom.forms?.findLast(f=>f.p===roster.indexOf(p)&&f.t<=t)?.name||p;
function allyCard(p,t){
 const v=vitals(p,t),energy=energyAt(p,t),down=isOut(p,t),here=active(0,t)===p&&!down;
 const state=statusAt(p,t);
 const title=p+' · 生命 '+v.label+' · '+(down?'能量不可用':'能量 '+energy+' / 10')+' · '+state+' '+v.states.map(r=>r.name).join(' ');
 const tags=v.states.map(statusBadge).join('');
 return `<article class="ally ${here?'focused':''} ${down?'out':''}" data-name="${p}">
 <button class="petTop" data-pet="${p}" aria-label="${title}" title="${title}">${portrait(appearance(p,t),down)}
 <div class="meters">
  <div class="allyname"><b>${appearance(p,t).split("（")[0]}</b><em>${state}</em><div class="badges">${tags}</div></div>
  <div class="meter hp"><span>生命</span><div class="bar ${v.ratio<=25?'red':v.ratio<=50?'yellow':''}"><i style="width:${v.ratio}%"></i>${barValue(v)}</div><b class="hpnum">${v.label}</b></div>
  <div class="meter en"><span>能量</span><div class="bar"><i style="width:${down?0:energy*10}%"></i></div><b class="ennum">${down?'—':energy+' / 10'}</b></div>
 </div></button></article>`;
}
function petCard(p,t,mine=false){
 if(mine)return allyCard(p,t);
 const v=vitals(p,t),x=infer(p,t),current=active(1,t)===p,down=isOut(p,t);
 const used=usageAt(p,t),known=window.reviewSource.manual&&!document.body.classList.contains('clean')&&project.moves?.[roster.indexOf(p)]||skillsAt(p,t),extra=false;
 const nature=x.nature||'？',points=x.points?.join('·')||(x.certain.length?x.certain.join('·')+'·？':'？');
 const title=p+' · '+statusAt(p,t)+' · 性格 '+nature+' · 加点 '+points+'。点击查看证据和血量记录';
 const stateText=statusAt(p,t);
 const tags=v.states.map(statusBadge).join('');
 const alert=v.freeze?`<em class="usable">可用 ${v.available??'约'+Math.max(0,Math.round(v.ratio-v.freeze))+'%'}</em>`:'';
 const hpClass=v.ratio<=25?'red':v.ratio<=50?'yellow':'';
 const info=`<button class="petTop" data-pet="${p}" title="${title}" aria-label="${title}">
 <span class="enemyFace">${portrait(appearance(p,t),down)}<em>${stateText}</em></span>
 <div class="vinfo"><div class="who"><b>${appearance(p,t).split("（")[0]}</b><span class="nature">性格 <strong>${nature}</strong></span></div>
 <div class="life"><span class="hpnum">${typeof v.max==="number"?v.label:down?"已倒下":"满血 ？"}</span><span class="invest ${x.points?'known':''}">${x.points?'':'加点 '}<strong>${points}</strong></span></div>
 <div class="bar ${hpClass}" title="${p} · HP ${v.label}${v.freeze?' · 冻结 '+v.freeze+'%':''}"><i style="width:${v.ratio}%"></i><u style="width:${Math.min(v.ratio,v.freeze)}%"></u>${barValue(v)}</div></div></button>`;
 const badges=`<div class="badges">${alert}${tags}</div>`;
 const slots=`<div class="slots">${[0,1,2,3].map(i=>slot(p,known[i],used.filter(e=>e.skill===known[i]))).join('')}</div>`;
 return `<article data-name="${p}" class="petcard ${current&&!down?'focused':''} ${down?'out':''}">${info}${badges}${slots}</article>`;
}
function renderTeam(selector,list,t,mine){
 const el=$(selector);
 for(const [i,p] of list.entries()){
  const html=petCard(p,t,mine),old=el.children[i];
  if(old?.source===html)continue;
  const holder=document.createElement('template');
  holder.innerHTML=html;
  const node=holder.content.firstElementChild;
  node.source=html;
  if(old)old.replaceWith(node);else el.append(node);
 }
}
function logButtons(p,t){
 return vitalLog.filter(r=>r.p===p&&r.t>0&&r.t<=t).map(r=>`<button class="cluerow logrow" data-seek="${r.t+.04}"><time>${stamp(r.t)}</time><span>${r.detail}</span><b>${r.label}</b>${icon('play')}</button>`).join('')||'<p>这一阶段还没有观察到血量或状态变化。</p>';
}


// 开局用原片的选宠画面，依次突出我方每只宠物要看住和避开的对手。
// 竖屏时提供较大的点按区，和选宠画面共用一份对位记录。
function compactPairs(){
 const targetGroup=(list,title)=>list.map(([p,when,tip])=>'<button data-seek="'+(when+.15)+'" aria-label="'+title+p+' · '+tip+'">'+pic(p)+'</button>').join('')||'—';
 $('#compactPairs').innerHTML='<div><b>我方</b><b>看住</b><b>避开</b></div>'+openingPairs.map(r=>
  '<div><button data-pick="'+r.start+'">'+pic(r.pet)+r.pet+'</button><span>'+targetGroup(r.watch,'看住')+'</span><span>'+targetGroup(r.avoid,'避开')+'</span></div>'
 ).join('');
}
let hideOpening=false, shownPair=null;
function showOpening(t){
 if(t>=introEnd)hideOpening=false;
 const show=t<introEnd&&!hideOpening;
 $('#opening').hidden=!show;
 $('#screen').classList.toggle('intro',show);
 $('#introToggle').hidden=t>=introEnd;
 $('#introToggle').textContent=show?'看原片':'看对位';
 $('.layout').classList.toggle('prematch',t<introEnd);
 $('#phaseA').setAttribute('aria-pressed',String(t<introEnd));
 $('#phaseB').setAttribute('aria-pressed',String(t>=introEnd));
 if(!show)return;
 const row=openingPairs.findLast(r=>r.start<=t)||openingPairs[0];
 if(shownPair===row)return;
 shownPair=row;
 $$('#compactPairs [data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.pick===row.start)));
 function line(team,mine){
  return '<div class="lineup '+(mine?'home':'away')+'">'+team.map(p=>{
   const mark=watchList.includes(p)?'保护':breakList.includes(p)?'突破':'';
   const target=row.watch.find(a=>a[0]===p)||row.avoid.find(a=>a[0]===p);
   const kind=mine?(row.pet===p?'picked':''):!target?'':row.watch.includes(target)?'watch':'avoid';
   const action=mine?'data-pick="'+openingPairs.find(o=>o.pet===p).start+'"':target?'data-seek="'+(target[1]+.15)+'"':'data-pet="'+p+'"';
   const desc=mine?'查看'+p+'的对位':target?row.pet+(kind==='watch'?'看住':'避开')+p+' · '+target[2]:p;
   return `<button class="teamPet ${kind}" ${action} title="${desc}" aria-label="${desc}">${pic(p)}
   <span class="selInfo"><strong>${p.split("（")[0]}</strong><small>60级</small><i>${mine?vitals(p,0).label:''}</i></span>
   ${mark?'<b>'+mark+'</b>':''}</button>`;
  }).join('')+'</div>';
 }
 const targets=(kind,label,list)=>`<div class="targets ${kind}"><b>${label}</b>${list.map(([p,when,tip])=>`<button data-seek="${when+.15}" title="${row.pet}${label}${p} · ${tip} · ${stamp(when)}" aria-label="回看${p} · ${tip}">${pic(p)}<span>${p.split("（")[0]}<small>${tip}</small></span></button>`).join('')||'<span class="none">—</span>'}</div>`;
 $('#duel').innerHTML='<div class="phaseName">阵容分析<span>'+pad(openingPairs.indexOf(row)+1)+' / '+pad(openingPairs.length)+'</span></div>'+line(myTeam,true)+line(rival,false)+`<div class="matchRibbon"><div class="lead">${pic(row.pet)}<b>${row.pet.split("（")[0]}</b></div>
 ${targets('watch','看住',row.watch)}${targets('avoid','避开',row.avoid)}</div>`;
}


function update(force=false,t=tNow()){
 const pct=t/duration()*100;
 if(!offline&&$('#matchClock').textContent!==clock(t))$('#matchClock').textContent=clock(t);
 $('#cover').classList.toggle('small',t>0);
 seek.value=t;$('#now').textContent=offline?'第 '+t+' 步':clock(t);
 if(offline)$('#duration').textContent='共 '+Math.max(0,...project.rows.map(r=>r.t))+' 步';
 $('#seekbar').style.setProperty('--progress',pct+'%');
 const signature=renderTimes.findLast(n=>n<=t);
 if(!force&&state===signature)return;
 window.syncCalculator?.(t);
 state=signature;
 showOpening(t);
 const latest=lastBefore(broadcasts,t);
 renderTeam('#allies',myTeam,t,true);
 renderTeam('#deck',rival,t,false);
 const leader=active(0,t);
 $('#fieldMark').hidden=!fieldAt(t)||!!(leader&&vitals(leader,t).ratio);
 $('#myhp').innerHTML=hearts(myTeam,t);
 $('#theirhp').innerHTML=hearts(rival,t);
 for(const [side,selector] of ['#myPower','#theirPower'].entries()){
  const b=$(selector),counts=powerCounts(side,t);
  b.innerHTML=Object.entries(counts).map(([key,n])=>'<span class="'+(n?'spent':'')+'">'+key+' <b>'+n+'</b>次</span>').join('');
  b.title=powerTitle(side,t)+' · 点击查看使用记录';
  b.setAttribute('aria-label',b.title);
 }
 $('#count').textContent='已见 '+first.filter(e=>e.t<=t).length+' 个技能';
 $('#live').innerHTML=`<b>${latest.title||latest.kind}</b><span>${latest.note}</span>`;
 $('#jump').innerHTML=events.some(e=>e.t>t+.04)?'下一次出招'+icon('right'):t<(custom?duration()-.2:412.5)?'查看结局'+icon('right'):icon('refresh')+'回到开局';
 $$('#ticks i').forEach((tick,i)=>tick.classList.toggle('past',first[i].t<=t));
}
function openDialog(html){
 if(!modal.open){playing=!video.paused;video.pause();modal.showModal()}
 $('#dialogBody').innerHTML=html;
 modal.scrollTop=0;
}
function closeDialog(resume=true){
 modal.close();if(playing&&resume)video.play().catch(()=>{});playing=false;
}
function showPet(p,whole){
 const t=whole?Infinity:tNow(),x=infer(p,t), mine=myTeam.includes(p);
 const usage=usageAt(p,t);
 const history=[...new Set(usage.map(e=>e.skill))].map(s=>`<div class="skillRow">${s==='聚能'?icon('refresh'):pic(s)}${s}${s==='聚能'?'（通用）':''}${usage.filter(e=>e.skill===s).map(e=>`<button data-seek="${e.t+.18}">${stamp(e.t)} ${icon('play')}</button>`).join('')}</div>`).join('');
 const verdict='性格　'+(x.nature||'？')+'　　 加点　'+(x.points?.join('、')||'？');
 openDialog(`<div class="modalTitle">${portrait(p,isOut(p,t))}<div><h2>${p}${p==='岚鸟'?' · 春天的样子':''}</h2><div class="helptext">${mine?'我方':'对手'}　${dex[p][0]}系　·　${whole?'全局证据':'当前 '+clock(t)}</div></div></div>
 <div class="scope"><span>生命 <b>${vitals(p,t).label}</b>　${mine?'能量 '+(vitals(p,t).ratio?energyAt(p,t)+' / 10':'—')+'　':''}${vitals(p,t).states.map(r=>r.name).join(' · ')}</span>
 <button data-pet="${p}" data-whole="${whole?'no':'yes'}">${whole?'只看到当前':'查看全场'}</button></div>
 <div class="callout">${verdict}</div>
 <p>${x.summary}</p>${x.fitNote?`<p class="helptext">${x.fitNote}</p>`:``}
 <h4>伤害与血量反推 · 点击回看</h4>
 ${x.log.filter(l=>l.b>=0||l.bar||l.warning).map(l=>`<button class="cluerow mathrow" data-seek="${l.t}"><time>${stamp(l.t)}</time><span>${l.text}<br><b>${l.warning||l.detail}</b></span>${icon('play')}</button>`).join('')||'<p>尚未观测到直接伤害或可比较的出手顺序。</p>'}
 <h4>反推面板</h4>
 <div id="statTable"></div>
 <p class="helptext">假设 60 级、五星、成长 50，三项个体各 10，其余为 0。面板不含战斗增益和减益。排除加物防或加魔防的性格，保留减防性格。问号表示无法唯一确定。</p>
 ${mine?`<h4>我方配招</h4><div class="slots mymoves">${loadouts[p][1].map(s=>slot(p,usage.some(e=>e.skill===s)?s:'',usage.filter(e=>e.skill===s))).join('')}</div>`:''}
 <h4>血量、能量与状态变化 <span class="helptext">　点时间回看</span></h4>
 ${logButtons(p,t)}
 ${history?'<h4>已观察到的行动</h4>'+history:''}
 <div class="refs">${link(wiki(p),'Wiki 图鉴')}　${link('https://wiki.biligame.com/rocom/性格','性格表')}　${link('https://loyshowdown.com/app/articles/54192c55-0c93-4cd4-926c-027174b807d5','面板公式')}</div>`);
 $('#statTable').innerHTML='<div class="table">'+stats.map((s,i)=>{
  const sign=x.signs[i];
  return '<div class="'+(sign===1?'up':sign===-1?'down':'')+'"><small>'+s+(sign===1?'↑':sign===-1?'↓':'')+'</small><b>'+(x.calc[i]??'？')+'</b><small>'+(x.iv[i]===true?'已点':x.iv[i]===false?'未点':'？')+'</small></div>';
 }).join('')+'</div>';
}
function showMove(p,s){
 if(myTeam.includes(p)){
  const [frame,,times]=loadouts[p],hits=times[loadouts[p][1].indexOf(s)];
  openDialog(`<div class="modalTitle">${pic(s,'skillIcon')}<div><h2>${s}</h2><span class="helptext">我方 · ${p}　/　出招记录</span></div></div>
  <div class="callout">${ownEffects[s]}</div>
  ${s==='捧杀'?'<p>'+charmNote+' '+link(wiki('萌化'),'萌化机制')+'</p>':''}
  <h4>全场出招</h4>${hits.map(t=>`<button class="cluerow" data-seek="${t+.14}"><time>${stamp(t)}</time>${s} · 出招画面${icon('play')}</button>`).join('')||'<p>画面确认携带，未看到它在本场使用。</p>'}
  <div class="refs">${link(wiki(s),'技能图鉴')}　${link(wiki(p),p+' 图鉴')}</div>`);
  return;
 }
 const list=casts(p,tNow()).filter(r=>r.skill===s);
 openDialog(`<div class="modalTitle">${pic(s,'skillIcon')}<div><h2>${s}</h2><span class="helptext">${p}　·　已观察 ${list.length} 次</span></div></div>
 <div class="callout">${effects[s]}</div><h4>出招画面</h4><p>点击任意一行跳到原片对应位置。</p>
 ${list.map(e=>`<button class="cluerow" data-seek="${e.t+.18}"><time>${stamp(e.t)}</time>${e.pic?'<img class="castpic" src="assets/evidence/'+e.pic+'" alt="出招提示">':s}${icon('play')}</button>`).join('')}
 <div class="refs">${link(wiki(s),'技能图鉴')}　${link(wiki(p),p+' 图鉴')}</div>`);
}
function showMatchups(){
 const rows=matchups.map(([label,a,b,title,detail,t],i)=>'<button class="matchline" data-seek="'+(t+.15)+'"><span class="pair">'+portrait(a)+a+'　对　'+portrait(b)+b+'<time>'+stamp(t)+icon('play')+'</time></span><strong><span class="tag k'+Math.floor(i/2)+'">'+label+'</span>'+title+'</strong><span class="reason">'+detail+'</span></button>').join('');
 return openDialog('<h2>开局对位</h2><p>按双方本系属性相克初筛，未计携带技能、先手与特殊机制。</p>'+rows);
}
function powerTitle(side,t){
 const count=powerCounts(side,t);
 return (side?'对手':'我方')+'　愿力 '+count.愿力+' 次，首领化 '+count.首领化+' 次';
}
function showPowers(side){
 const t=tNow();
 const seen=powerEvents.filter(e=>e.side===side&&e.t<=t);
 const body=seen.map(e=>'<h4>'+stamp(e.t)+'　'+e.pet+' · '+e.kind+'</h4>'+e.evidence.filter(([at])=>at<=t).map(([at,detail])=>'<button class="cluerow" data-seek="'+at+'"><time>'+stamp(at)+'</time>'+detail+icon('play')+'</button>').join('')).join('');
 openDialog('<h2>'+powerTitle(side,t)+'</h2><p>统计到 '+stamp(t)+'。只统计录像中已看到的发动次数，0 表示尚未看到使用。</p>'+body);
}
function showHelp(){
 return openDialog('<h2>查看复盘</h2><p>点宠物查看面板反推与逐条记录。点击技能和时间回看。血条中间显示剩余百分比，≈ 表示估算。指向百分比可查看来源。问号表示仍有多种可能。开局只按本系属性计算牵制关系。点「伤害反推」输入单段伤害和受击前后百分比，点「倍率与加点」可改性格和加点。</p>');
}
function teamReport(){
 const section=(title,team)=>'<h4>'+title+'</h4>'+team.map(p=>{
  const x=infer(p,Infinity);
  return '<button class="summaryRow" data-pet="'+p+'" data-whole="yes">'+portrait(p,isOut(p,Infinity))+'<span><b>'+p+'　'+(x.nature||'性格 ？')+'</b><small>'+x.summary+'</small></span>'+icon('right')+'</button>';
 }).join('');
 openDialog('<h2>全场反推</h2><p>点击宠物查看受击前后血量、物理和魔法伤害。满血 = 实际掉血 ÷ 掉血比例。问号表示证据不足。</p>'+section('我方',myTeam)+section('对手',rival));
}
$('#results').onclick=teamReport;
function overview(){
 return ['## 双方反推','','按游戏画面中的伤害与血量百分比反推满血，再用物理伤害核对物攻和物防，用魔法伤害核对魔攻和魔防。条长估计有误差，保命和过量伤害不用于倒算满血。按 60 级、三项满个体，不考虑加物防、加魔防的性格。问号表示无法唯一确定。','','|阵营|宠物|性格|加点|已知面板或限制|','|---|---|---|---|---|',...roster.map(p=>{
  const x=infer(p,Infinity);
  return '|'+[myTeam.includes(p)?'我方':'对手',p,x.nature||'？',x.points?.join('、')||'？',x.summary].join('|')+'|';
 }),''];
}
function deduction(p){
 const x=infer(p,Infinity);
 return [x.summary,'',...(x.fitNote?[x.fitNote,'']:[]),...x.log.filter(l=>l.b>=0||l.bar||l.warning).map(l=>'- '+stamp(l.t)+' '+l.text+' '+(l.warning||l.detail)),''];
}
function report(){
 return ['# 洛克复盘','',...overview(),'## 对位',...matchups.map(([l,a,b])=>a+' '+l+' '+b),'','## 对战记录',...notes.map(([t,k,n])=>stamp(t)+' '+k+' '+n),'','## 性格与加点',...roster.flatMap(p=>['### '+p,'',...deduction(p)])].join('\n');
}
function save(){
 const href=URL.createObjectURL(new Blob(['\ufeff'+report()],{type:'text/markdown;charset=utf-8'}));
 const a=document.createElement('a');a.href=href;a.download=custom?'洛克复盘.md':'水灵篇_全场战报.md';a.click();setTimeout(()=>URL.revokeObjectURL(href),3000);
}
function jumpTo(t){
 if(modal.open)closeDialog(false);
 if(offline)cursor=Math.round(Math.max(0,Math.min(t,duration())));else video.currentTime=Math.max(0,Math.min(t,duration()));
 update(true);
}
function step(dir){
 if(offline)return jumpTo(tNow()+dir);
 const t=tNow();
 const e=dir===1?events.find(e=>e.t>t+.04):events.filter(e=>e.t<t-.7).at(-1);
 jumpTo(e?e.t+.2:dir===-1?0:t<(custom?duration()-.2:412.5)?(custom?duration()-.1:413):0);
}
function toggle(){
 if(offline)return;
 if(video.paused)video.play().catch(()=>$('#warning').hidden=false);else video.pause();
}
function switchPreview(enable=!document.body.classList.contains('clean')){
 if(offline||(enable&&innerWidth<960))return;
 document.body.classList.toggle('clean',enable);
 update(true);
 if(enable){
  $('#preview').blur();window.scrollTo(0,0);
  if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});
 }else if(document.fullscreenElement===document.documentElement)document.exitFullscreen();
}
window.addEventListener('resize',()=>{if(innerWidth<960&&document.body.classList.contains('clean'))switchPreview(false)});
document.addEventListener('fullscreenchange',()=>{
 if(!document.fullscreenElement&&document.body.classList.contains('clean'))switchPreview(false);
});
$('#fit').onclick=()=>{
 const active=document.body.classList.toggle('fitAll');
 $('#fit').setAttribute('aria-pressed',String(active));
 $('#fit').textContent=active?'放大':'同屏';
 $('#fit').title=active?'放大录像':'缩放到整个窗口，完整显示双方阵容';
 $('#fit').blur();window.scrollTo(0,0);
};
$('#preview').onclick=()=>switchPreview();
$('#screen').ondblclick=()=>{if(document.body.classList.contains('clean'))switchPreview(false)};
function fullscreen(){
 if(document.fullscreenElement)document.exitFullscreen();
 else if($('#player').requestFullscreen)$('#player').requestFullscreen().catch(()=>{});
 else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();
}
function setPlaying(){
 $('#play').innerHTML=icon(video.paused?'play':'pause');$('#cover').hidden=!video.paused;
}
function initMedia(){
 $('#track').style.setProperty('--switchpoint',introEnd/duration()*100+'%');
 seek.max=duration();$('#duration').textContent=clock(Math.round(duration()));
 $('#ticks').innerHTML=first.map(e=>`<i style="left:${e.t/duration()*100}%"></i>`).join('');
 update(true);
}
video.addEventListener('loadedmetadata',initMedia);
video.addEventListener('error',()=>$('#warning').hidden=false);
video.onplay=setPlaying;video.onpause=setPlaying;
video.ontimeupdate=()=>update();
// 对相邻两段伤害，使用视频帧回调避开 timeupdate 间隔。
if(video.requestVideoFrameCallback){
 const sync=(_,frame)=>{if(!video.seeking&&!video.paused)update(false,frame.mediaTime);video.requestVideoFrameCallback(sync)};
 video.requestVideoFrameCallback(sync);
}
video.onseeked=()=>update();
video.onended=()=>{setPlaying();update(true)};
seek.oninput=()=>jumpTo(+seek.value);
seek.onpointermove=e=>{
 const r=seek.getBoundingClientRect(),p=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),t=p*duration();
 const b=$('#bubble');b.hidden=false;
 const near=first.find(x=>Math.abs(t-x.t)<duration()*.009);
 b.textContent=clock(t)+(near?' · 新技能':'');b.style.left=Math.min(r.width-51,Math.max(51,p*r.width))+'px';
};
seek.onpointerleave=()=>$('#bubble').hidden=true;
$('#phaseA').onclick=()=>{hideOpening=false;jumpTo(0)};
$('#phaseB').onclick=()=>jumpTo(introEnd);
$('#myPower').onclick=()=>showPowers(0);
$('#theirPower').onclick=()=>showPowers(1);
$('#introToggle').onclick=()=>{hideOpening=!hideOpening;update(true)};
$('#screen').onclick=e=>{if(!e.target.closest('button'))toggle()};$('#play').onclick=$('#cover').onclick=toggle;
$('#prev').onclick=()=>step(-1);$('#next').onclick=$('#jump').onclick=()=>step(1);
$('#matchup').onclick=showMatchups;$('#full').onclick=fullscreen;$('#save').onclick=save;$('#help').onclick=showHelp;
$('#close').onclick=()=>closeDialog();
modal.oncancel=e=>{e.preventDefault();closeDialog()};
modal.onclick=e=>{if(e.target===modal)closeDialog()};
const rateName=n=>(n%1?String(n):n.toFixed(1))+'×';
function renderSpeed(){
 $('#speed').textContent=rateName(video.playbackRate);
 $('#rates').innerHTML=[.5,.75,1,1.25,1.5,2,3].map(x=>`<button data-speed="${x}" class="${x===video.playbackRate?'on':''}">${rateName(x)}</button>`).join('');
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(button===$('#speed')){$('#rates').hidden=!$('#rates').hidden;return}
 $('#rates').hidden=true;
 if(!button)return;
 const d=button.dataset;
 if(d.pick!==undefined)jumpTo(+d.pick);
 if(d.pet && !(e.target.closest('#deck,#allies')&&window.pickForCalc?.(d.pet)))showPet(d.pet,d.whole==='yes');
 if(d.skill)showMove(d.owner,d.skill);
 if(d.seek)jumpTo(+d.seek);
 if(d.speed){video.playbackRate=+d.speed;renderSpeed()}
});
document.addEventListener('keydown',e=>{
 if(e.target.closest('#calculator')||modal.open||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='Escape'){$('#rates').hidden=true;if(document.body.classList.contains('clean'))switchPreview(false)}
 if(e.code==='KeyP'&&!e.repeat){e.preventDefault();switchPreview();return}
 if(e.code==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&e.target!==$('#play'))return;
 const fn={Space:toggle,ArrowLeft:()=>jumpTo(tNow()-5),ArrowRight:()=>jumpTo(tNow()+5),BracketLeft:()=>step(-1),BracketRight:()=>step(1),KeyF:fullscreen}[e.code];
 if(fn){e.preventDefault();fn()}
});
compactPairs();renderSpeed();initMedia();

window.pair=()=>{
 video.pause();
 const t=tNow();
 return [0,1].map(i=>{
  const p=active(i,t)||sides[i].findLast(r=>r[0]<=t&&r[1])?.[1]||sides[i][0][1],x=infer(p,t),v=vitals(p,t);
  const iv=x.certain.map(s=>stats.indexOf(s)),nature=x.nature;
  return {full:custom?.full[p]||(p==='岚鸟'?'岚鸟（春天的样子）':p),hp:Number.isFinite(v.value)?v.value:null,percent:v.ratio,iv,nature,skills:project.moves?.[roster.indexOf(p)]?.filter(Boolean)??(i?skillsAt(p,t):loadouts[p][1].filter(s=>usageAt(p,t).some(e=>e.skill===s))),partial:!nature||iv.length!==3};
 });
};
