"""洛克王国世界 WIKI 图鉴增量同步。Python 3.9+ 标准库，无需安装依赖。"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import quote, urlsplit
from urllib.error import HTTPError
import argparse, csv, hashlib, html, io, json, os, re, struct, sys, time, threading, zlib

ROOT = Path(__file__).resolve().parents[1] / '图标库'
SITE = 'https://wiki.biligame.com/nrc/'
CATALOGS = {
    '宠物': ('精灵图鉴', 'npc-card', 'id', 'npc-art-head', r'npc-card-target"><a [^>]*title="([^"]+)"'),
    '技能': ('技能图鉴', 'nrc-skill-catalog-card', 'skill-catalog-id', 'nrc-skill-catalog-card-icon', r'nrc-skill-catalog-card-name">([^<]+)'),
}
lock = threading.Lock()
next_request = 0.0

def fetch(url):
    global next_request
    for attempt in range(4):
        with lock:
            time.sleep(max(0, next_request - time.monotonic()))
            next_request = time.monotonic() + .16
        try:
            req = Request(url, headers={'User-Agent': 'RocoReplayIconSync/1.0 (personal offline index)', 'Referer': SITE})
            with urlopen(req, timeout=22) as response:
                return response.read()
        except (OSError, HTTPError) as exc:
            if attempt == 3 or getattr(exc, 'code', 0) in (401,403,404):
                raise
            delay = 2 ** (attempt+1)
            if getattr(exc, 'code', 0) == 429:
                delay = max(30, int(exc.headers.get('Retry-After', '30')))
                with lock:
                    next_request = time.monotonic()+delay
            time.sleep(delay)

def parse(group, page):
    title, card, key, icon, name_pattern = CATALOGS[group]
    source = SITE + quote(title)
    rows = re.split(r'<div\s+class="'+card+r'"\s+', page)[1:]
    if not rows or len(rows) != len(re.findall(r'\bdata-'+key+'="[a-zA-Z0-9_-]+',page)):
        raise ValueError(title+' 版式变化或返回不完整，请检查图鉴卡片')
    records, files = {}, set()
    for row in rows:
        code = re.search('data-'+key+'="([A-Za-z0-9_-]+)"', row)[1]
        name = html.unescape(re.search(name_pattern,row)[1]).strip()
        link = html.unescape(re.search(r'class="'+icon+r'">\s*<img [^>]*?\bsrc="([^"]+)"',row)[1])
        if '/thumb/' in link:
            link = link.replace('/thumb/', '/').rsplit('/',1)[0]
        u = urlsplit(link)
        if u.scheme != 'https' or u.netloc != 'patchwiki.biligame.com' or not re.fullmatch(r'/images/nrc/[\w./-]+\.png',u.path):
            raise ValueError('图标链接格式异常 '+link)
        stem = re.sub(r'[\x00-\x1f\\/:*?"<>|]', '_', name).rstrip(' .')[:100]
        if not stem or stem.casefold() in files or stem.upper() in {'CON','PRN','AUX','NUL'}:
            stem += '_'+code
        if code in records or stem.casefold() in files:
            raise ValueError('图鉴条目重复 '+code)
        files.add(stem.casefold())
        records[code] = dict(group=group,name=name,url=link,path=group+'/'+stem+'.png',source=source)
    return records

def valid(data):
    if not data.startswith(b'\x89PNG\r\n\x1a\n') or data[12:16]!=b'IHDR':
        return False
    pos=8
    while pos+12<=len(data):
        n=int.from_bytes(data[pos:pos+4],'big')
        end=pos+8+n
        if end+4>len(data) or zlib.crc32(data[pos+4:end])!=int.from_bytes(data[end:end+4],'big'):
            return False
        if data[pos+4:pos+8]==b'IEND':
            return end+4==len(data)
        pos=end+4
    return False

def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp = path.with_suffix(path.suffix+'.part')
    tmp.write_bytes(data if isinstance(data,bytes) else data.encode('utf8'))
    tmp.replace(path)

def sync(root, check=False, get=fetch):
    manifest=root/'清单.json'
    prior=json.loads(manifest.read_text('utf8')) if manifest.exists() else {}
    now={}
    errors=[]
    for group,(title,*_) in CATALOGS.items():
        try:
            got=parse(group,get(SITE+quote(title)).decode('utf8'))
            old_count=sum(r['group']==group for r in prior.values())
            if len(got)<old_count*.85:
                raise ValueError('图鉴条目骤减，请检查源站。保留上次索引')
            if now.keys() & got.keys():
                raise ValueError('宠物和技能共用同一图鉴编号，保留原索引')
            now.update(got)
            print(title,len(got),'条',flush=True)
        except Exception as e:
            errors.append(title+' '+str(e))
            print(errors[-1])
    if errors:
        return 1
    unchanged, jobs, changes, cache = {}, {}, [], {}
    for code,entry in now.items():
        old=prior.get(code)
        path=root/entry['path']
        reason='新增' if not old else '更新' if any(old.get(k)!=v for k,v in entry.items()) else '补缺'
        if reason=='补缺' and path.is_file():
            data=path.read_bytes()
            if valid(data) and hashlib.sha256(data).hexdigest()==old.get('sha256'):
                unchanged[code]=old
                cache[entry['url']]=path
                continue
        jobs.setdefault(entry['url'],[]).append(code)
        changes.append((reason,entry['group'],entry['name']))
    print('已验证',len(unchanged),'待同步',len(changes),'个图标',flush=True)
    if check:
        for r in changes: print(*r)
        return 0
    def download(url):
        data = cache[url].read_bytes() if url in cache else get(url)
        if not valid(data):
            raise ValueError('PNG 校验不通过')
        return data
    with ThreadPoolExecutor(4) as pool:
        tasks={pool.submit(download,url):url for url in jobs}
        for i,f in enumerate(as_completed(tasks),1):
            url=tasks[f]
            try:
                data=f.result()
                width,height=struct.unpack('>II',data[16:24])
                digest=hashlib.sha256(data).hexdigest()
                for code in jobs[url]:
                    row=now[code]
                    write(root/row['path'],data)
                    unchanged[code]=dict(row,width=width,height=height,sha256=digest)
            except Exception as e:
                msg='、'.join(now[k]['name'] for k in jobs[url])+' '+url+' '+str(e)
                errors.append(msg)
                print('未完成',msg,flush=True)
            if i%100==0 or i==len(jobs):
                print(i,'/',len(jobs),'组',flush=True)
    done={k:unchanged.get(k,prior.get(k)) for k in now if k in unchanged or k in prior}
    write(manifest,json.dumps(done,indent=2,ensure_ascii=False))
    buf=io.StringIO()
    writer=csv.writer(buf)
    writer.writerow(['图鉴ID','类别','名称','文件','宽','高','图片来源','图鉴'])
    for code,r in done.items():
        writer.writerow([code]+[r[k] for k in ['group','name','path','width','height','url','source']])
    write(root/'图标索引.csv',buf.getvalue().encode('utf-8-sig'))
    summary='已核验 %s / %s 个条目，本次写入 %s 个文件。'%(len(unchanged),len(now),sum(len(codes) for codes in jobs.values())-(len(now)-len(unchanged)))
    log=[str(datetime.now().astimezone().isoformat(timespec='seconds')),summary]+[' '.join(c) for c in changes]+['失败 '+msg for msg in errors]
    write(root/'最近检查.txt','\n'.join(log))
    print(summary, '存在失败项，请重试。' if errors else '同步完成。')
    return int(bool(errors))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true',help='只检查，不下载图标')
    parser.add_argument('--root',type=Path,default=ROOT,help='目标文件夹')
    args=parser.parse_args()
    sys.exit(sync(args.root,args.check))


