// 在项目目录运行 node tools/export.cjs [复盘网页] [画面目录]，需要本机 Edge 与 Playwright。
const {chromium}=require('playwright'),{pathToFileURL,fileURLToPath}=require('url'),path=require('path'),fs=require('fs');
process.chdir(path.resolve(__dirname,'..'));
const src=path.resolve(process.argv[2]||'index.html'),dir=path.resolve(process.argv[3]||'work/plates');
fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:1600,height:900}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/^https?:/,route=>route.abort());
 await p.goto(pathToFileURL(src).href);
 await p.waitForFunction(()=>typeof update==='function'&&video.readyState>=1);
 await p.addStyleTag({path:'tools/export.css'});
 const {times,large,intro,length,url}=await p.evaluate(()=>{
   video.pause();
   document.body.classList.add('clean');
   update(true,introEnd);
   const {x,y,width,height}=document.querySelector('#screen').getBoundingClientRect();
   const extra=[...Object.values(energyTrace),...Object.values(healthTrace)].flat().map(a=>a[0]);
   const transitions=[...Object.values(statusTrace)].flat().flatMap(a=>a.slice(0,2));
   const times=[...new Set([...renderTimes,...extra,...transitions,...(custom.forms||[]).map(a=>a.t),0])].filter(t=>Number.isFinite(t)&&t>=0&&t<video.duration).sort((a,b)=>a-b);
   return {times,large:[x,y,width,height],intro:introEnd,length:video.duration,url:video.currentSrc};
 });
 if(!url.startsWith('file:'))throw Error('请使用本机录像');
 const layout={large,intro,length,video:path.relative(process.cwd(),fileURLToPath(url)),width:1600,height:900};
 if(large.some(x=>x%2!==0))throw Error('合成位置应为偶数 '+large);
 console.log('录像坐标与尺寸',large,'开局秒数',intro,'共',times.length,'个时间点');
 const files=['ffconcat version 1.0'];
 const issues=new Set();
 for(let i=0;i<times.length;i++){
   const t=times[i],next=times[i+1]??length;
   const result=await p.evaluate(async t=>{
    update(true,t);
    await Promise.all($$('img').map(im=>im.decode()));
    const r=$('#screen').getBoundingClientRect();
    const over=$$('.who,.life,.slots,.badges,.myhead,.allyname,.meter,.matchRibbon,.teamPet,.slot,.vinfo').filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className+' '+n.textContent.trim()+' '+(n.scrollWidth-n.clientWidth));
    return {rect:[r.x,r.y,r.width,r.height],bottom:$('.dock').getBoundingClientRect().bottom,over};
   },t);
   if(result.rect.join()!==(t<intro?[0,0,1600,900]:large).join()||result.bottom>900)throw Error(t+' 画面越界 '+JSON.stringify(result));
   for(const s of result.over)issues.add(s);
   if(errors.length)throw Error(errors.join(' / '));
   const file='plate'+i+'.png';
   await p.screenshot({path:path.join(dir,file)});
   files.push("file '"+file+"'","option framerate 30","duration "+(next-t).toFixed(6));
 }
 files.push("file 'plate"+(times.length-1)+".png'","option framerate 30");
 if(issues.size)console.warn('请检查文字宽度',Array.from(issues).slice(0,14));
 fs.writeFileSync(path.join(dir,'layout.json'),JSON.stringify({...layout,times}));
 fs.writeFileSync(path.join(dir,'list.ffconcat'),files.join('\n')+'\n');
 console.log('分段画面完成',dir);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
