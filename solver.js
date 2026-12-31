"use strict";
const stats=['生命','物攻','魔攻','物防','魔防','速度'];
const keys=['hp','physicalAttack','magicalAttack','physicalDefense','magicalDefense','speed'];
// 每一项面板独立读 calculator 的零个体、满个体刻度。保留减防性格，排除加防性格。
const natures=Evenstar.NATURES.filter(n=>['hp','physicalAttack','magicalAttack','speed'].includes(n.upStat)).map(n=>({name:n.name,up:keys.indexOf(n.upStat),down:keys.indexOf(n.downStat)}));
const uniq=a=>[...new Set(a)];
const scale=(kind,race)=>{
 const dot=(pt,sign)=>({pt,sign,v:Evenstar.calculatePanelStat({kind,race,level:60,displayIv:pt?60:0,natureMultiplier:sign>0?1.2:sign<0?.9:1})});
 const ticks=[dot(false,-1),dot(false,0),dot(true,-1),dot(true,0)];
 if(!kind.endsWith('Defense'))ticks.push(dot(false,1),dot(true,1));
 return ticks.sort((l,r)=>l.v-r.v);
};

function createSolver(match){
 const {myTeam,rival,hits:tests,dex,clues,pins={}}=match;
 const roster=[...myTeam,...rival];
 const scales=roster.map((name,i)=>{
  const pinned=pins[i]||{},nature=natures.find(n=>n.name===pinned.nature);
  const cols=dex[name][1].map((race,j)=>scale(keys[j],race).filter(x=>
   (typeof pinned.iv?.[j]!=='boolean'||x.pt===pinned.iv[j])&&(!nature||x.sign===(nature.up===j?1:nature.down===j?-1:0))));
  if(!constrainStats(cols))throw Error(name+' 的加点不符合三项满点规则');
  return cols;
 });
const forms=match.forms||[];
// 形态改变时保留个体和性格，每次命中按当时的种族值算面板。
function panel(i,j,t,band){
 if(!forms.length||!j)return band;
 const form=forms.findLast(f=>f.p===i&&f.t<=t);
 const race=form?form.race[j]:dex[roster[i]][1][j],ticks=scale(keys[j],race);
 return band.map(x=>ticks.find(k=>k.sign===x.sign&&k.pt===x.pt)).sort((a,b)=>a.v-b.v);
}
const readings=[...tests,...clues.map(c=>[c.t,roster.indexOf(c.pet),-1,c.kind,c.value,0,0,1,'',false,c])].sort((a,b)=>a[0]-b[0]);
const solutions=new Map();
const ceilInt=x=>Math.ceil(x-1e-8);
const floorInt=x=>Math.floor(x+1e-8);
const uniqueValue=(a,fn)=>a.length&&a.every(o=>fn(o)===fn(a[0]))?fn(a[0]):null;
const values=a=>uniq(a.map(o=>o.v));
const fmt=n=>Number(n.toFixed(2));
// 生命 = 实际累计掉血 ÷ 血条减少比例。两帧读数的精度独立传入。
// 绝对生命读数、按满血百分比截断的伤害和有测量误差的血条使用不同的边界。
function hpBounds(row){
 const [,,,,value,,power,,,,c]=row;
 if(!c)return [ceilInt(value/power),ceilInt((value+1)/power)-1,'扣血 '+value+' ÷ '+fmt(power*100)+'% ≈ '+fmt(value/power)];
 if(c.kind==='hp')return [value,value,'开局满血 '+value];
 const pct=(c.before??c.width)-value,err=c.err+(c.beforeErr||0);
 if(pct<=0||value<=0||!c.total)return [0,Infinity,'血条未变化或过量伤害，不反推满血'];
 const lo=ceilInt(c.total*c.width/Math.min(c.width,pct+err));
 const hi=err>=pct?Infinity:floorInt(c.total*c.width/(pct-err));
 return [Math.max(lo,c.total+1),hi,(c.bench?'场下精灵面板 · ':'')+c.total+' ÷ ('+fmt(100*(c.before??c.width)/c.width)+'% − '+fmt(100*value/c.width)+'%) ≈ '+fmt(c.total*c.width/pct)+'，读数容差 ±'+fmt(err*100/c.width)+' 个百分点'];
}
// D=floor(round(A×P×37/41)×R/B)。直接对分母 B 和分子中的 A 求闭区间。
// 物理只连物攻和物防，魔法只连魔攻和魔防。单项刻度用于对齐取整边界，不生成配装。
function inverse(row,table){
 const [,a,b,,d,k,power,r]=row,left=panel(a,k,row[0],table[a][k]);
 if(k===0){
  const [lo,hi]=hpBounds(row);
  return [[a,0,left.filter(x=>lo<=x.v&&x.v<=hi)]];
 }
 const j=k===5?5:k+2,right=panel(b,j,row[0],table[b][j]);
 if(k===5)return [[a,k,left.filter(x=>x.v>=right[0].v*power)],[b,j,right.filter(x=>x.v*power<=left.at(-1).v)]];
 const coef=power*37/41;
 const defenseRange=u=>{
  const f=Math.round(u*coef+1e-9)*r;
  return [floorInt(f/(d+1))+1,floorInt(f/d)];
 };
 const attackRange=v=>[ceilInt((ceilInt(d*v/r)-.5)/coef),ceilInt((ceilInt((d+1)*v/r)-.5)/coef)-1];
 const inBand=(x,[min,max])=>min<=x.v&&x.v<=max;
 const at=values(right).map(attackRange),df=values(left).map(defenseRange);
 return [[a,k,left.filter(x=>at.some(z=>inBand(x,z)))],[b,j,right.filter(x=>df.some(z=>inBand(x,z)))]];
}
function constrainStats(cols){
 // 一项上升、一项下降、三项满个体。只应用已知项及数量的上下限。
 let changed=true;
 while(changed){
  changed=false;
  for(const [test,count] of [[x=>x.pt,3],[x=>x.sign===1,1],[x=>x.sign===-1,1]]){
   if(cols.some(a=>!a.length))return false;
   const min=cols.filter(a=>a.every(test)).length,max=cols.filter(a=>a.some(test)).length;
   if(min>count||max<count)return false;
   if(min===count||max===count)for(let i=0;i<6;i++){
    const a=cols[i];if(a.every(test)||!a.some(test))continue;
    cols[i]=a.filter(x=>test(x)===(max===count));changed=true;
   }
  }
 }
 return true;
}
function direct(at){
 const ds=scales.map(cols=>cols.slice());
 let changed=true;
 while(changed){
  changed=false;
  for(const row of at){
   for(const [i,j,band] of inverse(row,ds)){
    if(!band.length)return null;
    if(band.length<ds[i][j].length){
     ds[i][j]=band;changed=true;
     if(!constrainStats(ds[i]))return null;
    }
   }
  }
 }
 return ds;
}
function describe(row,table,rejected){
 const [t,a,b,name,d,k,power,r,note,soft,c]=row;
 const parts=inverse(row,table);
 const bad=rejected.has(row)||parts.some(p=>!p[2].length);
 const warning=bad?'与本局其他读数或倍率不符，未采纳':soft?'仅作校验':'';
 let text=roster[a]+(a!==b&&b>=0?' → '+roster[b]:'')+' · '+name,detail='';
 if(!k){
  const [lo,hi,formula]=hpBounds(row);
  text=(c?'':name+' · '+note+'　')+formula;
  detail=(lo===hi?'满血 '+lo:'满血区间 '+lo+'–'+(hi===Infinity?'？':hi))+'　面板 '+values(parts[0][2]).join(' / ');
 }else if(k===5){
  text+=' · '+note;
  detail=roster[a]+'速度 ≥ '+roster[b]+'速度';
 }else{
  const u=values(parts[0][2]),v=values(parts[1][2]);
  text+=' −'+d+' · '+(k===1?'物理':'魔法')+'　'+note;
  detail=stats[k]+' '+u.join('/')+'　'+stats[k+2]+' '+v.join('/');
  if(!bad&&u.length===1&&v.length===1){
   const check=Evenstar.calculateDamage({attackerStat:u[0],defenderDefense:v[0],displayedPower:power,damageReductionMultiplier:r,level:60}).total;
   detail+='　计算器回代 '+check;
   if(check!==d)throw Error(name+' 反解与计算器不一致');
  }
 }
 return {t,a,b,text,warning,detail,kind:k,bar:c?.kind==='bar',rejected:bad,source:row};
}
function solve(t){
 const current=readings.filter(r=>r[0]<=t);
 // 优先保留血量和实际伤害。行动顺序只用于进一步检查速度。
 let at=[...current.filter(r=>r[5]===0),...current.filter(r=>r[5]===1||r[5]===2),...current.filter(r=>r[5]===5)];
 const key=at.length+"/"+forms.filter(f=>f.t<=t).length;
 if(solutions.has(key))return solutions.get(key);
 // 先由其余读数约束攻防。只有基础和迸发中恰好一种能解释该次伤害时才采纳。
 const sources=new Map();
 if(at.some(r=>r[11]&&!r[9])){
  const baseline=direct(at.filter(r=>!r[9]&&!r[11]))||direct([]);
  at=at.map(r=>{
   if(!r[11]||r[9])return r;
   const boosted=r.slice();
   boosted[6]=r[11];boosted[8]='迸发推断 · 等效威力 '+r[11]+' × 减伤后倍率 '+r[7];
   const options=[r,boosted].filter(u=>inverse(u,baseline).every(part=>part[2].length));
   if(!options.length||options.length===1&&options[0]===r)return r;
   const selected=options.length===1?boosted:r.slice();
   if(options.length>1){selected[9]=true;selected[8]+=' · 迸发未定'}
   sources.set(selected,r);return selected;
  });
 }
 let accepted=at.filter(r=>!r[9]),table=direct(accepted),rejected=new Set();
 if(!table){
  accepted=[];table=direct([]);
  for(const r of at){
   if(r[9])continue;
   const next=direct([...accepted,r]);
   if(next){accepted.push(r);table=next}else rejected.add(r);
  }
 }
 const log=at.map(r=>{
  const entry=describe(r,table,rejected);
  entry.source=sources.get(r)||r;entry.effective=r[6];entry.burst=entry.source!==r&&!r[9];
  return entry;
 });
 const results=roster.map((p,i)=>{
  const cols=table[i].map((a,j)=>panel(i,j,t,a)),rows=clues.filter(c=>c.pet===p&&c.t<=t);
  const signs=cols.map(a=>uniqueValue(a,o=>o.sign)),iv=cols.map(a=>uniqueValue(a,o=>o.pt)),calc=cols.map(a=>uniqueValue(a,o=>o.v));
  const up=signs.indexOf(1),down=signs.indexOf(-1);
  const nature=natures.find(n=>n.up===up&&n.down===down)?.name||null;
  const certain=stats.filter((s,j)=>iv[j]===true),excluded=stats.filter((s,j)=>iv[j]===false),points=certain.length===3?certain:null;
  const lock=[up>=0?'+'+stats[up]:'',down>=0?'−'+stats[down]:'',certain.length?'必点 '+certain.join('、'):'',excluded.length?'未点 '+excluded.join('、'):''].filter(Boolean).join(' · ');
  const fixed=stats.map((s,j)=>calc[j]?s+calc[j]:'').filter(Boolean);
  if(!calc[0]&&rows.some(c=>c.kind==='bar'&&c.total&&c.value>0))fixed.unshift('满血可能为 '+values(cols[0]).join(' 或 '));
  // 将可用的满血刻度换回画面上的血条，供人工比较。读数仍在误差内时不据此排除。
  const bars=rows.filter(c=>c.kind==='bar'&&c.total>0&&c.value>0&&!at.some(r=>r[10]===c&&rejected.has(r)));
  const hpFit=!calc[0]&&bars.length&&values(cols[0]).length<=4?values(cols[0]).map(v=>{
   const a=cols[0].filter(x=>x.v===v),pt=uniqueValue(a,x=>x.pt),sign=uniqueValue(a,x=>x.sign);
   const group=[pt===null?'':pt?'点生命':'未点生命',sign===1?'性格加生命':sign===-1?'性格减生命':sign===0?'性格不影响生命':''].filter(Boolean).join('，');
   const errors=bars.map(c=>100*Math.abs((c.before??c.width)/c.width-c.total/v-c.value/c.width));
   return {v,group,err:errors.reduce((z,n)=>z+n,0)/errors.length};
  }).sort((a,b)=>a.err-b.err):[];
  const fitNote=hpFit.length>1?'按血条读数的平均绝对误差排序，均在容差内。'+hpFit.map(h=>h.v+'（'+h.group+'）差 '+fmt(h.err)+' 个百分点').join('。')+'。':'';
  const local=log.filter(l=>l.a===i||l.b===i);
  const summary=[pins[i]?'含手动设定':'',lock,fixed.join('　'),!local.length?'暂未观测到可用读数':local.every(r=>r.text.includes('先于'))?'只有出手顺序，未见直接伤害或有效掉血':''].filter(Boolean).join('。');
  return {rows,cols,iv,signs,calc,fitNote,hp:calc[0],nature,inc:stats[up],certain,points,lock,summary,log:local};
 });
 solutions.set(key,results);return results;
}

 return solve;
}
