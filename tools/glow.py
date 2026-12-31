"""Detect dark silhouettes of damage digits against bright skill flashes."""
import numpy as np, cv2 as cv
from tools.floating import glyph

def silhouette(k):
    a=np.pad(cv.resize(glyph(k),(9,11),interpolation=cv.INTER_AREA),2)
    d=cv.dilate(a,np.ones((3,3),'uint8'))
    b=cv.dilate(d,np.ones((3,3),'uint8'))
    return -d-.45*b
T=np.array([silhouette(i) for i in range(10)]).reshape(10,-1)
T-=T.mean(1,keepdims=True)
T/=np.linalg.norm(T,axis=1,keepdims=True)
def read(a):
    gray=cv.cvtColor(a,6)
    if np.count_nonzero(gray>225)<230:return []
    pos=set()
    for ch,lo in [(gray,212),(a[:,:,2],190),(gray,175),(gray,230)]:
        for x,y,w,h,n in cv.connectedComponentsWithStats(cv.threshold(ch,lo,255,1)[1],8)[2][1:]:
            if 6<=w<=15 and 10<=h<=18 and 48<=n<=200:
                pos.add((int(x+w//2),int(y+h//2)))
    if not pos:return []
    loc=np.array(list(pos))
    xy=(loc[:,None,:]+np.array([(i,j) for i in (-26,-13,0,13,26) for j in [0]])).reshape(-1,2)
    x,y=xy.T
    xy=xy[(x>8)&(x<a.shape[1]-9)&(y>9)&(y<a.shape[0]-10)]
    if len(xy)==0:return []
    pts=(xy[:,None,:]+np.mgrid[-2:3,-2:3].reshape(2,-1).T).reshape(-1,2)
    best=None
    for ch in (gray,a[:,:,2]):
        z=np.lib.stride_tricks.sliding_window_view(ch,(15,13))[pts[:,1]-7,pts[:,0]-6].reshape(-1,195).astype('f')
        z-=z.mean(1,keepdims=True)
        z/=np.maximum(100,np.linalg.norm(z,axis=1,keepdims=True))
        score=cv.gemm(z,T,1,None,0,flags=cv.GEMM_2_T)
        best=score if best is None else np.maximum(best,score)
    rows=[]
    match=best.reshape(-1,25,10)
    for j in range(len(loc)):
        for k in range(3):
            sub=match[5*j+k:5*j+k+3]
            if len(sub)<3 or sub.max((1,2)).min()<.60:continue
            ids=sub.max(2).argmax(1)
            p=pts[(5*j+k+np.arange(3))*25+ids]
            if np.ptp(p[:,1])>1 or np.max(abs(np.diff(p[:,0])-13))>2:continue
            row=[int(p[0,0]),int(p[0,1]),round(float(sub.max((1,2)).mean()),3),''.join(map(str,sub.max(1).argmax(1)))]
            if row not in rows:rows.append(row)
    return rows
