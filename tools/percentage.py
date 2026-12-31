"""Read the numerical percentage inside the right HUD, with cross-frame checks."""
from collections import Counter
import cv2 as cv, numpy as np, re

def sample(stream,obs,read):
    frames={t:b for t,_,b in stream.heads}
    votes=[];last=-5;prev=-1
    for i,(t,l,r,*_) in enumerate(obs):
        if t-last<.45 or abs(r-prev)<2 and t-last<3:continue
        items=[u for u,_,v,*_ in obs[i:i+6] if u<=t+.55 and abs(v-r)<2]
        if len(items)<4:continue
        last=t;prev=r
        # Small white digits on a colored bar. Do not treat a fixed channel logo as a number.
        a=np.median([frames[u][18:28,65:105] for u in items],axis=0).astype('uint8')
        results=Counter()
        for view in [a[:,5:35],255-a[:,6:34,0],255-cv.cvtColor(a,6)[:,5:35],a[1:9,8:32],255-a[1:9,10:30,0],a[:,8:32],255-a[1:9,8:32,0]]:
            text=read(view).replace(' ','')
            m=re.fullmatch(r'(100|[1-9]?\d)[%％Xx][堂E室营]?',text)
            if text.startswith("100") and r>=79:results[100]+=1
            elif m and abs(int(m[1])-r*100/81)<=5:results[int(m[1])]+=1
        if results and results.most_common()[0][1]>=2:votes.append((t,results.most_common()[0][0]))
    return votes

