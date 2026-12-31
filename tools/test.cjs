// 在离线文件模式检查水灵篇播放器、进度、推断、跳转和导出。
const {chromium}=require("playwright"),{pathToFileURL}=require("url");
const path=require("path"),fs=require("fs"),assert=require("node:assert/strict");
process.chdir(path.resolve(__dirname,'..'));
fs.mkdirSync("work",{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:"msedge",headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    p.setDefaultTimeout(9000);
    const errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.on('requestfailed',r=>{if(!r.url().endsWith('.mp4'))errors.push(r.url())});
    await p.goto(pathToFileURL(path.resolve(process.argv[2]||'index.html')).href);
    const ready=()=>p.waitForFunction(()=>!video.seeking&&video.readyState>=2);
    await ready();
    const go=async t=>{await p.evaluate(t=>jumpTo(t),t);await ready()};
    const slots=()=>p.locator('#deck button.slot').count();
    assert.equal(await p.locator('.layout .portrait').count(),12);
    assert.equal(await p.locator('#deck .unknown').count(),24);
    assert.equal(await p.locator('#deck .petcard').count(),6);
    assert.equal(await p.locator('.home [data-pick]').count(),6);
    assert.equal(await p.locator('.lineup img').count(),12);
    assert.ok(await p.locator('#opening').isVisible());
    assert.equal(await p.locator('.top').count(),0);
    assert.ok(await p.locator('.dock').isHidden());
    assert.ok(await p.locator('.panel').isHidden());
    assert.deepEqual(await p.locator('.nature strong,.invest strong').allTextContents(),Array(12).fill('？'));
    await p.click('#introToggle');
    assert.ok(await p.locator('#opening').isHidden());
    await p.click('#introToggle');
    await p.click('.home [data-pick="16.7"]');await ready();
    await p.click('.matchRibbon .watch button');await ready();
    assert.ok(Math.abs(await p.evaluate(()=>video.currentTime)-321.55)<.02);
    assert.ok(await p.locator('#opening').isHidden());
    await go(0);
    await p.click('#cover');
    await p.waitForFunction(()=>video.currentTime>.16);
    await p.click('#play');
    assert.ok(await p.evaluate(()=>video.paused));
    await p.click('#speed');await p.click('button[data-speed="2"]');
    assert.equal(await p.evaluate(()=>video.playbackRate),2);
    await p.click('#phaseB');await ready();
    assert.equal(await p.evaluate(()=>video.currentTime),20);
    assert.ok(await p.locator('.panel').isVisible());
    assert.ok(await p.locator('.dock').isVisible());
    assert.equal(await p.locator('#phaseB').getAttribute('aria-pressed'),'true');
    await p.click('#jump');await ready();assert.equal(await slots(),1);
    const checks=[[0,0],[27.1,0],[27.4,1],[49.8,2],[68,3],[94.6,4],[143.5,5],[154.8,6],[208.6,6],[223.9,6],[245.3,7],[262.5,7],[282.4,8],[305.6,9],[323,9],[355.5,10],[379.3,11],[397.6,11],[407.5,11],[415,11]];
    for(const [t,num] of checks){
      await go(t);assert.equal(await slots(),num,t+'s');
      assert.equal(await p.locator('#deck .unknown').count(),24-num);
      assert.equal(await p.locator('#deck .extra').count(),t>=397.2?1:0);
    }
    assert.equal(await p.locator('#deck .slot sup').count(),4);
    assert.deepEqual(await p.evaluate(()=>$$('.hearts').map(h=>h.querySelectorAll('span:not(.empty)').length)),[2,0]);
    assert.equal(await p.locator('#deck [data-skill="速冻"] sup').textContent(),'2');
    await p.click('#deck [data-skill="天洪"]');
    assert.equal(await p.locator('.castpic').count(),2);
    await p.locator('.cluerow').first().click();await ready();
    assert.ok(Math.abs(await p.evaluate(()=>video.currentTime)-305.58)<.02);
    assert.equal(await p.locator('#deck [data-skill="天洪"] sup').count(),0);
    assert.equal(await slots(),9);
    await p.click('#deck [data-pet="水灵"]');
    assert.match(await p.locator('#dialog').innerText(),/物防163/);


    await p.locator('.cluerow:not(.logrow)').first().click();await ready();
    assert.equal(await slots(),1);
    assert.equal(await p.evaluate(()=>video.currentTime),41.2);
    await p.click('#matchup');
    assert.equal(await p.locator('.matchline').count(),6);
    await p.screenshot({path:'work/matchup.jpg'});
    await p.locator('.matchline').nth(4).click();await ready();
    assert.equal(await slots(),9);
    assert.equal(await p.locator('#allies .ally').count(),6);
    assert.equal(await p.locator('#allies .slot,#allies .nature').count(),0);
    assert.equal(await p.locator('#deck .nature').count(),6);
    assert.equal(await p.locator('#tabs').count(),0);
    await p.click('#phaseA');await ready();
    assert.ok(await p.locator('#opening').isVisible());
    for(const [t,points] of [[53.9,'？'],[54.1,'？'],[20,'？']]){
     await go(t);
     assert.equal(await p.locator('[data-name="水灵"] .nature strong').textContent(),'？');
     assert.equal(await p.locator('[data-name="水灵"] .invest strong').textContent(),points);
    }
    await p.click('#deck [data-pet="水灵"]');
    assert.equal(await p.locator('#statTable b').first().innerText(),'？');


    await p.click('.scope button');
    assert.match(await p.locator('#dialog').innerText(),/物防163/);
    await p.locator('.logrow').filter({hasText:'可用 166'}).click();await ready();
    assert.ok(Math.abs(await p.evaluate(()=>video.currentTime)-71.44)<.02);
    await p.click('#allies [data-pet="克莱因龙"]');
    assert.equal(await p.locator('#dialog .mymoves button').count(),4);
    await p.click('#dialog [data-skill="捧杀"]');
    assert.ok((await p.locator('#dialogBody').innerText()).includes('未见萌化'));
    await p.locator('.cluerow').last().click();await ready();
    assert.equal(await p.locator('#deck .check').count(),1);
    await p.click('#allies [data-pet="绒光优优"]');
    assert.equal(await p.locator('#dialog .mymoves button').count(),4);
    await p.click('#dialog [data-skill="硬化"]');
    await p.locator('.cluerow').first().click();await ready();
    assert.equal(await p.evaluate(()=>video.currentTime),318.8);
    const vitalChecks=[
     [29,'尖嘴狐仙','480 / 480','减速印记×2'],[41.4,'水灵','391 / 434','冻结×2','灼烧×10','可用 348'],
     [54,'尖嘴狐仙','356 / 480'],[64.8,'水灵','353 / 434','冻结×4','可用 267'],[70,'水灵','260 / 434','水泡盾','魔攻+70%'],
     [72,'水灵','252 / 434','可用 166','灼烧×2'],[83.9,'岚鸟','266 / 379','灼烧×15'],[87,'火羽','1%','不死鸟'],
     [100,'电球咩咩','326 / 354'],[104,'水灵','252 / 434','冻结×4'],[114.5,'水灵','165 / 434','可用 79'],
     [114.8,'水灵','78 / 434','可用 0'],[117,'水灵','0 / 434','已倒下'],[145.8,'冰钻布鲁斯','物攻+100%'],
     [162,'冰钻布鲁斯','207 / 345','灼烧×10'],[212,'克莱因龙','魔攻+70%','减速印记×2'],
     [270,'彩蝶鲨','≈17%','双攻+200%','未见萌化'],[270,'克莱因龙','减伤90%'],[290,'飞飞钥','188 / 543','魔防−50%'],
     [290,'彩蝶鲨','物攻+200%'],[324,'绒光优优','58 / 393'],[356,'布灵布灵','≈37%','旧玩具×5'],
     [402,'布灵布灵','≈5%','强化×16'],[415,'电球咩咩','215 / 354'],[41.5,'水灵','391 / 434','冻结×2'],
    ];
    for(const [time,name,...strs] of vitalChecks){
      await go(time);
      const value=await p.locator('[data-name="'+name+'"]').textContent();
      for(const s of strs)assert.ok(value.includes(s),time+' '+s+' '+value);
      if(time===104)assert.ok(!value.includes('灼烧'));
      if(time===290)assert.equal(await p.locator('#deck .check').count(),0);
    }
    for(const [when,name,expect] of [[38,'尖嘴狐仙',10],[38.6,'尖嘴狐仙',7],[59,'尖嘴狐仙',5],[89,'岚鸟',3],[114.2,'电球咩咩',3],[124.2,'电球咩咩',10],[231,'克莱因龙',8],[253,'克莱因龙',6],[277,'克莱因龙',2],[288,'飞飞钥',5],[309,'飞飞钥',null],[326.5,'绒光优优',7],[357,'绒光优优',5],[381,'岚鸟',null],[403,'电球咩咩',7],[414,'电球咩咩',2],[116,'电球咩咩',3]]){
      await go(when);
      assert.equal(await p.locator('[data-name="'+name+'"] .ennum').innerText(),expect?expect+' / 10':'—',name+' '+when);
    }
    for(const [name,exit,back] of [['水灵',76.5,104],['岚鸟',88.2,370],['冰钻布鲁斯',182,218]]){
      const row=p.locator('[data-name="'+name+'"] .badges');
      for(const t of [exit-.2,exit+.2,back,exit-.2]){
        await go(t);
        assert.equal((await row.innerText()).includes('灼烧'),t<exit);
        if(name==='水灵')assert.ok((await row.innerText()).includes('冻结×4'));
        if(t===exit+.2)assert.ok((await p.locator('#live').innerText()).includes('下场清除'));
      }
    }
    for(const t of [276.3,310,384]){
      await go(t);
      assert.ok(await p.locator('#fieldMark').isVisible());
      assert.equal(await p.locator('#allies .field').count(),0);
    }
    for(const t of [278.6,315.5,390]){
      await go(t);
      assert.ok(await p.locator('#fieldMark').isHidden());
      assert.equal(await p.locator('#allies .focused .field').count(),1);
    }
    assert.deepEqual(await p.evaluate(()=>['fire','debuff','ice','charm'].map(k=>statusPeriod('水灵',[72,111,'测试',k])[1])),[76.5,76.5,111,111]);
    for(const [name,t] of Object.entries(await p.evaluate(()=>defeats))){
      for(const at of [t-.05,t+.05,t-.05]){
       await go(at);
       assert.equal(await p.locator('[data-name="'+name+'"] .portrait img').evaluate(n=>getComputedStyle(n).filter.includes('grayscale(1)')),at>=t,name+' '+at);
      }
    }
    await go(415);
    assert.equal(await p.locator('.portrait.defeated').count(),6);
    assert.equal(await p.locator('[data-name="火羽"] .defeated').count(),0);
    assert.deepEqual(await p.evaluate(()=>powerCounts(1,8,[{side:1,kind:'首领化',t:2},{side:0,kind:'愿力',t:7},{side:1,kind:'愿力',t:12}])),{愿力:0,首领化:1});
    for(const t of [344.4,344.46,350,370,342,415]){
      await go(t);
      assert.deepEqual(await p.locator('.power b').allTextContents(),[t<344.43?'0':'1','0','0','0']);
      await p.click('#myPower');
      assert.equal(await p.locator('.cluerow').count(),t<344.43?0:t<346?2:t<355.4?3:4);
      await p.keyboard.press('Escape');
    }
    await p.click('#theirPower');
    assert.equal(await p.locator('.cluerow').count(),0);
    await p.keyboard.press('Escape');
    await p.click('#myPower');
    await p.locator('.cluerow').nth(1).click();await ready();
    assert.equal(await p.evaluate(()=>video.currentTime),343.4);
    assert.equal(await p.locator('#myPower b').first().textContent(),'0');
    const issues=await p.evaluate(()=>{
      const failures=[];
      for(const t of renderTimes){
       update(true,t);
       for(const p of [...myTeam,...rival]){
         const hp=vitals(p,t);
         if(hp.ratio>100||hp.ratio<0||(!hp.ratio&&hp.states.length))failures.push([p,t,hp]);
         if(hp.label!=$('[data-name="'+p+'"] .hpnum').textContent)failures.push([p,t,'数值不一致']);
       }
      }
      update(true);
      return failures;
    });
    assert.deepEqual(issues,[]);
    const configs=await p.evaluate(()=>{
      for(const name of [...myTeam,...rival])for(const t of [0,...clues.map(c=>c.t),Infinity]){
        if(infer(name,t).cols.some(a=>!a.length))throw Error(name+' 缺少候选 '+t);
      }
      return [...myTeam,...rival].map(p=>[p,infer(p,Infinity).lock,infer(p,Infinity).calc]);
    });
    
    assert.deepEqual(configs[0][2],[354,140,183,160,165,267]);
    assert.deepEqual(configs[9][2].slice(2,4),[208,127]);
    assert.deepEqual(configs[11][2].slice(1,5),[220,null,195,166]);
    assert.ok(configs[7][2].every(x=>x===null));
    await p.click('#results');
    assert.equal(await p.locator('.summaryRow').count(),12);
    await p.locator('.summaryRow').last().click();
    assert.match(await p.locator('#dialog').innerText(),/343 ÷/);
    assert.match(await p.locator('#dialog').innerText(),/362（点生命.+353（未点生命/);
    assert.deepEqual(await p.evaluate(()=>[infer('水灵',98).hp,infer('冰钻布鲁斯',204).hp,clues.filter(c=>c.bench).map(c=>c.value)]),[434,345,[59,60]]);
    await p.keyboard.press('Escape');
    await go(415);
    for(const name of configs.map(r=>r[0])){
      await p.click('.layout .petTop[data-pet="'+name+'"]');
      await p.evaluate(()=>Promise.all($$('#dialog img').map(im=>im.decode())));
      assert.equal(await p.locator('.table b').count(),6);
      await p.keyboard.press('Escape');
    }
    const downloading=p.waitForEvent('download');
    await p.click('#save');
    const dl=await downloading;
    const file=path.join('work',dl.suggestedFilename());
    await dl.saveAs(file);
    assert.ok(fs.readFileSync(file,'utf8').includes('05:21.4'));
    assert.equal(fs.readFileSync(file,'utf8'),'\ufeff'+await p.evaluate(()=>report()));
    for(const [width,height] of [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1024,768],[390,844],[360,800]]){
      await p.setViewportSize({width,height});
      for(const t of [0,3.5,7,11,14,18,20,70,270,310,356,415]){
       await go(t);
       const err=await p.evaluate(()=>$$('.life,.who,.badges,.slots,.ally,.panel,.nav,.teamPet,.matchRibbon,.lineup,.targets,.myhead,.dockhead,.allyname,.buttons').filter(n=>n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2).map(n=>[n.className,n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]));
       if(err.length)console.log(width,t,err);
       assert.equal(err.length,0);
      }
      const size=await p.evaluate(()=>[document.documentElement.scrollWidth,$('#deck').getBoundingClientRect().bottom]);
      assert.ok(size[0]<=width&& (width<=1050||size[1]<=height),[width,height,size].join(','));
    }
    await p.click('#jump');await ready();assert.equal(await slots(),0);
    assert.equal(await p.locator('#deck .unknown').count(),24);
    assert.deepEqual(errors,[]);
    console.log('通过。播放器、20 个时点、回退、12 只精灵配点、技能证据、两阶段、愿力与首领化、击倒变灰、我方能量、退场与继承、25 组血量与状态、战报和 8 种尺寸均正常。');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

