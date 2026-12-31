// Run from the project folder with Playwright and Edge. Pass the test server URL as argument 1.
const {chromium}=require('playwright'),{pathToFileURL}=require('url'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1440,height:930}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 async function ready(f){await f.waitForFunction(()=>typeof jumpTo==='function'&&video.readyState>0&&typeof setManual==='function');}
 const seek=async(f,t)=>{await f.evaluate(v=>jumpTo(v),t);await f.waitForFunction(v=>!video.seeking&&Math.abs(video.currentTime-v)<.2&&video.readyState>=2,t);await page.waitForTimeout(320)};
 for(const file of process.argv[2]==='--recording'?process.argv.slice(3):['index.html','水灵篇_单文件复盘.html',...process.argv.slice(3)]){
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await ready(page);
  await seek(page,0);
  const sample=await page.evaluate(()=>window.reviewSource.sample);
  assert(await page.isVisible('#opening'));
  if(file==='index.html')await page.screenshot({path:'水灵篇_开局对位.jpg',quality:96});
  const frames=await page.evaluate(()=>[roster.length,project.rows.length,video.duration]);
  assert.equal(frames[0],12);console.log(file,frames);
  await seek(page,sample?390:401);
  assert.equal(await page.locator('.barPct').count(),12);
  assert(await page.evaluate(()=>$('.panel').getBoundingClientRect().x<$('#player').getBoundingClientRect().x));
  assert.equal(await page.locator('img').evaluateAll(nodes=>nodes.filter(n=>!n.naturalWidth).length),0);
  if(sample)assert(await page.locator('.ally .portrait.defeated, .petcard .portrait.defeated').count()>=4);
  await page.click('#results');assert(await page.isVisible('#dialog'));await page.click('#close');
  if(file==='index.html'){
    await page.screenshot({path:'水灵篇_复盘预览.jpg',quality:96});
    fs.writeFileSync('水灵篇_全场战报.md',await page.evaluate(()=>report()));
  }else if(!sample){
    await page.screenshot({path:'白河愁_复盘预览.jpg',quality:96});
    fs.writeFileSync('work/new-report.md',await page.evaluate(()=>report()));
    if(file.includes('白河愁')){
      const state=async t=>{
        await seek(page,t);
        return page.evaluate(()=>{
          const t=tNow(),out=i=>isOut(roster[i],t);
          return [out(0),out(5),out(10),powerCounts(1,t).首领化,vitals(roster[10],t).ratio];
        });
      };
      assert.deepEqual(await state(195),[true,false,false,1,100]);
      assert.deepEqual(await state(320),[false,true,false,1,64]);
      assert.deepEqual(await state(331),[false,true,false,1,4]);
      assert.deepEqual(await state(416),[false,true,true,1,0]);
      assert(await page.locator('.ally .portrait.defeated, .petcard .portrait.defeated').count()>=3);
      assert.deepEqual(await state(30),[false,false,false,0,100]);
      assert.equal(await page.locator('.ally .portrait.defeated, .petcard .portrait.defeated').count(),0);
      assert.equal(await page.evaluate(()=>events.filter(x=>x.t<=tNow()).length),0);
      assert.deepEqual(await page.evaluate(()=>solve(Infinity)[0].log.filter(l=>l.burst).map(l=>l.effective)),[120,240]);
      await page.click('#toggleCalc');await page.selectOption('#friend','0');await page.selectOption('#enemy','6');
      await page.click('#adjust');
      const pin=k=>'#pinFields [data-index="0"] [data-key="'+k+'"]';
      const hp=()=>page.evaluate(()=>vitals(roster[0],tNow()).max);
      assert.equal(await hp(),490);
      await page.selectOption(pin(0),'0');const old=await hp();assert(old<490);
      const up=await page.evaluate(()=>natures.find(n=>n.up===1&&n.down===2).name);
      await page.selectOption(pin('nature'),up);assert.notEqual(await hp(),old);
      await page.click('#resetPins');assert.equal(await hp(),490);
      await page.fill('#move','电弧');await page.fill('#hit','359');await page.fill('#effective','320');
      await page.fill('#from','100');await page.fill('#to','27');
      assert((await page.innerText('#feedback')).includes('物防'));
      await page.click('#record');assert.equal(await page.evaluate(()=>vitals(roster[6],tNow()).ratio),27);
      await page.click('#undo');assert.equal(await page.evaluate(()=>vitals(roster[6],tNow()).ratio),100);
      await page.click('#direction');await page.fill('#move','甩水');await page.fill('#hit','14');
      assert((await page.innerText('#feedback')).includes('魔攻'));
      console.log('Timeline, KO, revival, power counts, damage calculator, stat settings and undo passed');
    }
  }
 }
 if(process.argv[2]&&process.argv[2]!=='--recording'){
 await page.goto(process.argv[2]+'/?mode=manual');
 await page.waitForSelector('iframe#player');
 const f=await page.locator('iframe#player').elementHandle().then(e=>e.contentFrame());await ready(f);
 await seek(f,45);
 assert(await f.isVisible('#calculator'));
 await f.selectOption('#friend','5');await f.selectOption('#enemy','6');await f.click('#direction');
 await f.fill('#move','气泡');await f.fill('#hit','124');await f.fill('#to','74.17');
 const feedback=()=>f.innerText('#feedback');
 console.log(await feedback());assert((await feedback()).includes('魔攻'));
 await f.click('#record');
 const life=i=>f.evaluate(i=>vitals(roster[i],tNow()).label,i);
 console.log(await life(5),await feedback());assert.equal(await life(5),'356 / 480');
 await f.click('#adjust');
 const pin=k=>'#pinFields [data-index="5"] [data-key="'+k+'"]';
 await f.selectOption(pin(0),'0');const old=await life(5);
 console.log('HP',old);assert(!old.includes('480'));
 const nature=await f.evaluate(()=>natures.find(n=>n.up===1&&n.down===2).name);
 await f.selectOption(pin('nature'),nature);assert.notEqual(old,await life(5));
 console.log('nature',nature,await life(5));
 await f.click('#resetPins');assert.equal(await life(5),'356 / 480');await f.click('#undo');
 assert.equal(await life(5),'480 / 480');
 await f.click('#direction');await f.selectOption('#friend','0');await f.fill('#move','闪击折返');
 await f.fill('#hit','87');await f.fill('#hits','2');await f.fill('#to','59.9');
 console.log(await feedback());assert((await feedback()).includes('物防'));
 await f.click('#record');console.log(await life(6),await feedback());assert.equal(await life(6),'260 / 434');
 await f.click('#undo');await f.fill('#move','');await f.fill('#hit','150');await f.fill('#to','0');await f.click('#record');
 assert(await f.evaluate(()=>isOut(roster[6],tNow())));
 await f.click('#undo');assert.equal(await f.evaluate(()=>project.rows.length),0);
 await page.click('#auto');
 await page.waitForFunction(()=>window.reviewData?.hits?.length>10);
 console.log('Studio modes OK');
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

