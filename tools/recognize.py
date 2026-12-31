"""仅分析游戏选宠列表、战斗 HUD 和出招条。"""
import re, json, difflib
from pathlib import Path
from collections import Counter
from tools.signals import Signals
from tools import hud, floating, glow, percentage
import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR

ROOT=Path(__file__).resolve().parents[1]
db=json.loads((ROOT/'studio/catalog.json').read_text('utf8'))
def close(s,names):
    s=''.join(re.findall('[一-鿿]',s))
    s=s.replace('绒光悠悠','绒光优优')
    if len(s)<2:return ''
    found=[p for p in names if p in s]
    if found:return max(found,key=len)
    if isinstance(names,list):
        prefixes=[p for p in names if p[:2]==s[:2]]
        if len(prefixes)==1:return prefixes[0]
    out=difflib.get_close_matches(s,names,1,cutoff=.64)
    return out[0] if out else ''
def extract(path):
    cap=cv2.VideoCapture(str(path))
    fps=cap.get(5)
    if fps<=0:raise ValueError('无法解码，请使用横屏 MP4。')
    duration=cap.get(7)/fps
    ocr=RapidOCR(intra_op_num_threads=2,inter_op_num_threads=1)
    def read(im):
        crop=cv2.resize(im,None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC)
        r=ocr(crop,use_det=False,use_cls=False)[0]
        return r[0][0] if r else ''
    def frame(t):
        cap.set(1,int(fps*t))
        ok,f=cap.read()
        return cv2.resize(f,(852,480)) if ok else None
    def panel_score(f):
        score=0
        for y in (129,172,216,260,304,347):
            for x in (116,716):
                b,g,r=f[y-2:y+3,x:x+44].reshape(-1,3).mean(0)
                score+=int(g>b+35 and g>r+14 and g>80)
        return score
    picks=[]
    for t in [1,3,5,7,10,14,18,22,26,30,35,40]:
        if t>=duration:continue
        f=frame(t)
        if f is not None:picks.append((panel_score(f),t,f))
        if picks and picks[-1][0]==12:break
    if not picks or max(picks,key=lambda p:p[0])[0]<7:raise ValueError('未找到完整的双方选宠画面，请在阵容与事件中填写阵容。')
    _,start,im=max(picks,key=lambda p:p[0])
    names=[];hp=[];aliases=[]
    others=[frame(t) for t in [start+1,start+2] if t<duration]
    for x in [85,685]:
        for y in [129,172,216,260,304,347]:
            votes=Counter()
            for x2 in (47,61,74):
                crop=im[y-24:y-8,x:x+x2]
                for a in (crop,255-crop[:,:,2]):
                    text=read(a)
                    if x2==47 and a is crop:aliases.append(''.join(re.findall('[一-鿿]',text)))
                    v=close(text,db['pets'])
                    if v:votes[v]+=1
                if votes and votes.most_common(1)[0][1]>=2:break
            names.append(votes.most_common()[0][0] if votes else '')
            votes.clear()
            if x==85:
                for m in [5,4]:
                    area=im[y-m:y+m,115:161]
                    for a in (area,255-area[:,:,2],255-area[:,:,0]):
                        h=re.fullmatch(r'(\d{3}).?\1',read(a))
                        if h:votes[int(h[1])]+=1
                for extra in others:
                    if extra is None or panel_score(extra)<7:continue
                    b=extra[y-5:y+5,115:161]
                    for crop in (b,255-b[:,:,2]):
                        h=re.fullmatch(r'(\d{3}).?\1',read(crop))
                        if h:votes[int(h[1])]+=1
            if not votes and x==85:
                for extra in [im]+others:
                    if extra is None or panel_score(extra)<7:continue
                    for span in (17,19,21):
                        a=extra[y-4:y+4,138-span:138+span]
                        h=re.match(r'^(\d{3}).(\d{1,3})',read(a))
                        if h and h[1].startswith(h[2]):votes[int(h[1])]+=1
                if votes and max(votes.values())<2:votes.clear()
            hp.append(votes.most_common()[0][0] if votes else 0)
    cap.release()
    # 选宠界面可能省略形态。仅在满血能区分唯一形态时补齐，公式与国服 stat.js 的 HP 保持一致。
    def fits(name,life):
        race=db['pets'][name][1][0]
        return any((((17*(race+iv)+5)//10+70)*nature+5)//10+100==life
                   for iv in (0,30) for nature in (9,10,12))
    from tools.portraits import portraits
    for i,candidates in enumerate(portraits(im,db)):
        if not candidates:continue
        best,score=candidates[0]
        if score>=.83 or score>=.78 and not names[i]:
            names[i]=best
    for i,base in enumerate(names[:6]):
        if not base or not hp[i] or fits(base,hp[i]):continue
        forms=[n for n in db['pets'] if n.startswith(base+'（') and fits(n,hp[i])]
        if len(forms)==1:names[i]=forms[0]

    capture=cv2.VideoCapture(str(path))
    stream=Signals()
    i=0; next_time=start; floats=[]; menu=[]; last_menu=-1
    while capture.grab():
        cur=i/fps;i+=1
        if cur+1e-5<next_time:continue
        next_time+=.1
        ok,f=capture.retrieve()
        if not ok:continue
        f=cv2.resize(f,(852,480))
        t=round(cur,3)
        stream.feed(t,f)
        # 首格技能的名称与当回合威力。仅在白底名称、深底数字同时可见时读数。
        if t-last_menu>.29 and (f[199:209,141:183].min(2)>157).mean()>.38 and (f[188:199,161:183].max(2)<120).mean()>.31:
            last_menu=t
            value=read(f[188:200,160:183])
            if re.fullmatch(r'[1-9]\d{1,3}',value):
                captions=[read(f[198:209,140:184]),read(f[197:211,139:185])]
                menu.append([t,int(value),captions])
        for side,(x,y) in enumerate([(171,151),(512,137)]):
            patch=f[y:y+200,x:x+200]
            for u,v,sc,d in floating.digits(patch)+glow.read(patch):
                floats.append([t,side,x+u,y+v,sc,d])
    capture.release()
    bench=[];prev={}
    def add(t,p,percent):bench.append([t,p,percent])
    for group in stream.bench:
        for t,crop in group[2::5]:
            f=np.zeros((480,852,3),np.uint8)
            f[100:390,309:542]=crop
            dy=0 if (f[141:151,381:477].min(2)>152).mean()>.6 else -9
            if '场下精灵' in read(f[114+dy:140+dy,314:390]):
                prev['panel']=t
                for y in (182,230,278,327,375):
                    y+=dy
                    options=[n for n in names[6:]+aliases[6:] if n]
                    pet=close(read(f[y-21:y-6,359:431]),options)
                    if not pet:continue
                    p=names.index(pet,6) if pet in names[6:] else aliases.index(pet,6)
                    values=Counter()
                    for margin in (4,5,6):
                        v=re.match(r'^(\d{1,3})',read(f[y-margin:y+margin,431:464]).strip())
                        if v:values[int(v[1])]+=1
                    if not values:continue
                    percent,n=values.most_common(1)[0]
                    b,g,r=f[y-2:y+3,361:533].astype(int).transpose(2,0,1)
                    pix=np.flatnonzero((((np.maximum(g,r)-b>23)&(np.maximum(g,r)>90))).sum(axis=0)>=3)
                    length=(int(pix[-1])+1)/1.72 if len(pix) else 0
                    if n>=2 and percent<=100 and abs(length-percent)<4 and prev.get(('bench',p))!=percent:
                        add(t,p,percent=percent);prev['bench',p]=percent

    obs=hud.sample(stream,read)
    return dict(switches=hud.switches(im,stream,obs),aliases=aliases,menu=menu,pct=percentage.sample(stream,obs,read),names=names,hp=hp,at=start,duration=duration,bench=bench,actions=stream.actions(read),repeats=stream.repeated,hud=obs,floats=floats)

def analyze(path):
    from tools.interpret import interpret
    return interpret(extract(path),db)

if __name__=='__main__':
    import sys
    print(json.dumps(analyze(Path(sys.argv[1])),ensure_ascii=False))
