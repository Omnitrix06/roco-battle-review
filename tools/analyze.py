"""重新分析水灵样片。以人工核准的阵容顺序、版式和证据定位为输入，生成离线数据。"""
from collections import Counter
from pathlib import Path
import argparse, re, json
import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR
from scan import ROOT,scan

TEAM = ['电球咩咩','绒光优优','飞飞钥','岚鸟','克莱因龙','尖嘴狐仙']
def ocr_values(path, dest):
    ocr = RapidOCR(intra_op_num_threads=2,inter_op_num_threads=2)
    cap = cv2.VideoCapture(str(path))
    def frame(t):
        cap.set(cv2.CAP_PROP_POS_FRAMES,round(t*cap.get(cv2.CAP_PROP_FPS)))
        ok, img = cap.read()
        if not ok: raise ValueError(f'无法读取 {t}s')
        return cv2.resize(img,(852,480))
    def read(crop):
        res = ocr(crop,use_det=False,use_cls=False)[0]
        return res[0][0] if res else ''
    evidence=[]
    def record(t,name,kind,val,crop):
        i = len(evidence)
        pic=f'ocr-{i}.png'
        cv2.imencode('.png',crop)[1].tofile(dest/pic)
        evidence.append(dict(t=t,pet=name,kind=kind,value=val,pic=pic))
        print(t,name,kind,val)
    f=frame(5)
    for name,y in zip(TEAM,[129,172,216,260,304,347]):
        votes=Counter()
        for margin in (5,4):
            area=cv2.resize(f[y-margin:y+margin,115:161],(230,50),interpolation=2)
            for b in (area,255-cv2.cvtColor(area,cv2.COLOR_BGR2GRAY),255-area[:,:,0],255-area[:,:,2]):
                # 画面开场满血，左右值须一致，斜线常被读成 7。
                match=re.fullmatch(r'(\d{3}).\1',read(b))
                if match: votes[int(match.group(1))]+=1
        for t in (5,6,7):
            a=frame(t)[y-5:y+5,115:161]
            for area in (a,255-a[:,:,2]):
                match=re.fullmatch(r'(\d{3}).\1',read(cv2.resize(area,None,fx=4,fy=4,interpolation=2)))
                if match:votes[int(match[1])]+=1
        if not votes: raise ValueError(f'{name} 满血值需人工核对')
        record(5,name,'hp',votes.most_common()[0][0],f[y-7:y+7,82:169])
    # 原片伤害数字叠在动效上，数值人工核准。测量待血条动画稳定后五行像素的中位边界。
    # 横坐标在本片满血帧上标定。水印和有损压缩影响边缘，留出三像素余量。
    for name,t,hit,x,y,amount,previous in [
        ('彩蝶鲨',260,255.5,624,188,311,0),
        ('布灵布灵',359,357,638,194,233,0),
        ('布灵布灵',407,401,632,197,110,233)]:
        f=frame(t)
        bar=f[35:40,744:825].astype('int16')
        b,g,r=bar.transpose((2,0,1))
        # 红色条只计从左端连续的部分。水印右侧的零散红点不计入血量。
        red=((r-b>=40)&(r>=92)).sum(axis=0)>=3
        points=np.flatnonzero(red)
        if not len(points) or points[0]>3:raise ValueError('红色血条不清晰，请核对')
        fill=int(np.split(points,np.where(np.diff(points)>2)[0]+1)[0][-1]+1)
        record(t,name,'bar',fill,f[28:46,739:830])
        hitpic=f'damage-{int(t)}.png'
        cv2.imencode('.png',frame(hit)[y-16:y+16,x-35:x+35])[1].tofile(dest/hitpic)
        evidence[-1].update(hit=hit,damage=amount,total=amount+previous,width=bar.shape[1],err=3,hitpic=hitpic)
    # 已核对场下精灵面板数字。累计扣血来自实际生命变化，保留百分比取整容差。
    for t,name,idx,value,damage in [(98,'水灵',0,59,182),(204,'冰钻布鲁斯',1,60,138)]:
        y=152+idx*48
        record(t,name,'bar',value,frame(t)[y+5:y+38,355:539])
        evidence[-1].update(width=100,err=1,total=damage,bench=True)
    cap.release()
    return evidence

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-scan',type=Path, help='复用 scan.py 本片扫描结果')
    parser.add_argument('--output',type=Path,default=ROOT/'work/recheck')
    args=parser.parse_args()
    video=ROOT/'assets/replay.mp4'
    out=args.output
    out.mkdir(exist_ok=True,parents=True)
    rows=json.loads(args.from_scan.read_text(encoding='utf8')) if args.from_scan else scan(video)
    evidence=ocr_values(video,out)
    cap=cv2.VideoCapture(str(video))
    events=[]
    for i,r in enumerate(rows):
        if r['frames']<2: continue
        cap.set(1,round(r['best']*cap.get(5)))
        ok,f=cap.read()
        if not ok: raise ValueError('缺帧')
        pic=f'cast-{i}.png'
        cv2.imencode('.png',f[60:96,590:830])[1].tofile(out/pic)
        events.append(dict(t=r['time'],pet=r['pet'],skill=r['skill'],pic=pic,best=r['best']))
    cap.release()
    if len(events)!=17: raise ValueError('扫描数量与样片核对记录不符，请复查')
    data=json.dumps(dict(events=events,clues=evidence),ensure_ascii=False,indent=2)
    (out/'record.js').write_text('window.RECORD = '+data+';\n',encoding='utf-8')
    print('已写入',out)
if __name__=='__main__': main()

