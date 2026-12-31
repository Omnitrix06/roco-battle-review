import cv2 as cv,numpy as np,re
from collections import Counter

def bar(a,side):
    x=44 if side else 51
    b,g,r=a[21:26,x:x+81].mean(axis=0).T
    if side:
        on=((g-b>19)&(g-r>6))|((r-b>37)&(r-g>19)&(g-b>18))|((r-g>31)&(r-b>28))|((b-r>29)&(g-r>21))
    else:on=(np.maximum(g,r)-b>50)&(np.maximum(r,g)>85)
    # Reject isolated pixels outside the bar.
    pix=np.where(on & (np.convolve(on,[1,1,1],'same')>=2))[0]
    return int(pix[-1])+1 if len(pix) else 0

def live(a,b):
    dot=b[33:40,68:128]
    return ((dot.min(2)>165).sum()>46 and (dot.max(2)<105).sum()>48 and
        (a[32:40,50:111].min(2)>172).sum()>74)
def sample(s,read):
    obs=[];last=None;refs={};first=None
    for t,a,b in s.heads:
        if not live(a,b):continue
        l,r=bar(a,False),bar(b,True)
        if first is None:first=t
        rec=[t,l,r,[],[],[]]
        obs.append(rec)
        for key,patch,delay in [(0,a[4:19,50:113],14),(1,b[4:19,44:108],14),(2,a[19:27,72:110],4),(3,a[32:41,122:133],5)]:
            if key in refs:
                ts,old=refs[key]
                if t-ts<delay and np.mean(cv.absdiff(old,patch))<([19,15,5,12][key]):continue
                if t-ts<.7:continue
            refs[key]=t,patch
            if key<2:rec[3].append([key,read(patch)])
            if key==2:
                for crop in (patch,255-patch[:,:,2],255-patch[:,:,0],a[19:28,70:112]):
                    v=re.fullmatch(r'(\d{1,3}).(\d{3})',read(crop).strip())
                    if v:rec[4].append([int(v[1]),int(v[2])])
            if key==3:rec[5]=[read(a[32:41,120:132]),read(a[32:41,121:134])]
    return obs

def switches(im,stream,obs):
    """Track the lineup slot independently of nicknames. Require multiple consistent portraits."""
    valid=set(o[0] for o in obs)
    out=[]
    for side,x in enumerate((67,782)):
        refs=[]
        for y in (129,172,216,260,304,347):
            patch=im[y-18:y+2,x-9:x+10]
            if side:patch=cv.flip(patch,1)
            refs.append([cv.resize(patch,(d,d)) for d in (17,19,21,23)])
        run=[];prev=None;last=-1
        for t,*crops in stream.heads:
            if t not in valid or t-last<.18:continue
            last=t;center=29 if side else 33
            a=crops[side][:34,center-17:center+18]
            match=sorted((max(cv.minMaxLoc(cv.matchTemplate(a,r,cv.TM_CCOEFF_NORMED))[1] for r in rs),i) for i,rs in enumerate(refs))
            (score,i)=match[-1]
            if score<.48 or score-match[-2][0]<.025:continue
            p=i+side*6
            if run and (run[-1][1]!=p or t-run[-1][0]>1.1):run=[]
            run.append((t,p))
            if len(run)>=3 and prev!=p:
                out.append(run[0]);prev=p
    filtered=[]
    for side in range(2):
        track=[e for e in out if e[1]//6==side]
        for i,(u,p) in enumerate(track):
            if 0<i<len(track)-1 and track[i-1][1]==track[i+1][1] and track[i+1][0]-u<1.6:continue
            if not filtered or filtered[-1][1]!=p:filtered.append((u,p))
    return sorted(filtered)
