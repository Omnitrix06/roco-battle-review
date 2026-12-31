"""从同一份播放器和原片生成可独立打开的 HTML，另打包含源码、录像和战报的工程。"""
from pathlib import Path
import base64,json,os,zipfile
os.chdir(Path(__file__).resolve().parents[1])
def read(path):
    return Path(path).read_text(encoding="utf-8-sig")
def uri(path,kind='image/png'):
    return "data:"+kind+";base64,"+base64.b64encode(Path(path).read_bytes()).decode('ascii')

def source(embedded=False):
    db=json.loads(read('studio/catalog.json'))
    scan=json.loads(read('studio/auto.json'))
    db['local']={p.stem:uri(p) if embedded else p.as_posix() for p in sorted(Path('assets/icons').glob('*.png'))}
    return 'window.reviewSource='+json.dumps(dict(catalog=db,project=scan,sample=True,manual=False,url=''),ensure_ascii=False).replace('</','<\\/')+';'

def portable():
    Path('assets/auto.js').write_text(source(),encoding='utf8')
    html=read("index.html").replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>')
    paths=['assets/icons/水灵.png','assets/poster.jpg','assets/lineup.jpg','assets/replay.mp4']
    for path,kind in zip(paths,('image/png','image/jpeg','image/jpeg','video/mp4')):
        html=html.replace('"'+path+'"','"'+uri(path,kind)+'"')
    html=html.replace('<link rel="stylesheet" href="broadcast.css">','<style>'+read('broadcast.css')+'</style>')
    for file in ('engine.js','studio/model.js','assets/auto.js','solver.js','analysis.js','app.js','manual.js'):
        js=source(True) if file=='assets/auto.js' else read(file)
        html=html.replace('<script src="'+file+'"></script>', '<script>\n'+js+'\n</script>')
    target=Path('水灵篇_单文件复盘.html')
    target.write_text(html,encoding='utf8')
    print(target,target.stat().st_size)

def make_archive(folder,files):
    target=Path(folder+'.zip')
    temp=Path('work')/(folder+'.tmp.zip')
    with zipfile.ZipFile(temp,'w') as z:
        for p in files:
            method=zipfile.ZIP_STORED if p.suffix in ('.mp4','.png','.jpg') else zipfile.ZIP_DEFLATED
            z.write(p,folder+'/'+p.as_posix(),compress_type=method)
    with zipfile.ZipFile(temp) as z:
        error=z.testzip()
        if error: raise IOError(error)
    temp.replace(target)
    print(target,len(files),'files',target.stat().st_size)

def collect(folder):
    return [p for p in sorted(Path(folder).rglob('*')) if p.is_file() and '__pycache__' not in p.parts and p.suffix not in ('.part','.pyc')]

def pack():
    shared=[Path('一键更新图标.cmd'),Path('图标库说明.md')]+collect('图标库')
    files=[Path(s) for s in ('index.html','app.js','analysis.js','style.css','broadcast.css','manual.js','solver.js','README.md','双击打开复盘.cmd','水灵篇_全场战报.md','水灵篇_复盘预览.jpg','水灵篇_开局对位.jpg')]
    files += [Path(s) for s in ('engine.js','Evenstar-LICENSE.txt','server.py','手动复盘.cmd','视频自动复盘.cmd','安装识别组件.cmd')]
    files += collect('计算器')+collect('studio')+collect('integration')
    media=collect('assets/icons')+[Path('assets')/n for n in ('battle.mp4','replay.mp4','lineup.jpg','poster.jpg','auto.js')]
    scripts=[Path('tools')/n for n in 'bundle.py floating.py glow.py hud.py interpret.py percentage.py portraits.py recognize.py requirements.txt signals.py sync_icons.py test_sync.py test-studio.cjs test-manual.cjs test-layout.cjs film.py render.py export.css export.cjs'.split()]
    make_archive('水灵篇_复盘项目',files+media+scripts+shared)
    make_archive('洛克王国世界_Wiki图标库',shared+[Path('tools/sync_icons.py'),Path('tools/test_sync.py')])

if __name__=='__main__':
    Path('work').mkdir(exist_ok=True)
    portable()
    pack()
