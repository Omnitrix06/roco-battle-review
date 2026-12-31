"""扫描横屏录像右侧出招提示。只识别 refs.json 中同版式的精灵和技能组合。"""
import argparse
import json
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

def feature(bgr):
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype('float32')
    return gray - cv2.GaussianBlur(gray, (7, 7), 1.55)

def scan(path, threshold=.78):
    # 每张参考图来自不同的画面，去除背景区域，只比较文字。
    atlas = cv2.imdecode(np.fromfile(HERE/'refs.png', np.uint8), 1)
    keys = json.loads((HERE/'refs.json').read_text(encoding='utf-8-sig'))
    templates = [feature(row)[3:-3,49:183].copy() for row in np.vsplit(atlas, len(keys))]
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    if fps <= 0: raise ValueError('视频无法解码')
    candidates = []
    index = -1
    while cap.grab():
        index += 1
        if index % max(1,round(fps/5)): continue
        ok, frame = cap.retrieve()
        if not ok: continue
        if frame.shape[:2] != (480,852):
            frame = cv2.resize(frame, (852,480), interpolation=cv2.INTER_AREA)
        strip = feature(frame[66:119,655:802])
        scores = [cv2.minMaxLoc(cv2.matchTemplate(strip,ref,cv2.TM_CCOEFF_NORMED))[1] for ref in templates]
        k = int(np.argmax(scores))
        score = scores[k]
        if score < threshold: continue
        pet, skill = keys[k]
        t = round(index / fps,2)
        if candidates and candidates[-1]['skill']==skill and candidates[-1]['pet']==pet and t-candidates[-1]['last']<1.3:
            row = candidates[-1]
            row['last'] = t
            row['frames'] += 1
            if score > row['peak']: row.update(peak=round(score,4), best=t)
        else:
            candidates.append(dict(time=t,pet=pet,skill=skill,last=t,best=t,peak=round(score,4),frames=1))
    cap.release()
    return candidates

if __name__ == '__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('video', nargs='?', type=Path, default=ROOT/'assets/battle.mp4')
    ap.add_argument('-o','--output',type=Path,default=ROOT/'candidates.json')
    ap.add_argument('--threshold',type=float,default=.78)
    args=ap.parse_args()
    results=scan(args.video, args.threshold)
    args.output.write_text(json.dumps(results,indent=2,ensure_ascii=False),encoding='utf8')
    for r in results: print(r['time'],r['last'],r['pet'],r['skill'],r['frames'],r['peak'])
    print('候选',len(results),args.output)


