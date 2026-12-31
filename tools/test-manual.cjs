const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 const page=await b.newPage({viewport:{width:1440,height:950}});
 const errors=[];page.setDefaultTimeout(5000);
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.stack)});
 try{
 await page.goto(process.argv[2]+'/?mode=manual',{waitUntil:'domcontentloaded'});
 const setup=page.locator('#builder');
 await setup.waitFor();
 await page.locator('#begin').click();
 assert.match(await page.locator('#setupHint').innerText(),/请选择/);
 const squad=['寂灭骨龙','电球咩咩','绒光优优','迪莫','克莱因龙','尖嘴狐仙','裘卡','荆棘电环','冰钻布鲁斯','火羽','彩蝶鲨','布灵布灵'];
 await setup.evaluate((panel,names)=>{
  [...panel.querySelectorAll('.member')].forEach((el,i)=>{
    const input=el.querySelector('input.species');input.value=names[i];input.dispatchEvent(new Event('input',{bubbles:true}));
    if(i>=6&&i!==9)return;
    const t=el.querySelector('.temper'),chars=[[0,2],[5,1],[2,1],[0,1],[2,1],[5,2],null,null,null,[5,1]][i];
    t.value=natures.find(n=>n.up===chars[0]&&n.down===chars[1]).name;t.dispatchEvent(new Event('input',{bubbles:true}));
    for(const k of [[0,1,4],[0,2,5],[0,2,4],[0,2,3],[0,2,5],[0,1,5],null,null,null,[0,2,5]][i])el.querySelector('[data-k="'+k+'"]').click();
  });
 },squad);
 await page.waitForTimeout(350);await page.screenshot({path:'手动复盘_阵容.jpg',quality:96});
 await page.locator('#begin').click();
 if(await setup.isVisible())console.log(await page.locator('#setupHint').innerText());
 const f=await page.locator('iframe#player').elementHandle().then(e=>e.contentFrame());
 await f.waitForSelector('#arena .fighter');
 const check=async()=>console.log(await f.evaluate(()=>[tNow(),active(0,tNow()),active(1,tNow()),solve(tNow())[0].calc,solve(tNow())[6].cols.map(a=>a.map(x=>x.v)),document.querySelector('#feedback').textContent]));


 const click=sel=>f.click(sel);
 const fill=(k,v)=>f.fill('#'+k,String(v));
 const add=async(sel,n)=>{
  await click(sel);await fill('moveSearch',n);
  await click('[data-newskill="'+n+'"]');
 };
 const row=(i,k)=>'[data-editmove="'+i+','+k+'"]';
 const enemy=(i,k)=>'#deck article:nth-child('+i+') .slot:nth-child('+k+')';
 const activePair=()=>f.evaluate(()=>[active(0,tNow()),active(1,tNow())]);
 const read=()=>f.evaluate(()=>({hp:vitals(roster[6],tNow()).label,iv:solve(tNow())[6].iv,t:tNow(),a:solve(tNow())[6].calc}));
 await click('#allies article:nth-child(3) .portrait');
 await click('#deck article:nth-child(4) .portrait');
 assert.deepEqual(await activePair(),['绒光优优','火羽']);
 await add(row(2,0),'气泡');
 assert.equal(await f.inputValue('#move'),'气泡');
 assert.match(await f.innerText('#prediction'),/预计伤害 \d+　占满血/);
 await click('#undo');await click('#undo');
 assert.deepEqual(await activePair(),['寂灭骨龙','裘卡']);
 await add(enemy(1,1),'毒泡泡');
 await add(enemy(1,1),'瘴气喷射');
 assert.equal(await f.inputValue('#move'),'瘴气喷射');
 assert.equal(await f.innerText('#direction'),'← 对手攻击');
 await add(row(0,1),'龙之利爪');
 await add(row(0,0),'龙吼');
 const forecast=()=>f.innerText('#prediction');
 assert.match(await forecast(),/预计伤害 \d+–\d+/);
 await fill('defStat',165);
 console.log(await forecast());
 assert.match(await forecast(),/预计伤害 100　/);
 await fill('atkStat',250);assert.match(await forecast(),/预计伤害 102/);
 await click('#autoStat');assert.match(await forecast(),/–/);
 await fill('hit',100);await fill('to',74.6);
 console.log('试算',await f.innerText('#feedback'));
 assert.match(await f.innerText('#feedback'),/物防 165/);
 assert.match(await f.innerText('#feedback'),/394/);
 assert.equal((await read()).hp,'100%');
 await click('#record');
 assert.equal((await read()).hp,'294 / 394');
 assert.deepEqual((await read()).iv,[true,null,null,true,null,null]);
 await click(enemy(1,1));await click('#useMove');
 const magical=await f.evaluate(()=>Evenstar.calculateDamage({attackerStat:151,defenderDefense:182,displayedPower:attackPower(db,'裘卡','寂灭骨龙','瘴气喷射').value,damageReductionMultiplier:1,level:60}).total);
 await fill('hit',magical);await fill('to',+((490-magical)/4.9).toFixed(1));
 console.log('反向',await f.innerText('#feedback'));
 assert.match(await f.innerText('#feedback'),/魔攻 151/);
 await click('#record');
 assert.equal((await read()).a[2],151);
 await click('#adjust');
 const pin=(i,key)=>'#pinFields [data-index="'+i+'"] [data-key="'+key+'"]';
 const nature=await f.evaluate(()=>natures.find(n=>n.up===1&&n.down===2).name);
 await f.selectOption(pin(0,'nature'),nature);
 const current=await f.evaluate(()=>vitals(roster[0],tNow()));
 assert.notEqual(current.max,490);assert.equal(current.value,current.max-magical);
 const oldNature=await f.evaluate(()=>natures.find(n=>n.up===0&&n.down===2).name);
 await f.selectOption(pin(0,'nature'),oldNature);
 assert.equal(await f.evaluate(()=>vitals(roster[0],tNow()).value),490-magical);
 await click('#adjust');
 await click(row(0,0));await click('#useMove');
 assert.match(await forecast(),/预计伤害 100/);
 await fill('hit',100);await fill('to',49.2);
 assert.equal(await f.getAttribute('#from','placeholder'),'74.6');
 await page.waitForTimeout(180);
 await page.setViewportSize({width:1440,height:1000});await f.evaluate(()=>window.scrollTo(0,0));await page.mouse.move(0,0);await page.waitForTimeout(180);
 await page.screenshot({path:'手动复盘_实战.jpg',quality:95});
 await click('#record');console.log('连续命中',await read());
 assert.equal((await read()).hp,'194 / 394');
 await click('#undo');
 assert.equal((await read()).hp,'294 / 394');
 await fill('hit',300);await fill('to',0);await click('#record');
 assert.equal(await f.locator('#deck article.out').count(),1);
 await click('#undo');
 assert.equal(await f.locator('#deck article.out').count(),0);
 await click('#prev');assert.equal((await read()).t,1);
 await click('#next');assert.equal((await read()).t,2);
 await page.locator('#arrange').click();await page.locator('#begin').click();
 await f.waitForSelector('#arena .fighter');
 assert.equal((await read()).hp,'294 / 394');
 assert.equal(await f.locator('#deck article .slot[data-skill="瘴气喷射"]').count(),1);
 console.log('手动版已验证切换、配招、预测、反推、连续命中、改性格、撤销、击倒和时间轴。');



 if(process.argv[3]){
  await page.locator('input#video').setInputFiles(process.argv[3]);
  await f.waitForFunction(()=>document.body.classList.contains('cast')&&video.readyState>=1);
  await page.locator('#film').click();
  await page.locator('#film').filter({hasText:'导出 MP4'}).waitFor({timeout:60000});
  const saved=await page.locator('#msg').textContent();
  console.log(saved);assert.match(saved,/已保存到 导出/);
 }
 assert.deepEqual(errors,[]);
 }catch(e){await page.screenshot({path:'work/manual-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
