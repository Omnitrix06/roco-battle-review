"use strict";
const {catalog:db,project:initialProject}=window.reviewSource;
let project=initialProject,custom,solve,roster,introEnd,myTeam,rival,dex,events,clues,tests,sides,openingPairs,watchList,breakList,matchups,plans,powerEvents,notes,effects,loadouts,ownCasts,healthTrace,defeats,statusTrace,energyTrace,energyNote,switchRule,slowWindows,waterNote,charmNote,resolvedStatus,vitalLog,ownEffects;
const otherMoves=['聚能'];
const infer=(p,t)=>solve(t)[roster.indexOf(p)];
const casts=(p,t)=>events.filter(e=>e.pet===p&&e.t<=t);
const skillsAt=(p,t)=>[...new Set(casts(p,t).map(e=>e.skill).filter(s=>!otherMoves.includes(s)))];
const isOut=(p,t)=>parseFloat(healthTrace[p]?.findLast(r=>r[0]<=t)?.[1])===0;
const active=(i,t)=>sides[i].filter(a=>a[0]<=t).at(-1)?.[1]||'';
const statusAt=(p,t)=>isOut(p,t)?'已倒下':active(+rival.includes(p),t)===p?'在场':t<introEnd?'待选':'待命';
function powerCounts(side,t,rows=powerEvents){
 const numbers={愿力:0,首领化:0};
 for(const e of rows)if(e.side===side&&e.t<=t)numbers[e.kind]++;
 return numbers;
}
const energyAt=(p,t)=>energyTrace[p]?.findLast(([start])=>start<=t)?.[1]??null;
const statusPolicy={fire:'exit',poison:'exit',debuff:'exit',buff:'exit',guard:'exit',ice:'keep',charm:'keep',spent:'history',check:'note',field:'field'};
function statusPeriod(p,[start,end,name,kind]){
 const side=Number(rival.includes(p));
 const exit=sides[side].find(([t,next])=>t>start&&next!==p)?.[0]??Infinity;
 if(!statusPolicy[kind])throw Error('缺少状态规则 '+kind);
 return [start,statusPolicy[kind]==='exit'?Math.min(end,exit):end,name,kind];
}
const fieldAt=t=>slowWindows.some(([a,b])=>a<=t&&t<b);
function statuses(p,t){
 const rows=(resolvedStatus[p]||[]).filter(([a,b])=>a<=t&&t<b).map(([,,name,kind])=>({name,kind}));
 if(active(0,t)===p&&fieldAt(t))rows.push({name:'减速印记×2',kind:'field'});
 return rows;
}
function trialMax(p,x){
 if(x.hp)return x.hp;
 const i=roster.indexOf(p),pin=project.pins?.[i];
 if(!pin?.nature&&pin?.iv?.[0]==null)return null;
 const scale0=scale('hp',dex[p][1][0]),old=scale0.find(a=>a.v===project.hp[i]);
 const nature=natures.find(n=>n.name===pin.nature);
 const pt=pin.iv?.[0]??x.iv[0]??old?.pt??false;
 const sign=nature?(nature.up===0?1:nature.down===0?-1:0):x.signs[0]??old?.sign??0;
 return scale0.find(a=>a.pt===pt&&a.sign===sign)?.v;
}
function vitals(p,t){
 const trace=healthTrace[p],row=trace.findLast(r=>r[0]<=t),orig=trace[0][1];
 const solved=infer(p,t),manual=trialMax(p,solved);
 let value=row[1],max=manual||orig;
 if(typeof max==='number'){
  if(parseFloat(value)===0)value=0;
  else if(row[3]!=null)value=Math.max(0,max-row[3]);
  else if(typeof orig==='number')value=Math.max(1,max-(orig-value));
  else if(Number.isFinite(parseFloat(value)))value=Math.max(1,Math.round(max*parseFloat(value)/100));
  else value=NaN;
 }
 const absolute=typeof max==='number',i=roster.indexOf(p),pin=project.pins?.[i];
 const override=pin?.nature||typeof pin?.iv?.[0]==='boolean';
 const observed=!override&&row[5]!=null&&['场下精灵','血条数字','输入百分比'].includes(row[4]);
 const ratio=observed?row[5]:absolute?100*value/max:parseFloat(String(value).replace('≈',''));
 if(!Number.isFinite(ratio))return {value,max,ratio:0,states:statuses(p,t),freeze:0,available:null,label:'？'};
 const states=ratio===0?[]:statuses(p,t);
 const freeze=+(states.find(r=>r.kind==='ice')?.name.split('×')[1]||0)*5;
 const available=absolute?Math.max(0,value-Math.floor(max*freeze/100)):null;

 const approx=['条长估计','片尾推测','扣除持续伤害估计'].includes(row[4])||!!(manual&&!solved.hp);
 const label=(approx?'≈':'')+(absolute?value+' / '+max:value);
 return {value,max,states,ratio,freeze,available,label,approx,origin:override?'手动设定':row[4]||'按生命换算',observed};
}
function traceRows(p){
 const side=Number(rival.includes(p)),energy=energyTrace[p]||[];
 const times=new Set([...healthTrace[p],...sides[side],...energy].map(r=>r[0]));
 for(const [a,b] of resolvedStatus[p]||[]){times.add(a);if(Number.isFinite(b))times.add(b)}
 if(!side)for(const t of slowWindows.flat())times.add(t);
 return [...times].sort((a,b)=>a-b).map(t=>{
  const v=vitals(p,t),prev=t?vitals(p,t-.001).states:[],now=v.states;
  const before=active(side,t-.001)===p,here=active(side,t)===p;
  const left=v.ratio>0&&before&&!here,entered=here&&!before;
  const clean=s=>s.name.replace(/[×+−].*/,'');
  const removed=prev.filter(s=>!now.some(n=>clean(n)===clean(s))&&!['check','field'].includes(s.kind));
  const kept=now.filter(s=>statusPolicy[s.kind]==='keep'&&prev.some(n=>n.name===s.name)).map(s=>s.name);
  const added=now.filter(s=>!prev.some(n=>n.name===s.name)&&s.kind!=='field').map(s=>s.name);
const notes=[];
  if(left&&removed.length)notes.push('下场清除'+removed.map(s=>s.name).join('、'));
  if(left&&kept.length)notes.push('保留'+kept.join('、'));
  if(entered&&kept.length)notes.push('回场仍有'+kept.join('、'));
  if(!side&&left&&fieldAt(t))notes.push('减速印记×2 留在我方场地');
  if(!side&&entered&&fieldAt(t))notes.push('承接场地减速印记×2');
  if(!side&&here&&fieldAt(t)&&!fieldAt(t-.001))added.push('场地减速印记×2');
  if(!side&&before&&!fieldAt(t)&&fieldAt(t-.001))added.push('场地印记消失');
  const action=energy.find(r=>r[0]===t);
  const energyText=action&&t?[(action[2]||''),'能量 '+energyAt(p,t-.001)+' → '+action[1]].filter(Boolean).join('，'):'';
  const switchNote=notes.join('，');
  const detail=[healthTrace[p].find(r=>r[0]===t)?.[2],energyText,...added,switchNote,...(left?[]:removed.map(s=>s.name+'结束'))].filter(Boolean).join(' · ');
  return {t,p,label:v.label,detail,switchNote};
 }).filter(r=>r.detail||!r.t);
}

function setMatch(src,match=buildMatch(db,src,window.reviewSource.url,0)){
 const next=createSolver(match);
 project=src;custom=match;solve=next;
 ({introEnd,myTeam,rival,dex,events,clues,hits:tests,sides,openingPairs,watchList,breakList,matchups,plans,powerEvents,notes,effects,loadouts,healthTrace,statusTrace,energyTrace,energyNote,switchRule,slowWindows,waterNote,charmNote,ownEffects}=match);
 roster=[...myTeam,...rival];
 ownCasts=myTeam.flatMap(p=>loadouts[p][1].flatMap((skill,i)=>loadouts[p][2][i].map(t=>({pet:p,skill,t})))).sort((a,b)=>a.t-b.t);
// 每条记录为时间、剩余生命、画面依据。缺少上限时仅记比例，约数按稳定血条估计。
defeats=Object.fromEntries(Object.entries(healthTrace).flatMap(([p,rows])=>{
 const ko=rows.find(([,value])=>value===0||value==='0%');
 return ko?[[p,ko[0]]]:[];
}));
resolvedStatus=Object.fromEntries(Object.entries(statusTrace).map(([p,rows])=>[p,rows.map(r=>statusPeriod(p,r))]));

 vitalLog=roster.flatMap(traceRows).sort((a,b)=>a.t-b.t);
}
setMatch(project,window.reviewInput);

