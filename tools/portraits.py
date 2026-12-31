"""Compare the six portraits on each side of the selection screen with the installed Wiki PNGs."""
import cv2 as cv, numpy as np
from pathlib import Path
from functools import lru_cache
ROOT=Path(__file__).resolve().parents[1]

@lru_cache(maxsize=1)
def gallery():
    paths=sorted((ROOT/'图标库'/'宠物').glob('*.png'))
    items=[]
    for path in paths:
        raw=cv.imdecode(np.fromfile(path,dtype='uint8'),-1)
        if raw is None or raw.ndim<3 or raw.shape[2]!=4:continue
        icon=(raw[:,:,:3].astype('f')-36)*(raw[:,:,3:]/255.)+36
        items.append((path.stem,cv.resize(icon,(44,44),interpolation=cv.INTER_AREA).astype('uint8')))
    return items

def portraits(im,db):
    roster=[]
    for side,x in enumerate((67,782)):
        targets=[]
        for y in [129,172,216,260,304,347]:
            a=im[y-24:y+7,x-15:x+16]
            if side:a=cv.flip(a,1)
            targets.append(cv.GaussianBlur(a,(3,3),.75))
        ranked=[{} for a in targets]
        for n,img in gallery():
            if n not in db['pets']:continue
            for size in [33,36,39]:
                small=cv.GaussianBlur(cv.resize(img,(size,size)),(3,3),.8)
                # Ignore the crown and the lower rim. Search a small neighborhood for scale and crop offsets.
                tmp=small[11:size-6,7:size-7]
                for a,r in zip(targets,ranked):
                    sc=cv.minMaxLoc(cv.matchTemplate(a,tmp,cv.TM_CCOEFF_NORMED))[1]
                    if sc>r.get(n,0):r[n]=sc
        roster.extend([sorted(r.items(),key=lambda z:-z[1])[:4] for r in ranked])
    return roster

