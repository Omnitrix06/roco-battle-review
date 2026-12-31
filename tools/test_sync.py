"""离线模拟图鉴的新增、更新、损坏、缺失和异常响应，测试用临时目录。"""
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote
import base64, json
from sync_icons import SITE, sync, valid

png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
assert valid(png)
cdn='https://patchwiki.biligame.com/images/nrc/'
pages={}
fetched=[]
def catalog(n,rev=''):
    pages[SITE+quote('精灵图鉴')]=''.join(
        f'<div class="npc-card" data-id="pet_{i}"><span class="npc-card-target"><a href="/" title="宠物{i}">X</a></span>'
        f'<div class="npc-art-head"><img src="{cdn}a/ab/p{i}{rev if i==0 else ""}.png"></div></div>'
        for i in range(n)).encode()
    pages[SITE+quote('技能图鉴')]=''.join(
        f'<div class="nrc-skill-catalog-card" data-skill-catalog-id="dc5a_{i}">'
        f'<span class="nrc-skill-catalog-card-icon"><img alt="技能{i}" src="{cdn}thumb/b/bb/s{i}.png/96px-Skill_{i}.png"></span>'
        f'<div class="nrc-skill-catalog-card-name">技能{i}</div></div>' for i in range(n)).encode()
def get(url):
    if url in pages: return pages[url]
    assert url.startswith(cdn) and '/thumb/' not in url
    fetched.append(url.rsplit('/',1)[1])
    return png
def check_files(*files):
    assert sorted(fetched)==sorted(files), fetched
    fetched.clear()

with TemporaryDirectory() as d:
    root=Path(d)
    catalog(1)
    assert sync(root,get=get)==0
    check_files('p0.png','s0.png')
    assert sync(root,get=get)==0
    check_files()
    manifest=root/'清单.json'
    initial=manifest.read_bytes()
    catalog(2)
    assert sync(root,check=True,get=get)==0
    assert initial==manifest.read_bytes()
    check_files()
    assert sync(root,get=get)==0
    check_files('p1.png','s1.png')
    assert len(json.loads(manifest.read_bytes()))==4
    (root/'宠物/宠物0.png').write_bytes(b'damaged')
    (root/'技能/技能1.png').unlink()
    assert sync(root,get=get)==0
    check_files('p0.png','s1.png')
    old=manifest.read_bytes()
    catalog(2,'new')
    assert sync(root,get=lambda url:pages.get(url,b'not png'))==1
    assert (root/'宠物/宠物0.png').read_bytes()==png and old==manifest.read_bytes()
    assert sync(root,get=get)==0
    check_files('p0new.png')
    old=manifest.read_bytes()
    catalog(1)
    assert sync(root,get=get)==1 and manifest.read_bytes()==old
    check_files()
    print('图标增量同步测试通过')

