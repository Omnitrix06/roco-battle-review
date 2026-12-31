"""在固定版本的独立源码副本首次或重复构建。使用 npm ci 预装的依赖。"""
from pathlib import Path
import os,sys,shutil,subprocess
ROOT=Path(__file__).resolve().parent.parent
SRC=Path(sys.argv[1]).resolve()
node=sys.argv[2] if len(sys.argv)>2 else 'node'
os.chdir(SRC)
def patch(file,old,new):
 p=Path(file);s=p.read_text(encoding='utf-8-sig')
 if new in s:return
 assert old in s,file
 p.write_text(s.replace(old,new,1),encoding='utf8')
shutil.copy(ROOT/'integration/bridge.js','src/review-bridge.js')
patch('src/App.jsx','import { useCalculatorSession }','import { bindReplay } from "./review-bridge.js";\nimport { useCalculatorSession }')
s='const state = useMemo(() => withS6BossSkills(snapshot, sessionState), [snapshot, sessionState]);'
patch('src/App.jsx',s,s+'\n  useEffect(() => bindReplay(snapshot,dispatch,setActiveDirection,stateRef),[snapshot,dispatch,setActiveDirection,stateRef]);')
patch('src/main.jsx','if ("serviceWorker" in navigator','if (false && "serviceWorker" in navigator')
patch('src/hooks/useFirstRunGuide.js','!isFirstRunGuideCompleted(storage) && globalThis.innerWidth > 640','false /* 复盘模式从计算器工具菜单启动引导 */')
patch('config/vite.config.mjs','minify: "terser"','minify: true')
Path('review-api.mjs').write_text("""export {calculatePanelStat} from './src/domain/stat.js';
export {calculateDamage} from './src/domain/damage.js';
export {getTypeMultiplier} from './src/domain/type-chart.js';
export {NATURES} from './src/domain/natures.js';
export {abilityAdjustedStat,defenseStatForDamage} from './src/domain/skill-result/numeric.js';
""",encoding='utf8')
subprocess.run([node,'--input-type=module','-e',"""import {rolldown} from 'rolldown';const b=await rolldown({input:'review-api.mjs'}); await b.write({format:'iife',name:'Evenstar',file:'review-api.js',banner:'/* Evenstar-tools/roco-calculator MIT · see Evenstar-LICENSE.txt */'});"""],check=True)
shutil.copy('review-api.js',ROOT/'engine.js')
shutil.copy('LICENSE',ROOT/'Evenstar-LICENSE.txt')
subprocess.run([node,'node_modules/vite/bin/vite.js','build','--mode','cn','--config','config/vite.cn.s6.config.mjs'],check=True)
dest=ROOT/'计算器'
shutil.copytree('dist/client',dest,dirs_exist_ok=True)
if Path('docs/legal/THIRD_PARTY_NOTICES.md').exists():shutil.copy('docs/legal/THIRD_PARTY_NOTICES.md',dest)
shutil.copy('LICENSE',dest)
patch(dest/'index.html','</body>','<script defer src="/studio/model.js"></script><script defer src="/studio/studio.js"></script></body>')
