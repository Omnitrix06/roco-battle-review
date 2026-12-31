(async()=>{
 for(const src of ['/review/engine.js','/review/solver.js','/studio/setup.js']){
  await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=reject;document.head.append(script)});
 }
 const db=await fetch('/studio/catalog.json').then(r=>r.json());
 const outer=document.createElement('div');
 document.body.append(outer);
 const root=outer.attachShadow({mode:'open'}),q=s=>root.querySelector(s);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const option=(s,v=s)=>'<option value="'+esc(v)+'">'+esc(s)+'</option>';
 const list=o=>Object.keys(o).map(n=>option(n)).join('');
 root.innerHTML=`<link rel="stylesheet" href="/studio/style.css">
 <link rel="stylesheet" href="/studio/setup.css"><div id="bar">
 <strong>洛克复盘</strong><button id="manual">手动版</button><button id="auto">视频版</button>
 <button id="arrange">配队</button><button id="open" class="gold">选择录像</button><button id="edit">阵容与事件</button><button id="readMatch">读档</button><button id="film" title="以成片排版导出当前本地录像和已保存的事件">导出 MP4</button>
 <span id="msg" role="status"></span><button id="calc" class="gold">带入计算器 ↗</button>
 </div>
 <input hidden type=file id="video" accept="video/*">
 <input hidden type=file id="import" accept=".json">
 <iframe id="player" title="对局回放" allowfullscreen></iframe>
 <aside hidden><header><strong>阵容与事件</strong><button id="save">存档</button><button id="load">读档</button><button id="close">关闭</button></header>
 <div id="body"><p id="context"></p>
 <details open id="teams"><summary>首发与满血</summary><div class="cols"><div>我方 · 首发 / 宠物 / 满血</div><div>对手 · 首发 / 宠物 / 满血</div></div><div id="line" class="cols"></div>
 <label>开战秒数 <input id="intro" type=number min=0 step=.1></label><button id="apply" class="gold">应用阵容</button></details>
 <details open><summary>记录当前帧</summary><div id="fields" class="cols">
 <label>时间（秒）<input type=number id="t" step=.01 min=0></label><label>行动宠物<select id="p"></select></label>
 <label>技能<input list="skills" id="skill" placeholder="输入或选择技能"></label><label>特殊行动<select id="power"><option value="">无</option><option>愿力</option><option>首领化</option></select></label>
 <label>该宠物剩余血量<input type=number min=0 id="health" placeholder="满血已知时填写"></label><label>或剩余百分比<input type=number min=0 max=100 id="percent" placeholder="0 为击倒"></label>
 <label>我方能量<input id="energy" type=number min=0 max=10></label><label class="check"><input type="checkbox" id="enter">该宠物上场</label>
 <label>状态<select id="status"><option value="">不变</option><option>冻结</option><option>灼烧</option><option>中毒</option><option>萌化</option><option>强化</option><option>弱化</option><option>护盾</option></select></label>
 <label>层数（0 解除）<input id="layers" type=number min=0 value=1></label><label>状态结束秒数<input id="end" type=number min=0 step=.1 placeholder="可留空"></label>
 </div>
 <details><summary>通过单段伤害反推 · 血量百分比</summary>
 <p>填受击前后血量和实际掉血即可反算满血。保命、护盾或击倒时，飘字可能超过实际掉血，请留空百分比。选择技能后再按物理或魔法反推攻防，默认计算本系和克制。</p>
 <div class="cols"><label>受击宠物<select id="target"></select></label><label>单段伤害<input type=number id="damage" min=1></label>
 <label>受击前 %<input type=number id="before" min=0 max=100 step=any placeholder="默认满血 100"></label><label>受击后 %<input type=number id="after" min=0 max=100 step=any placeholder="例如 17"></label>
 <label>掉血比例误差（百分点）<input type=number id="tolerance" min=0 max=100 step=any placeholder="默认按末位取整"></label><label class="check"><input type="checkbox" id="guess">伤害待核实</label>
 <label>等效威力<input type=number id="amount" min=0 step=any placeholder="默认按图鉴"></label><label>减伤后倍率<input type=number id="reduction" step=.01 min=0 placeholder="默认 1"></label></div></details>
 <div class="row"><button id="now">读取当前秒数</button><button id="add" class="gold">保存事件</button><button id="clear">清空表单</button></div></details>
 <p id="error" role="alert"></p><div id="events"></div></div>
 <datalist id="pets">${list(db.pets)}</datalist><datalist id="skills">${list(db.skills)}</datalist></aside>`;
 const player=q('#player'),drawer=q('aside'),msg=s=>{q('#msg').textContent=s;q('#msg').title=s};
 let mode,selectedVideo=null,loading=false,usingCalc=false,editing=-1,project,videoURL='',serial=0;
 const now=()=>+(player.contentWindow?.reviewClock?.()??(player.contentDocument?.querySelector('video')?.currentTime||0)).toFixed(2);
 function pause(){player.contentDocument?.querySelector('video')?.pause()}
 function show(s){
  mode=s;q('#arrange').hidden=mode!=='manual';if(mode==='auto')builder.hide(); q('#manual').classList.toggle('on',mode==='manual');q('#auto').classList.toggle('on',mode==='auto');
  q('#open').textContent=mode==='auto'?'导入并识别':'选择录像';

  if(window.reviewSource)window.reviewSource.manual=mode==='manual';
  player.contentWindow?.setManual?.(mode==='manual');
  msg(mode==='auto'?'横屏录像 · 本机识别':'手动记录 · 录像可选');
 }
 function replay(data,scan=null){
  window.reviewData=data;
  window.reviewSource={catalog:db,project,manual:mode==='manual',board:!videoURL,url:videoURL,sample:false,
   onChange:(next,match)=>{project=next;if(project.board)builder.remember(next);window.reviewSource.project=next;window.reviewData=match;msg('已记入本场，可在阵容与事件中存档')}};
  player.src='/review/index.html?view='+(++serial);
 }
 const builder=setupTeams({root,db,esc,start:(next,keep)=>{
  const seek=keep?now():0;
  project=next;drawer.hidden=true;
  replay(buildMatch(db,next,videoURL,seek));
  msg('点头像换宠 · 点技能格配招');
 }});
 q('#arrange').onclick=()=>{if(builder.visible())return;pause();drawer.hidden=true;builder.open(project?.board?project:null)};
 fetch('/data/runtime.json').then(r=>r.json()).then(r=>{
  const byId=new Map(r.spirits.map(x=>[x.id,x.fullName]));
  db.learn=Object.fromEntries(r.learnsets.map(x=>[byId.get(x.spiritId),x.skillIds.map(i=>r.skills[i]?.name).filter(n=>Object.hasOwn(db.skills,n))]));
 }).catch(()=>{});
 function welcome(){
  const d=player.contentDocument;
  if(!d?.body)return;
  d.body.style='margin:0;min-height:100dvh;background:#111c31;display:grid;place-items:center;text-align:center;color:#e9f1fe;font:16px system-ui';
  d.body.innerHTML='<div><h1>导入一场对战</h1><p>点击上方「导入并识别」选择本地录像，或点击「读档」查看已保存的对局。</p><p>录像只在本机处理。</p></div>';
 }
 function fill(){
  const names=project.names;
  q('#line').innerHTML=Array.from({length:12},(_,j)=>{
   const side=j%2,i=side*6+Math.floor(j/2);
   return `<div class="team"><input type=radio name="lead${side}" value="${i}" aria-label="设为首发" ${project.lead[side]===i?'checked':''}><input id="n${i}" list="pets" placeholder="宠物" value="${esc(names[i])}"><input id="h${i}" type=number min=0 max=5000 placeholder="？" value="${esc(project.hp[i]||'')}"></div>`;
  }).join('');
  for(const a of root.querySelectorAll('#line input:not([type=radio])')){a.readOnly=!!project.board;a.title=project.board?'请通过配队修改宠物及加点':''}
  q('#intro').value=project.intro;
  q('#p').innerHTML=q('#target').innerHTML=names.map((n,i)=>option((i<6?'我 · ':'敌 · ')+n,i)).join('');
  q('#target').value=6;
  q('#events').innerHTML=project.rows.map((r,i)=>`<div class="entry"><button data-seek="${Number(r.t)}">${Number(r.t)}s</button><span>${esc(names[r.p])} · ${esc([r.enter?'出场':'',r.skill,r.power,r.status,r.health!=null?'HP '+r.health:'',r.percent!=null?r.percent+'%':'',r.energy!=null?'能量 '+r.energy:'',r.damage?(r.guess?'待核实 ':'伤害 ')+r.damage:'',r.after!=null?(r.before??100)+'% → '+r.after+'%':''].filter(Boolean).join(' '))}</span><button data-edit="${i}">改</button><button data-cut="${i}">删</button></div>`).join('');
 }
 function readTeams(){
  project.names=project.names.map((_,i)=>q('#n'+i).value.trim());
  project.hp=project.names.map((_,i)=>Number(q('#h'+i).value));
  project.intro=+q('#intro').value;
  project.lead=[0,1].map(i=>+q('[name=lead'+i+']:checked').value);
 }
 const fields='t p skill power health percent energy enter status layers end target damage amount reduction before after tolerance guess'.split(' ');
 function loadRow(i=-1){
  editing=i;
  const row=project.rows[i]||{t:project.board&&!videoURL?Math.max(0,...project.rows.map(r=>r.t))+1:now(),p:0,target:6,layers:1};
  for(const k of fields){
   if(k==='enter'||k==='guess')q('#'+k).checked=!!row[k];
   else q('#'+k).value=row[k]??(k==='target'?(row.p>=6?0:6):'');
  }
  q('#add').textContent=i<0?'保存事件':'更新事件';
 }
 function edit(){
  if(!project||builder.visible()){msg('请先完成配队');return}pause();drawer.hidden=false;fill();loadRow();
  q('#error').textContent='';
  q('#context').textContent=project.board&&!videoURL?'无录像时按步骤排序。可以修改能量、状态、愿力和首领化。':!videoURL&&!window.reviewData?'正在用示例视频新建手动记录，内置战报会独立保留。':'按录像校对阵容、血量和事件。切换视频前可用存档保存进度。';
 }
 function apply(seek=now()){
  readTeams();
  const match=buildMatch(db,project,videoURL,seek);
  project.rows.sort((a,b)=>a.t-b.t);replay(match);fill();loadRow();drawer.hidden=true;
  msg('本场已记录 '+project.rows.length+' 条事件');
 }
 const guard=fn=>async()=>{try{q('#error').textContent='';await fn()}catch(e){q('#error').textContent=e.message;msg(e.message)}};
 for(const key of ['manual','auto'])q('#'+key).onclick=()=>{
  if(mode===key)return;
  show(key);
  if(mode==='manual'&&!project){builder.open();return}
  if(!project)welcome();
 };
 q('#readMatch').onclick=()=>q('#import').click();q('#edit').onclick=edit;q('#close').onclick=()=>drawer.hidden=true;
 q('#open').onclick=()=>q('#video').click();
 q('#apply').onclick=guard(()=>apply());q('#now').onclick=()=>q('#t').value=now();q('#clear').onclick=()=>loadRow();
 q('#p').onchange=()=>q('#target').value=+q('#p').value>=6?0:6;
 q('#add').onclick=guard(()=>{
  const r={};
  for(const k of fields){
   const a=q('#'+k);
   if(k==='enter'||k==='guess')r[k]=a.checked;
   else if(a.value!=='')r[k]=['skill','power','status'].includes(k)?a.value.trim():+a.value;
  }
  if(r.t==null)throw Error('请填写时间');
  const old=project.rows;project.rows=old.slice();if(editing>=0)for(const [k,v] of Object.entries(old[editing]))if(!fields.includes(k))r[k]=v;
  if(editing>=0&&r.impact!=null)r.impact+=r.t-old[editing].t;
  project.rows[editing<0?old.length:editing]=r;
  try{apply(r.t)}catch(e){project.rows=old;throw e}
 });
 q('#events').onclick=e=>{
  const d=e.target.dataset;
  if(d.edit!=null){loadRow(+d.edit);q('#fields').scrollIntoView()}
  if(d.cut!=null){project.rows.splice(+d.cut,1);fill();loadRow();q('#error').textContent='已从草稿删除，点击应用阵容生效'}
  if(d.seek!=null){player.contentWindow.jumpTo(+d.seek);drawer.hidden=true}
 };
 q('#save').onclick=guard(()=>{
  readTeams();buildMatch(db,project,'',0);
  const a=document.createElement('a');a.download='洛克对局.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 });
 q('#load').onclick=()=>q('#import').click();
 q('#film').onclick=guard(async()=>{
  if(!selectedVideo)throw Error('导出前请先选择本地录像');
  if(!project||builder.visible())throw Error('请先完成配队或读档');
  if(!drawer.hidden)throw Error('请先保存事件并关闭编辑窗口');
  pause();buildMatch(db,project,'',0);
  const payload=new Blob([JSON.stringify(project),'\n',selectedVideo]);
  if(payload.size>=6*1024**3)throw Error('录像和存档合计须小于 6 GB');
  const btn=q('#film');btn.disabled=true;btn.textContent='合成中…';
  msg('正在本机导出 16∶9 成片，请保持页面打开');
  try{
   const resp=await fetch('/film',{method:'POST',body:payload});
   if(!resp.ok)throw Error('请检查录像和存档大小');
   const data=await resp.json();if(data.error)throw Error(data.error);
   const info='已保存到 导出/'+data.file;msg(info);btn.title=info;
  }finally{btn.disabled=false;btn.textContent='导出 MP4'}
 });
 q('#import').onchange=guard(async()=>{
  const next=JSON.parse(await q('#import').files[0].text());if(!videoURL)next.board=true;
  createSolver(buildMatch(db,next,'',0))(0);project=next;builder.hide();fill();apply(project.board&&!videoURL?Math.max(0,...next.rows.map(r=>r.t)):0);q('#import').value='';
 });
 q('#video').onchange=guard(async()=>{
  const f=q('#video').files[0];if(!f||loading)return;
  q('#video').value='';pause();drawer.hidden=true;
  if(videoURL)URL.revokeObjectURL(videoURL);
  selectedVideo=f;videoURL=URL.createObjectURL(f);
  builder.file('录像 · '+f.name.slice(0,35));
  if(mode==='manual'){
   if(!builder.visible()){
    if(project?.board){replay(buildMatch(db,project,videoURL,0));msg('已关联录像 · 保留阵容与记录')}
    else builder.open();
   }
   return;
  }
  const blank={names:Array(12).fill(''),hp:Array(12).fill(0),intro:0,lead:[0,6],rows:[]};
  blank.names.fill('');blank.hp.fill(0);blank.lead=[0,6];project=blank;
  player.src='about:blank';window.reviewData=null;
  const preview=()=>{
   const d=player.contentDocument;
   if(!d||!d.body)return;
   d.body.style='margin:0;background:#121b2a';const v=d.createElement('video');
   v.controls=true;v.style='display:block;width:100%;height:100dvh;object-fit:contain;object-position:center';v.src=videoURL;d.body.replaceChildren(v);
  };
  await new Promise(r=>{player.onload=()=>{player.onload=null;r()}});
  preview();
  
  loading=true;
  for(const b of root.querySelectorAll('#bar button'))b.disabled=true;
  msg('正在本机识别阵容、血量和出招…');
  try{
   const resp=await fetch('/scan',{method:'POST',body:f});if(!resp.ok)throw Error('无法读取该录像');
   const data=await resp.json();if(data.error)throw Error(data.error);
   project={names:data.names,hp:data.hp,intro:data.intro,lead:data.lead,rows:data.rows};
   fill();apply(0);msg('自动识别 '+project.rows.length+' 条 · 请核对');
  }catch(e){edit();q('#error').textContent=e.message;msg(e.message)}
  finally{loading=false;for(const b of root.querySelectorAll('#bar button'))b.disabled=false}
 });
 q('#calc').onclick=guard(()=>{
  if(builder.visible()){msg('请先完成配队');return}
  if(!usingCalc){
   if(!window.reviewAdapter||!player.contentWindow.pair)throw Error('请先载入完整阵容并等待计算器就绪');
   const pair=player.contentWindow.pair(),out=window.reviewAdapter.load(pair);
   msg(out+(pair.some(r=>r.partial)?' · 试算，未知性格按中性、未定个体按 0':' · 试算'));
  }else msg('已返回原播放位置');
  usingCalc=!usingCalc;player.hidden=usingCalc;drawer.hidden=true;
  for(const b of root.querySelectorAll('#bar button:not(#calc)'))b.hidden=usingCalc;
  q('#calc').textContent=usingCalc?'← 返回复盘':'带入计算器 ↗';
  document.documentElement.classList.toggle('reviewing',!usingCalc);
 });
 const style=document.createElement('style');
 style.textContent='.reviewing body{overflow:hidden!important}html:not(.reviewing) body{padding-top:48px}';
 document.head.append(style);document.documentElement.classList.add('reviewing');
 show(new URLSearchParams(location.search).get('mode')==='auto'?'auto':'manual');if(mode==='manual')builder.open();else welcome();
})();
