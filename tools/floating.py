"""Read the pixel font of in-game damage numbers. No video samples or known hit values."""
import cv2 as cv
import numpy as np
from collections import defaultdict, Counter
from functools import lru_cache
# Digits on a 3 by 5 grid, high bit is the left cell.
GLYPHS=['75557','62227','71747','71717','55572','74717','74757','71122','75757','75717']
def glyph(k):
    g=np.array([[int(y)>>x&1 for x in (2,1,0)] for y in GLYPHS[k]],np.float32)
    a=cv.resize(g,(9,12),interpolation=cv.INTER_LINEAR)
    a=np.clip((a-.25)*2,0,1)
    if k in (2,7):
        for i in range(2,10):
            x=round((7-(i-2)*.57 if k==7 else 6-(i-2)*.83))
            a[i]=0;a[i,x:x+3]=1
    if k==0:a[2:10]=[1,1,1,.5,0,.5,1,1,1]
    if k==4:
        a[:7]=[1,1,0,0,0,1,1,1,0]
        a[7:9]=1;a[9:]=[0,0,0,0,0,1,1,1,0]
    if k==1:a[:3,:6]=1
    if k==8:a[2:5,3:6]=0;a[7:10,3:6]=0
    return a
def templates():
    out=[]
    for k in range(10):
        a=cv.resize(glyph(k),(9,11),interpolation=cv.INTER_AREA)
        g=cv.GaussianBlur(np.pad(a,((1,1),(1,1))),(3,3),.57)
        g-=g.mean();out.append(g/np.linalg.norm(g))
    return np.array(out).reshape(10,-1)
T=templates()
def windows(a):
    # Propose digit-sized islands under different light levels, then score the full row.
    g=cv.cvtColor(a,cv.COLOR_BGR2GRAY)
    b,gr,r=cv.split(a)
    seen=set()
    for ch,lo in [(g,194),(g,144),(r,177),(b,208),(gr,152)]:
        for x,y,w,h,area in cv.connectedComponentsWithStats(cv.threshold(ch,lo,255,0)[1],8)[2][1:]:
            if not (5<=w<=13 and 9<=h<=15 and 29<=area<=142):continue
            seen.add((int(x+w//2),int(y+h//2)))
    return seen
def digits(a):
    cand=windows(a)
    if not cand:return []
    # 13-pixel advance. Try both neighboring positions for joined or partially covered symbols.
    xy=np.array(list(cand))
    xy=(xy[:,None,:]+np.array([[dx,dy] for dx in [-26,-13,0,13,26] for dy in [0]])).reshape(-1,2)
    x,y=xy.T
    height,width=a.shape[:2]
    mask=(x>7)&(x<width-8)&(y>8)&(y<height-9)
    if not mask.any():return []
    xy=xy[mask]
    near=np.array([(dx,dy) for dy in range(-2,3) for dx in range(-2,3)])
    pos=(xy[:,None,:]+near).reshape(-1,2)
    # centered on each of the candidate bounding boxes
    view=np.lib.stride_tricks.sliding_window_view(a,(13,11),axis=(0,1))
    blocks=view[pos[:,1]-6,pos[:,0]-5].reshape(len(pos),3,-1).astype('f')
    mean=blocks.mean(2,keepdims=True)
    dif=blocks-mean
    # The strongest channel has most contrast against the outline.
    z=dif[np.arange(len(pos)),np.argmax(mean[:,:,0],axis=1)]*.75+dif.mean(1)*.25
    green=(mean[:,1,0]-np.maximum(mean[:,0,0],mean[:,2,0]))>16
    z[green]=dif[green,1]
    corr=cv.gemm(z,T,1,None,0,flags=cv.GEMM_2_T)
    corr/=np.maximum(128,np.linalg.norm(z,axis=1,keepdims=True))
    hits={}
    for i in np.where(corr.max(1)>.435)[0]:
        x,y=map(int,pos[i]);v=corr[i];k=int(v.argmax())
        ink=blocks[i,:,T[k]>.02].mean(0)
        if max(ink)<123:continue
        hits[x,y]=(float(v[k]),k,ink)
    found=[]
    for (x,y),(sc,k,ink) in sorted(hits.items(),key=lambda p:-p[1][0]):
        if any(abs(x-q[0])<6 and abs(y-q[1])<5 for q in found):continue
        found.append((x,y,sc,k,ink))
    rows=[]
    def adjacent(u,v):
        return 11<=v[0]-u[0]<=15 and abs(v[1]-u[1])<=1 and np.linalg.norm(u[4]-v[4])<67
    for first in sorted(found,key=lambda v:v[0]):
        x,y,s,k,color=first
        if any(adjacent(q,first) for q in found):continue
        row=[first]
        for j in range(3):
            opts=[w for w in found if adjacent(row[-1],w)]
            if not opts:break
            row.append(max(opts,key=lambda q:q[2]))
        if len(row)<2 and s<.69:continue
        score=np.mean([q[2] for q in row])
        if score<.485:continue
        rows.append([x,y,round(float(score),3),''.join(str(q[3]) for q in row)])
    return rows
