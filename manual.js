// 输入先试算，记录后才改变时间线
(()=>{
 const box=$('#calculator'),btn=$('#toggleCalc'),id=k=>box.querySelector('#'+k);
 const opt=(v,l)=>'<option value="'+v+'">'+l+'</option>';
 const names=(team,base)=>team.map((n,i)=>opt(i+base,n.split('（')[0])).join('');
 const num=k=>id(k).value===''?undefined:Number(id(k).value);
 const field=(title,key,hint='',min=0,extra='')=>`<label>${title}<input type="number" id="${key}" min="${min}" step="any" placeholder="${hint}" ${extra}></label>`;
 box.innerHTML=`
 <div id="quick"></div><div class="inputs">
 <label>我方<select id="friend">${names(myTeam,0)}</select></label>
 <button id="direction" title="切换攻击方">我方攻击 →</button>
 <label>对手<select id="enemy">${names(rival,6)}</select></label>
 <label>技能 <b id="cat"></b><input list="moves" id="move" placeholder="输入或选择" autocomplete="off"><datalist id="moves">${Object.entries(db.skills).filter(([,a])=>['physical','magical','dual'].includes(a[0])).map(([n,[k,tp,v]])=>opt(n,(k==='physical'?'物理':k==='magical'?'魔法':'双攻')+' · '+tp+' '+(v||'变威力'))).join('')}</datalist></label>
 ${field('单段伤害','hit','伤害值',1)+field('段数','hits','1',1,'value="1" max="50"')+field('受击前 %','from','100')+field('受击后 %','to','可选')}
 <button class="primary" id="record">记录命中</button><button id="undo">撤销</button>
 </div>
 <div class="estimate">
 <span class="forecastTitle">伤害试算</span>
 <div id="statsIn" hidden><label><span id="atkStatLabel"></span><input type="number" id="atkStat" min="1"></label><label><span id="defStatLabel"></span><input type="number" id="defStat" min="1"></label><button id="autoStat">恢复面板</button></div>
 <span id="prediction"></span></div>
 <div class="resultLine"><span id="feedback" role="status"></span><button id="follow">跟随在场</button><button id="adjust">倍率与加点</button></div>
 <section id="modifiers" hidden>
 <div class="factors">
 ${field('实际掉血','loss','默认总伤害',1)+field('等效威力','effective','自动含本系和克制')+field('减伤后倍率','reduce','1')+field('比例容差 ±','margin','按小数位')}
 <label>双攻技能<select id="dual"><option value="">请选择</option><option value="1">物理</option><option value="2">魔法</option></select></label>
 <label class="ignore"><input type="checkbox" id="skip">保命或异常掉血，不反推生命</label>
 </div>
 <p>等效威力含本系、克制和增益。减伤 80% 时倍率填 0.2。只填伤害与百分比可单独推算生命。击倒时跳过生命反推。</p>
 <div class="pinHead">手动设定 <small>满血试算保留已扣血量。≈ 沿用原生命配置，未知按中性、未点。选择问号恢复推算。</small><button id="resetPins">${project.board?"清除对手设定":"清除所选双方设定"}</button></div>
 <div id="pinFields"></div></section>
 <div id="readouts"></div>`;
 let reverse=false,follow=true,turn=0,shown=false,draft=false;
 const slots=()=>[num('friend'),num('enemy')];
 const actor=()=>slots()[+reverse],victim=()=>slots()[+!reverse];
 function mark(){
  for(const node of $$('.panel [data-name],#deck [data-name]'))node.classList.toggle('chosen',shown&&slots().includes(roster.indexOf(node.dataset.name)));
 }
 function status(text,bad=false){id('feedback').textContent=text;id('feedback').classList.toggle('bad',bad)}
 function suggest(){
  const v=vitals(roster[victim()],turn);
  id('from').placeholder=v.ratio?String(+v.ratio.toFixed(1)):'100';
  id('direction').textContent=reverse?'← 对手攻击':'我方攻击 →';
  id('follow').classList.toggle('enabled',follow);mark();
 }
 function entry(){
  const skill=id('move').value.trim(),damage=num('hit'),after=num('to');
  if(!damage)throw Error('请输入单段伤害');
  if(skill&&!Object.hasOwn(db.skills,skill))throw Error('请从技能列表选择，或清空技能只推算生命');
  if(!skill&&after==null)throw Error('请选技能，或填受击后百分比推算生命');
  if(num('from')!=null&&after==null)throw Error('请补充受击后的百分比');
  return {t:turn,p:actor(),target:victim(),skill,damage,before:after!=null?num('from')??Number(id('from').placeholder):undefined,after,
   amount:num('effective'),reduction:num('reduce'),tolerance:num('margin'),category:num('dual'),loss:num('loss'),count:num('hits')??1,skipHP:id('skip').checked,
   enter:true,enterTarget:true,manual:true,order:1+Math.max(0,...project.rows.filter(r=>r.manual).map(r=>r.order||0))};
 }
 function display(res){
  id('readouts').innerHTML=slots().map(i=>{
   const x=res[i],p=roster[i],pin=project.pins?.[i];
   return `<div class="readout"><button data-pet="${p}" class="petLink">${pic(p)}${p.split('（')[0]} ↗</button>
    <strong>满血 ${x.hp||(trialMax(p,x)?'≈'+trialMax(p,x):'？')}</strong><span>性格 ${x.nature||'？'}${pin?' · 设定':''}</span>
    <div>${stats.map((s,k)=>`<b class="${x.iv[k]===true?'plus':x.iv[k]===false?'minus':''}" title="${s} · 面板 ${x.calc[k]??'？'}">${s}${x.iv[k]===true?'✓':x.iv[k]===false?'－':'？'}${x.signs[k]===1?'↑':x.signs[k]===-1?'↓':''}</b>`).join('')}</div></div>`;
  }).join('');
 }
 function refresh(){
  const skill=id('move').value.trim(),meta=db.skills[skill];
  id('cat').textContent=({physical:'物攻 → 物防',magical:'魔攻 → 魔防',dual:'双攻选一'})[meta?.[0]]||'';
  id('undo').disabled=!project.rows.some(r=>r.manual);
  forecast(solve(turn));
  if(!num('hit')){
   display(solve(turn));
   status('输入实战伤害立即反推，记录后更新血条。✓ 加点　－ 未点　？ 待定　↑↓ 性格修正');return;
  }
  try{
   const row=entry(),candidate={...project,rows:[...project.rows,row]};
   const match=buildMatch(db,candidate,'',turn),result=createSolver(match)(turn);
   const latest=result[row.target].log.filter(l=>l.t===turn&&((l.bar&&row.after>0&&!row.skipHP&&l.source[10]===match.clues.findLast(c=>c.hit===turn&&c.pet===roster[row.target]))||(!l.bar&&skill&&l.source===match.hits.findLast(h=>h[0]===turn&&h[1]===row.p&&h[2]===row.target&&h[3]===skill))));
   const bad=latest.some(r=>r.rejected);
   const why=[...latest.map(l=>l.detail),row.after===0?'击倒，跳过满血反推':row.skipHP?'跳过满血反推':''].filter(Boolean);
   display(result);
   status((bad?'存在冲突，请检查威力、减伤或血量。':'试算　')+why.join('　·　'),bad);
   return candidate;
  }catch(e){display(solve(turn));status(e.message,true)}
 }
 function renderPins(){
  id('pinFields').innerHTML=slots().map(i=>`<div data-index="${i}"><strong>${roster[i].split('（')[0]}</strong>
   <label>性格<select data-key="nature">${opt('','待推')+natures.map(n=>opt(n.name,n.name+' +'+stats[n.up]+' −'+stats[n.down])).join('')}</select></label>
   ${stats.map((k,j)=>`<label>${k}<select data-key="${j}">${opt('','？')+opt('1','加点')+opt('0','不点')}</select></label>`).join('')}</div>`).join('');
  for(const select of $$('#pinFields select')){
   const i=+select.closest('[data-index]').dataset.index,pin=project.pins?.[i],k=select.dataset.key;
   select.value=k==='nature'?pin?.nature||'':pin?.iv?.[k]==null?'':String(+pin.iv[k]);
  }
 }
 function commit(next,advance=false){
  if(offline&&advance)turn=cursor=Math.max(0,...next.rows.map(r=>r.t));
  next.rows.sort((a,b)=>a.t-b.t);
  const data=buildMatch(db,next,custom.url,turn);
  createSolver(data)(turn);
  setMatch(next,data);refreshLogs();window.reviewSource.onChange?.(next,data);
  initMedia();renderPins();suggest();refresh();
 }
 function applyPins(reset,field){
  const pins={...project.pins};
  try{
   for(const node of $$('#pinFields [data-index]')){
    const i=node.dataset.index,values=[...node.querySelectorAll('select')].map(s=>s.value),nature=values.shift();
    if(reset&&project.board&&+i<6)continue;
    let iv=values.map(v=>v===''?null:v==='1');
    // 配队时未选中的三项自动标为不点。换加点时释放这些限制，允许逐个修改。
    if(field&&node.contains(field)&&field.dataset.key!=='nature'&&Object.values(project.pins?.[i]?.iv||{}).filter(Boolean).length===3&&iv.filter(Boolean).length<3)
     iv=iv.map((v,k)=>k===+field.dataset.key||v===true?v:null);
    if(reset||(!nature&&iv.every(v=>v===null)))delete pins[i];else pins[i]={nature,iv};
   }
   commit({...project,pins});
   for(const key of [...overrides.keys()]){
    const idx=key.split(':')[0];
    if(reset?(!project.board||+idx>=6):idx===field.closest('[data-index]').dataset.index)overrides.delete(key);
   }
   for(const key of ['atkStat','defStat'])delete id(key).dataset.stat;
   refresh();
   const issues=slots().flatMap(i=>solve(turn)[i].log).some(l=>l.rejected);
   status(issues?'设定与部分命中冲突，已标出未采纳的读数。':'已重算双方血量和面板。',issues);
  }catch(e){renderPins();status(e.message,true)}
 }
 function clear(){
  for(const k of ['hit','from','to','loss','margin','effective','reduce','dual'])id(k).value='';
  id('skip').checked=false;id('hits').value=1;draft=false;
 }
 function choose(){id('move').value='';clear();suggest();renderPins();refresh()}
 function align(){
  ['friend','enemy'].forEach((k,i)=>id(k).value=roster.indexOf(active(i,turn)||sides[i].findLast(r=>r[0]<=turn&&r[1])?.[1]||sides[i][0][1]));
 }
 function sync(t){
  turn=Math.floor(t*100)/100;
  if(!shown){if(offline){align();board()}return}
  if(follow&&!draft){const old=slots().join();align();if(old!==slots().join())choose()}
  suggest();refresh();requestAnimationFrame(mark);
 }
 function toggle(flag){
  shown=flag;box.hidden=!shown;btn.setAttribute('aria-expanded',String(shown));
  btn.textContent=shown?'收起反推':'伤害反推';document.body.classList.toggle('calculating',shown);
  if(follow&&!draft)align();renderPins();sync(tNow());mark();
 }
 window.syncCalculator=sync;window.setManual=toggle;
 window.pickForCalc=p=>{
  if(live()){if(!shown)toggle(true);activate(roster.indexOf(p));return true}
  if(!shown)return false;
  video.pause();turn=Math.floor(100*tNow())/100;
  const i=roster.indexOf(p);follow=false;id(i<6?'friend':'enemy').value=i;choose();return true;
 };
 btn.onclick=()=>{toggle(!shown);if(shown)box.scrollIntoView({block:'nearest'})};
 id('friend').onchange=id('enemy').onchange=()=>{follow=false;choose()};
 id('direction').onclick=()=>{reverse=!reverse;choose()};
 id('follow').onclick=()=>{follow=true;align();choose()};
 id('adjust').onclick=()=>{const m=id('modifiers');m.hidden=!m.hidden;if(!m.hidden)m.scrollIntoView({block:'nearest'})};
 id('pinFields').onchange=e=>applyPins(false,e.target);id('resetPins').onclick=()=>applyPins(true);
 box.addEventListener('focusin',()=>{video.pause();turn=Math.floor(100*tNow())/100});
 box.addEventListener('input',e=>{
  if(e.target.closest('#pinFields')||['friend','enemy'].includes(e.target.id))return;
  draft=true;
  if(e.target.id==='move'){
   const m=db.skills[e.target.value];id('hits').value=m?.[3]?.match(/(\d+)连击/)?.[1]||1;
   if(m?.[0]==='dual')id('modifiers').hidden=false;
  }
  refresh();
 });
 id('record').onclick=()=>{
  turn=Math.floor(100*tNow())/100;
  if(offline&&turn<Math.max(0,...project.rows.map(r=>r.t))){status('正在回看，请先回到最后一步。',true);return}
  if(slots().some(i=>isOut(roster[i],turn))){status('已倒下的宠物不能参与命中，请点头像换宠。',true);return}
  const next=refresh();
  if(!next){if(!num('hit'))status('请输入单段伤害',true);return}
  const row=next.rows.at(-1),text=roster[row.p]+' → '+roster[row.target]+'　'+row.damage+' × '+row.count;
  try{
   row.t=nextTime();
   if(live()&&row.skill){
    const arr=[...palette(row.p)];
    if(!arr.includes(row.skill)&&arr.some(s=>!s)){
     arr[arr.findIndex(s=>!s)]=row.skill;next.moves={...next.moves,[row.p]:arr};
    }
   }
   clear();commit(next,true);
   const bad=solve(turn)[row.target].log.some(l=>l.t===turn&&l.rejected);
   status((offline?'第 '+turn+' 步':stamp(turn))+'　'+text+(bad?' · 有读数冲突，已标注':' · 已计入本局'),bad);
  }catch(e){status(e.message,true)}
 };
 id('undo').onclick=()=>{
  const last=project.rows.filter(r=>r.manual).sort((a,b)=>(b.order||0)-(a.order||0))[0];
  if(last){clear();commit({...project,rows:project.rows.filter(r=>r!==last)},true);status('已撤销 '+roster[last.p]+' 的'+(last.damage?'命中':last.skill?'出招':'换宠'))}
 };
 // 快速试算值按宠物和属性分别保存，不把预测伤害当成命中证据。
 const overrides=new Map();
 const live=()=>!!window.reviewSource.manual;
 const nextTime=()=>offline?Math.max(0,...project.rows.map(r=>r.t))+1:turn;
 const order=()=>1+Math.max(0,...project.rows.map(r=>r.order||0));
 const palette=(i)=>project.moves?.[i]||Array.from({length:4},(_,k)=>
  (i>=6?skillsAt(roster[i],turn):[...new Set(usageAt(roster[i],turn).map(e=>e.skill))])[k]||'');
 function skillImage(s){
  if(!s)return '<span class="addMove">＋</span>';
  const icon=custom.icons[s]||db.local?.[s]||(db.icons[s]?'/图标库/'+db.icons[s]:null);
  return icon?`<img alt="" src="${icon}">`:`<span class="addMove">${s[0]}</span>`;
 }
 function tiles(i){
  return `<div class="quickMoves">${[0,1,2,3].map(k=>{
   const s=palette(i)[k],hot=i===actor()&&s&&s===id('move').value;
   return `<button data-editmove="${i},${k}" class="${hot?'hot':''}" title="${s||'添加技能'}">${skillImage(s)}<span>${s||'添加技能'}</span></button>`;
  }).join('')}</div>`;
 }
 function board(){
  if(!live())return;
  const result=solve(turn);
  if(!offline){id('quick').innerHTML='<b>我方配招</b>'+tiles(slots()[0]);return}
  const card=i=>{
   const p=roster[i],x=result[i],v=vitals(p,turn),down=isOut(p,turn);
   return `<section class="fighter ${i>=6?'rival':''}">
    <div class="fightHead"><b>${i>=6?'对手':'我方'} · ${statusAt(p,turn)}</b>
     <button data-build="${i}">${x.nature||'性格 ？'}　${x.points?.join(' · ')||'加点 ？'}　✎</button></div>
    <div class="fightFace"><button data-pet="${p}">${portrait(appearance(p,turn),down)}</button>
     <div><h2>${p.split('（')[0]}</h2><span>${dex[p][0]}　·　${v.label}</span>
      <div class="bar ${v.ratio<=25?'red':v.ratio<=50?'yellow':''}"><i style="width:${v.ratio}%"></i>${barValue(v)}</div></div></div>
    <div class="statRow">${stats.map((s,k)=>`<div class="${x.iv[k]?'invested':''}">${s}${x.signs[k]===1?'↑':x.signs[k]===-1?'↓':''}<strong>${x.calc[k]??'？'}</strong></div>`).join('')}</div>
    ${tiles(i)}
   </section>`;
  };
  const html=card(slots()[0])+'<strong class="versus">VS</strong>'+card(slots()[1]);
  const arena=$('#arena');if(arena.dataset.last!==html){arena.innerHTML=html;arena.dataset.last=html}
 }
 function forecast(res){
  board();
  const skill=id('move').value.trim(),[kind,type,base]=db.skills[skill]||[];
  const k=kind==='physical'?1:kind==='magical'?2:kind==='dual'?num('dual'):null;
  const message=id('prediction'),keysNow=[actor()+':'+k,victim()+':'+(k+2)];
  id('statsIn').hidden=!k;
  if(!k){message.textContent=kind==='dual'?'请在倍率与加点中选择物理或魔法。':kind?'该技能无常规伤害，可在技能格记录使用。':'选择技能预估伤害，或只填伤害和百分比推算满血。';return}
  const ranges=['atkStat','defStat'].map((key,z)=>{
   const i=z?victim():actor(),j=z?k+2:k,x=res[i],field=id(key);
   id(key+'Label').textContent=stats[j];
   if(field.dataset.stat!==keysNow[z]){field.dataset.stat=keysNow[z];field.value=overrides.get(keysNow[z])??''}
   const fixed=x.calc[j],lo=x.cols[j][0].v,hi=x.cols[j].at(-1).v;
   field.placeholder=String(fixed??(lo+'–'+hi));
   return field.value!==''?[num(key),num(key)]:[lo,hi];
  });
  const a=ranges[0],b=ranges[1],count=num('hits')??1;
  const power=num('effective')??attackPower(db,project.names[actor()],project.names[victim()],skill).value;
  const red=num('reduce')??1;
  if(!power||power<0||red<=0||!Number.isInteger(count)||count<1||count>50||[...a,...b].some(x=>!Number.isFinite(x)||x<1)){
   message.textContent='请检查面板、段数和等效威力。';return;
  }
  const hit=(attackerStat,defenderDefense)=>Evenstar.calculateDamage({attackerStat,defenderDefense,displayedPower:power,damageReductionMultiplier:red,level:60}).total;
  const lo=hit(a[0],b[1]),hi=hit(a[1],b[0]),range=(l,h)=>l===h?l:l+'–'+h;
  const hp=res[victim()].hp;
  const pct=n=>+(100*n*count/hp).toFixed(1);
  message.innerHTML=`等效威力 ${+power.toFixed(3)}　·　预计伤害 <strong>${range(lo*count,hi*count)}</strong>${count>1?'（'+count+' 段）':''}${hp?'　占满血 '+range(pct(lo),pct(hi))+'%':''}${lo!==hi?'　面板未定':''}${keysNow.some(key=>overrides.has(key))?'　按输入面板试算':''}`;
 }
 function activate(i){
  video.pause();turn=Math.floor(100*tNow())/100;
  if(isOut(roster[i],turn)){status('该宠物已倒下，请选择其他宠物。',true);return false}
  follow=true;draft=false;
  if(active(+(i>=6),turn)!==roster[i]){
   if(offline&&turn<Math.max(0,...project.rows.map(r=>r.t))){status('正在回看，请先回到最后一步。',true);return false}
   const row={t:nextTime(),p:i,enter:true,manual:true,order:order()};
   clear();commit({...project,rows:[...project.rows,row]},true);
  }
  align();choose();return true;
 }
 function pickSkill(i,s){
  if(!s)return;
  if(!slots().includes(i)&&!activate(i))return;
  reverse=i>=6;choose();id('move').value=s;id('move').dispatchEvent(new Event('input',{bubbles:true}));
  if(['physical','magical','dual'].includes(db.skills[s]?.[0]))id('hit').focus({preventScroll:true});
 }
 function editMove(i,k){
  video.pause();
  const p=roster[i],arr=[...palette(i)],old=arr[k],learn=db.learn?.[project.names[i]]||[];
  openDialog(`<h2>${p} · 技能 ${k+1}</h2><div class="editActions">${old?`<button id="useMove">使用 ${old}</button><button id="castOnly">仅记录出招</button><button id="removeMove">清空此格</button>`:''}</div>
   <input type="search" id="moveSearch" placeholder="${old?'更换技能':'添加技能'} · 输入名称查找全部技能" autocomplete="off">
   <p id="poolHint"></p><div id="movePool"></div>`);
  const save=s=>{
   arr[k]=s;
   const moves={...project.moves,[i]:arr};
   closeDialog(false);commit({...project,moves});
   if(slots().includes(i)&&s)pickSkill(i,s);
   else if(old===id('move').value&&i===actor())choose();
  };
  const search=$('#moveSearch');
  search.oninput=()=>{
   const query=search.value.trim(),subset=!query&&learn.length;
   const pool=[...new Set(subset?learn:Object.keys(db.skills))].filter(s=>s.includes(query)&&s!==old&&!arr.includes(s));
   $('#poolHint').textContent=(subset?'可学技能':'全部图鉴')+' · '+pool.length+' 项';
   $('#movePool').innerHTML=pool.map(s=>{
    const [kind,type,base]=db.skills[s];
    return `<button data-newskill="${s}">${skillImage(s)}<span>${s}<small>${type} · ${({physical:'物理',magical:'魔法',dual:'双攻',status:'变化',defense:'防御'})[kind]||'辅助'} ${base||''}</small></span></button>`;
   }).join('');
  };
  search.oninput();search.focus();
  $('#movePool').onclick=e=>{const b=e.target.closest('[data-newskill]');if(b)save(b.dataset.newskill)};
  if(!old)return;
  $('#removeMove').onclick=()=>save('');
  $('#useMove').onclick=()=>{closeDialog(false);pickSkill(i,old)};
  $('#castOnly').onclick=()=>{
   closeDialog(false);
   if(!activate(i))return;
   commit({...project,rows:[...project.rows,{p:i,t:nextTime(),skill:old,enter:true,manual:true,order:order()}]},true);
   status(p+' 使用 '+old);
  };
 }
 if(offline){
  $('#screen').insertAdjacentHTML('beforeend','<section id="arena"></section>');
  $('#player').setAttribute('aria-label','当前对位');
  $('footer span').textContent='手动复盘';
  $('footer span:last-child').textContent='点头像换宠　·　点技能格配招　·　进度条可回看事件';
  $('#prev').title='上一步';$('#next').title='下一步';
 }
 for(const key of ['atkStat','defStat'])id(key).oninput=()=>{
  const f=id(key);
  if(f.value!=='')overrides.set(f.dataset.stat,f.value);else overrides.delete(f.dataset.stat);
 };
 id('autoStat').onclick=()=>{
  for(const key of ['atkStat','defStat']){const f=id(key);overrides.delete(f.dataset.stat);f.value=''}
  refresh();
 };
 document.addEventListener('click',e=>{
  if(!live())return;
  const change=e.target.closest('[data-editmove]'),slot=e.target.closest('#deck .slot'),settings=e.target.closest('[data-build]');
  if(settings){e.stopPropagation();if(!shown)toggle(true);id('modifiers').hidden=false;id('pinFields').scrollIntoView({block:'nearest'});return}
  if(!change&&!slot)return;
  e.stopPropagation();if(!shown)toggle(true);
  if(change)editMove(...change.dataset.editmove.split(',').map(Number));
  else editMove(roster.indexOf(slot.closest('[data-name]').dataset.name),[...slot.parentElement.children].indexOf(slot));
 },true);


 toggle(!!window.reviewSource.manual);
})();
