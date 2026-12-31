"""Sample fixed HUD elements on a normalized 16:9 canvas."""
import re,cv2 as cv,numpy as np
from collections import Counter
def blue_banner(a):
    b,g,r=a.astype('i2').transpose(2,0,1)
    return ((b>145)&(b-r>29)&(g>116)).mean()>.53 and ((r>130)&(r-b>40)).sum()>34 and (a[4:15].min(2)>170).sum()>65

class Signals:
    def __init__(self):
        self.bands={};self.heads=[];self.bench=[]
    def feed(self,t,f):
        for side,(x,x2) in enumerate(((38,253),(596,814))):
            for y in [78,104]:
                a=f[y-9:y+10,x:x2];gray=cv.cvtColor(a,6)
                gold=(a[:,:,2]>190)&(a[:,:,1]>117)&(a[:,:,0]<136)
                bright=gold.mean()>.28 and (a[4:15].min(2)>170).sum()>18
                if not bright and y==78:bright=blue_banner(a)
                if not bright and ((gray<90).mean()<.48 or (gray[4:15]>155).sum()<58):continue
                b,g,r=a[4:15].astype('i2').transpose(2,0,1)
                n=int((((r>135)&(g>55)&(b<125)&(r-b>80))|((g>78)&(g-r>27)&(g-b>30))).sum())
                if n<9 and not bright:continue
                data=self.bands.setdefault((side,y),[])
                if not data or t-data[-1][-1][0]>.39 or (t-data[-1][0][0]>1.9 and np.mean(cv.absdiff(a,data[-1][-1][2]))>16) or t-data[-1][0][0]>3:data.append([])
                data[-1].append((t,n,a.copy()))
        if (f[112:135,395:483].min(axis=2)>155).mean()>.91 and (f[152:389,309:542].max(axis=2)<95).mean()>.55:
            if not self.bench or t-self.bench[-1][-1][0]>1:self.bench.append([])
            if len(self.bench[-1])<16:self.bench[-1].append((t,f[100:390,309:542].copy()))
        self.heads.append((t,f[14:60,:145].copy(),f[14:60,700:840].copy()))
    def actions(self,read):
        rows=[];self.repeated=[];templates=[]
        for (side,y),groups in self.bands.items():
            for g in groups:
                if len(g)<2:continue
                crops=sorted(g,key=lambda r:-r[1])
                texts=[]
                gold=[]
                for t,n,a in g:
                    mask=(a[:,:,2]>190)&(a[:,:,1]>117)&(a[:,:,0]<136)
                    if mask.mean()<.28 and not blue_banner(a):continue
                    # 皇冠横条。技能区在名字右侧，深橙字在绿通道上对比更好。
                    x1,x2=(37,208) if not side else (0,189)
                    img=a[4:18,x1:x2] if not side else a[2:16,x1:x2]
                    score=cv.Laplacian(img[:,:,1],cv.CV_32F).var()
                    gold.append((score,img))
                if len(gold)>=2:
                    gold.sort(key=lambda z:-z[0])
                    for j,(_,img) in enumerate(gold[:3]):
                        texts.append(read(img if not j else 255-img[:,:,1] if j==1 else 255-cv.cvtColor(img,6)))
                    if not any('出' in s or '唤' in s or '召' in s for s in texts) and len(gold)>4:
                        texts.append(read(gold[len(gold)//2][1]))
                if texts and not any('出' in s or '唤' in s or '召' in s or '了' in s for s in texts):continue
                for j,b in [(0,0),(len(g)//3,1),(len(g)//2,2)]:
                    t,n,a=crops[j]
                    img=a[1:17]
                    if a[:,:,2].mean()>172 and not side:img=a[2:19]
                    if b==1:img=img[:,10:213] if not side else img[:,13:205]
                    if b==2:img=255-cv.cvtColor(img,6)
                    texts.append(read(img))
                    if len(texts)==2 and texts[0]==texts[1]:break
                    if not b and not any(s in texts[0] for s in '使出召唤特应了！') and len(texts[0])<3:break
                # 同一边相同的能耗和技能名会出现在相同的位置。只比较技能尾部，排除宠物名和背景。
                if len(gold)>=3 and not side and any('出' in x for x in texts):
                    tile=np.median([img[1:13,117:165,1] for _,img in gold[:5]],axis=0).astype('f')
                    if tile.std()>10:
                        for prior,other in templates:
                            score=cv.matchTemplate(tile,other,cv.TM_CCOEFF_NORMED)[0,0]
                            if score>.79:self.repeated.append([g[0][0],prior,round(float(score),3)])
                        templates.append((g[0][0],tile))
                rows.append([g[0][0],side,y,len(g),texts])
        return sorted(rows)

