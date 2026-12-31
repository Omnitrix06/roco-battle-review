const {chromium}=require('playwright'),{pathToFileURL}=require('url'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await b.newPage({viewport:{width:1600,height:900}});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 page.setDefaultTimeout(7000);
 for (const mode of ['file','manual']){
 let f=page;
 if(mode==='file')await page.goto(pathToFileURL(path.resolve('白河愁_最新投稿测试.html')).href);
 else{
 await page.goto(process.argv[2]+'/?mode=manual');
 await page.locator('input#video').setInputFiles('work/BV13V2tzcEnr.mp4');
 await page.waitForTimeout(320);
 await page.locator('#import').setInputFiles('白河愁_自动识别.json');
 await page.waitForTimeout(550);
 f=await page.locator('iframe#player').elementHandle().then(e=>e.contentFrame());
 }
 await f.waitForFunction(()=>typeof jumpTo==='function'&&video.readyState>0&&typeof setManual==='function');
 await f.evaluate(()=>jumpTo(401));await f.waitForFunction(()=>!video.seeking&&Math.abs(video.currentTime-401)<.2&&video.readyState>=2);
 for(const [width,height] of [[1600,900],[1920,1080],[1366,768],[1280,720],[1120,820],[1024,768],[900,600],[420,840]]){
 await page.setViewportSize({width,height});await page.waitForTimeout(175);
 const m=await f.evaluate(()=>{
 const box=s=>{const r=document.querySelector(s)?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height,r.bottom].map(Math.round)};
 return {vw:innerWidth,vh:innerHeight,native:[video.videoWidth,video.videoHeight],v:box('#video'),s:box('#screen'),team:box('.panel'),deck:box('#deck'),dock:box('.dock'),calc:box('#calculator'),doc:document.documentElement.scrollWidth};
 });
 assert.ok(m.doc<=width+1&&m.v[2]<=width&&m.v[4]<=height+1,JSON.stringify(m));
 assert.equal(await f.locator('#video').evaluate(v=>getComputedStyle(v).objectFit),'contain');
 console.log(mode,width,JSON.stringify(m));
 if([1600,1280,1024].includes(width))await page.screenshot({path:'work/'+mode+width+'.jpg',quality:90});
 }
 await page.setViewportSize({width:1600,height:900});await page.waitForTimeout(200);
 await f.locator('#fit').click();
 await page.waitForTimeout(160);
 const same=await f.evaluate(()=>[document.querySelector('#deck').getBoundingClientRect().bottom,innerHeight]);
 console.log(mode,'同屏',same);assert.ok(same[0]<=same[1]+1);
 await f.locator('#fit').click();
 await f.locator('#preview').click();
 await f.waitForFunction(()=>document.body.classList.contains('clean')&&document.fullscreenElement===document.documentElement);
 await page.waitForTimeout(200);
 const view=await f.evaluate(()=>{const s=document.querySelector('#screen').getBoundingClientRect();return [innerWidth,innerHeight,s.width,s.height,document.querySelector('.dock').getBoundingClientRect().bottom]});
 assert.ok(view[4]<=view[1]+1&&Math.abs(view[2]/view[3]-16/9)<.002,JSON.stringify(view));
 await page.screenshot({path:'work/'+mode+'Clean.jpg',quality:90});
 await page.keyboard.press('p');
 await f.waitForFunction(()=>!document.fullscreenElement&&!document.body.classList.contains('clean'));
 await f.locator('#full').click();await f.waitForFunction(()=>document.fullscreenElement?.id==='player');
 await page.keyboard.press('f');await f.waitForFunction(()=>!document.fullscreenElement);
 console.log(mode,'成片与全屏返回',view);
 }
 assert.deepEqual(errors,[]);
 } finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
