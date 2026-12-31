// 所有新对局只使用导入或编辑的记录，面板、属性、招式取自计算器。
function attackPower(db,source,target,skill){
 const [,type,base]=db.skills[skill]||[],{chart,pets}=db;
 const a=chart.types.indexOf(type),stab=pets[source][0].includes(type)?1.25:1;
 const coef=pets[target][0].reduce((m,k)=>m*(chart.matrix[a]?.[chart.types.indexOf(k)]??1),1);
 return {stab,coef,value:base*stab*coef};
}
window.buildMatch=function(db,src,url,seek){
 const {pets,skills,icons,chart}=db;
 const pins=src.pins||{},forms=[];
 const manualHP=i=>src.board?typeof pins[i]?.iv?.[0]==='boolean'&&!!pins[i]?.nature:typeof pins[i]?.iv?.[0]==='boolean'||!!pins[i]?.nature;
 const lost=Array(12).fill(0);
 const input=src.names, names=input.map((s,i)=>i>=6&&input.slice(0,6).includes(s)?s+'·敌':s);
 if(names.length!==12||new Set(names).size!==12||!input.every(n=>Object.hasOwn(pets,n)))throw Error('请补齐双方阵容，每方需要 6 只不同的宠物');
 const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const introEnd=Number(src.intro);
 if(!finite(introEnd)||introEnd>100000)throw Error('开战时间无效');
 const myTeam=names.slice(0,6),rival=names.slice(6),dex={},full={},loadouts={},healthTrace={},energyTrace={},statusTrace={},effects={},clues=[],events=[],hits=[],powerEvents=[],images={};
 const slowWindows=[];
 const notes=[[0,'选宠','开局对位仅按属性相克初筛，点宠物查看试算。']];
 const lead=src.lead;
 if(!Array.isArray(lead)||!lead.every((p,s)=>Number.isInteger(p)&&p>=6*s&&p<6*s+6)||lead.length!==2)throw Error('请选择双方首发');
 const sides=lead.map(i=>[[introEnd,names[i]]]);
 function image(n,s){
  const path=icons[s]||icons[s.split('（')[0]];
  if(db.local){images[n]=db.local[s]||db.local[s.split('（')[0]];return}
  if(path)images[n]='/图标库/'+path.split('/').map(encodeURIComponent).join('/');
 }
 for(const [i,p] of names.entries()){
  const n=input[i],hp=+src.hp[i]||0;
  if(!finite(hp)||hp>5000)throw Error('满血值无效');
  full[p]=n;image(p,n);
  const moves=src.moves?.[i]||[];
  if(!Array.isArray(moves)||moves.length>4||moves.some(s=>s&&!Object.hasOwn(skills,s)))throw Error('配招无效，请重新选择');
  for(const s of moves)if(s)image(s,s);
  dex[p]=[pets[n][0].join(' · '),pets[n][1]];
  if(hp&&!manualHP(i))clues.push({t:0,pet:p,kind:'hp',value:hp});
  healthTrace[p]=[[0,hp||'100%']];energyTrace[p]=[[0,10]];statusTrace[p]=[];
  if(i<6)loadouts[p]=[introEnd,Array(4).fill(''),[[],[],[],[]]];
 }
 function mult(type,target){
  const a=chart.types.indexOf(type);
  return pets[full[target]][0].reduce((m,k)=>m*(chart.matrix[a]?.[chart.types.indexOf(k)]??1),1);
 }
 function attack(a,b){return Math.max(...pets[full[a]][0].map(k=>mult(k,b)))}
 const matchups=[],openingPairs=myTeam.map((p,i)=>{
  const watch=[],avoid=[];
  for(const q of rival){
   const v=attack(p,q),w=attack(q,p);
   if(v>1&&w<=1)watch.push([q,introEnd,'本系克制 ×'+v]);
   if(w>1&&v<=1)avoid.push([q,introEnd,'对手本系 ×'+w]);
  }
  for(const [l,rows] of [['看住',watch],['避开',avoid]])for(const [q,t,d] of rows)matchups.push([l,p,q,d,'双方技能、速度和特性可能改变结果。',t]);
  return {pet:p,start:i*introEnd/6,watch:watch.slice(0,3),avoid:avoid.slice(0,3)};
 });
 if(!Array.isArray(src.rows)||src.rows.length>3000)throw Error('事件格式无效');
 for(const row of [...src.rows].sort((a,b)=>a.t-b.t)){
  const {p,t,skill,energy,health,status,end,enter,power,damage,target,amount,percent}=row,pet=names[p],side=+(p>=6),desc=[];
  if(!Number.isInteger(p)||!pet||!finite(t)||t>100000)throw Error('事件时间或宠物无效');
  if(row.enterTarget&&Number.isInteger(target)&&names[target]&&+(target>=6)!==side&&sides[1-side].at(-1)[1]!==names[target])sides[1-side].push([t,names[target]]);
  if(enter&&sides[side].at(-1)[1]!==pet){sides[side].push([t,pet]);desc.push('上场')}
  if(row.slow&&side&&!slowWindows.some(r=>r[1]===Infinity))slowWindows.push([t,Infinity]);
  if(row.clearMarks&&slowWindows.at(-1)?.[1]===Infinity)slowWindows.at(-1)[1]=t;
  if(row.barLoss&&percent>0&&!manualHP(p))clues.push({kind:'bar',t,pet,value:percent,before:row.prior??100,width:100,total:row.barLoss,err:row.source==='场下精灵'?1:3.2,bench:row.source==='场下精灵'});
  if(row.trait)desc.push(row.trait);
  if(row.tick)desc.push('额外扣血 −'+row.tick);
  if(skill){
   if(typeof skill!=='string'||!Object.hasOwn(skills,skill)&&skill!=='聚能')throw Error('未找到技能，请从列表选择');
   image(skill,skill);effects[skill]=String(skills[skill]?.[3]||'通用行动').replace(/[<>&]/g,'');
   if(side)events.push({t,pet,skill});
   else if(skill!=='聚能'){
    const [_,list,times]=loadouts[pet],idx=list.includes(skill)?list.indexOf(skill):list.indexOf('');
    if(idx>=0){list[idx]=skill;times[idx].push(t)}
   }
   desc.push(skill+(row.skillSource?'（'+row.skillSource+'）':''));
   if(row.unread)desc.push(row.unread);
  }
  if((row.before!=null||row.after!=null)&&damage==null)throw Error('反推满血需要填写实际掉血量');
  if(damage!=null){
   const t=row.impact??row.t;
   if(!finite(t)||t<row.t||t>100000)throw Error("命中时间无效");
   if(!Number.isSafeInteger(damage)||damage<=0||damage>1000000||!Number.isInteger(target)||!names[target]||side===+(target>=6))throw Error('请选中对面的受击宠物并填写单段伤害');
   const [kind,type,base]=skills[skill]||[],k=kind==='physical'?1:kind==='magical'?2:kind==='dual'&&[1,2].includes(row.category)?row.category:0;
   const count=row.count??1,total=row.loss??damage*count;
   if(!Number.isInteger(count)||count<1||count>50||!Number.isInteger(total)||total<1||total>10000000)throw Error('请检查段数和实际掉血');
   if(count>1&&row.loss!=null&&row.loss>damage*count)throw Error('实际掉血超过总伤害');
   const {stab,coef}=attackPower(db,input[p],input[target],skill);
   const effective=amount??(base*stab*coef),reduction=row.reduction??1;
   if(skill&&!row.onlyHP){
    if(!finite(effective)||!k||!effective||!finite(reduction)||!reduction)throw Error('请选物理或魔法技能，或留空技能只反推满血');
    const note=(row.trait?row.trait+' · ':row.powerAt?'技能面板 '+row.powerAt+' 秒 · ':'')+(amount?'等效威力 '+effective:'基础 '+base+' × 本系 '+stab+' × 属性 '+coef)+' × 减伤后倍率 '+reduction;
    const hit=[t,p,target,skill,damage,k,effective,reduction,note,!!row.guess];
    const burst=skills[skill]?.[3]?.match(/迸发[：:]本次技能威力\+(\d+)/);
    if(burst&&base&&amount==null)hit[11]=effective*(base+Number(burst[1]))/base;
    hits.push(hit);
   }else if(row.after==null&&!row.onlyHP)throw Error('请填写受击后百分比，或选中伤害技能');
   const detail=[];
   if(row.source)detail.push(row.source+(row.sequence?' '+row.sequence.join(' → '):''));
   detail.push((row.guess?'待核实 ':'命中 ')+names[target]+' −'+damage+(count>1?' × '+count:''));
   if(row.after!=null){
    const before=row.before??100,after=row.after;
    if(!finite(after)||!finite(before)||before>100||after>=before)throw Error('受击前应高于受击后，范围为 0 到 100');
    const rounding=n=>0.5/10**(String(n).split('.')[1]?.length||0);
    const err=row.tolerance??(rounding(after)+(before===100?0:rounding(before)));
    if(!finite(err)||err>100)throw Error('百分比误差必须在 0 到 100 之间');
    if(!row.guess&&row.cumulative&&after>0&&!row.skipHP&&!manualHP(target))clues.push({kind:'bar',t,pet:names[target],value:after,before:100,width:100,total:row.cumulative,err:3.2,hit:t,damage});
    if(!row.guess&&after>0&&!row.skipHP&&!manualHP(target))clues.push({kind:'bar',t,pet:names[target],value:after,before,width:100,total,err,hit:t,damage});
    const max=+src.hp[target],v=max?Math.round(max*after/100):after+'%';
    lost[target]=before===100?total:lost[target]!=null&&(row.impact!=null||Math.abs(parseFloat(healthTrace[names[target]].at(-1)[1])*(max?100/max:1)-before)<.1)?lost[target]+total:null;
    if(row.skipHP)lost[target]=max?max-v:null;
    healthTrace[names[target]].push([t,v,'受击 '+before+'% → '+after+'%',lost[target],row.barSource||'输入百分比',after]);
    if(!after&&sides[1-side].at(-1)[1]===names[target])sides[1-side].push([t,'']);
    detail.push(before+'% → '+after+'%'+(row.barSource?' · '+row.barSource:''));
   }else if(row.before!=null)throw Error('请同时填写受击后的百分比');
   else if(!row.skipHP&&lost[target]!=null){
    lost[target]+=total;
    const m=+src.hp[target],v=m?Math.max(0,m-lost[target]):'？';
    healthTrace[names[target]].push([t,v,'掉血 '+total,lost[target]]);
   }
   notes.push([t,pet+(skill?' · '+skill:''),detail.join(' · ')]);
  }
  if(health!=null||percent!=null){
   const max=+src.hp[p],value=health??percent;
   if(!finite(value)||value>(health!=null?(max||0):100))throw Error('血量超限，满血未知请填百分比');
   const v=max?(health??Math.round(max*percent/100)):value+'%';
   if(row.barLoss&&row.prior===100)lost[p]=row.barLoss;
   else if(row.tick&&lost[p]!=null)lost[p]+=row.tick;
   else lost[p]=max?max-v:percent===100?0:null;
   healthTrace[pet].push([t,v,'剩余 '+v,lost[p],row.source==='持续扣血'?'条长估计':row.source||'输入百分比',percent]);desc.push('剩余 '+v);
   if(!value&&sides[side].at(-1)[1]===pet)sides[side].push([t,'']);
  }
  if(row.fraction!=null&&row.tick!=null&&!manualHP(p)){
   if(!finite(row.fraction)||!row.fraction||row.fraction>1||!finite(row.tick))throw Error('比例扣血参数无效');
   hits.push([t,p,p,'比例扣血',row.tick,0,row.fraction,1,'按层数折算',!!row.guess]);
  }
  if(energy!=null){if(!finite(energy)||energy>10)throw Error('能量范围为 0 到 10');energyTrace[pet].push([t,energy]);desc.push('能量 '+energy)}
  if(status){
   const kind=new Map([['不死鸟','spent'],['冻结','ice'],['萌化','charm'],['中毒','poison'],['灼烧','fire'],['强化','buff'],['弱化','debuff'],['护盾','guard']]).get(status);
   if(!kind||!finite(row.layers)||end!=null&&(!finite(end)||end<=t))throw Error('请检查状态、层数及结束时间');
   const prev=statusTrace[pet].findLast(r=>r[3]===kind);
   if(prev)prev[1]=Math.min(t,prev[1]);
   if(row.layers)statusTrace[pet].push([t,end??Infinity,kind==='spent'?status+'已触发':status+'×'+row.layers,kind]);
   desc.push(status+(row.layers?'×'+row.layers:'解除'));
  }
  if(row.form){
   if(power!=='首领化'||!Object.hasOwn(pets,row.form))throw Error('首领形态无效');
   forms.push({p,t,name:row.form,race:pets[row.form][1]});image(row.form,row.form);
   desc.push(row.form);
  }
  if(power){
   if(!['愿力','首领化'].includes(power))throw Error('特殊行动无效');
   powerEvents.push({t,pet,side,kind:power,note:pet+'发动'+power,evidence:[[t,pet+'发动'+power]]});desc.push(power);
  }
  if(desc.length)notes.push([t,pet,desc.join(' · ')]);
 }
 notes.sort((a,b)=>a[0]-b[0]);Object.values(healthTrace).forEach(rows=>rows.sort((a,b)=>a[0]-b[0]));
 sides.forEach(rows=>rows.sort((a,b)=>a[0]-b[0]));
 return {pins,forms,introEnd,myTeam,rival,dex,sides,full,openingPairs,watchList:[],breakList:[],matchups,plans:[],powerEvents,notes,effects,loadouts,healthTrace,statusTrace,energyTrace,energyNote:'按最近一次记录显示，初始为 10。',switchRule:'冻结和萌化保留，灼烧随下场清除。',slowWindows,waterNote:'',charmNote:'',ownEffects:effects,hits,events,clues,icons:images,url,seek};
};
