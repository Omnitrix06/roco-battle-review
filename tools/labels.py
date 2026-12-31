"""仅用于水灵篇。原视频保留作复核，输出无双方昵称的播放副本。"""
import cv2, subprocess, imageio_ffmpeg, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import os
os.chdir(Path(__file__).resolve().parents[1])
cap=cv2.VideoCapture('assets/battle.mp4')
if not cap.isOpened():raise SystemExit('需要用户自备水灵原视频 assets/battle.mp4')
proc=subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s','852x480','-r','30','-i','-','-pix_fmt','yuv420p','-vcodec','libx264','-preset','veryfast','-crf','18','-threads','6','-movflags','faststart','assets/replay.mp4'],stdin=subprocess.PIPE)
refs=[]
for t,x,y in [(4,53,46),(4,779,46),(90,53,75),(35,679,72),(420,745,54)]:
 cap.set(1,t*30);refs.append(cv2.cvtColor(cap.read()[1],6)[y:y+11,x:x+21])
def label(s,w,h,size,bg='#222222',fg='#fff'):
 im=Image.new('RGB',(w,h),bg);d=ImageDraw.Draw(im)
 d.text((w//2,h//2-1),s,font=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',size),fill=fg,anchor='mm')
 return np.array(im)[:,:,::-1]
labels=[label(s,28,15,10) for s in ['我方','对手','我方','对手']]+[label('我方',28,15,10,'#ffce5a','#222222')]
large=[label('我方',135,59,30,'#2178a0'),label('对手',133,59,30,'#ca6817')]
cap.set(1,0)
for n in range(12626):
 ok,im=cap.read();assert ok
 if 325<=n<=366:
  im[81:140,695:830]=large[0];im[315:374,13:146]=large[1]
 ids=[(0,0,39,145,68),(1,715,39,852,68)] if n<320 else [(4,680,22,852,94)] if n>=12540 else [(2,0,68,112,92),(3,605,65,852,90)]
 gray=cv2.cvtColor(im[:106],6)
 for i,x,y,x2,y2 in ids:
  _,m,_,(dx,dy)=cv2.minMaxLoc(cv2.matchTemplate(gray[y:y2,x:x2],refs[i],5))
  if m>.54:
   a=x+dx-3;b=y+dy-2;im[b:b+15,max(0,a):a+28]=labels[i][:,max(0,-a):min(28,852-a)]
 if n==114:cv2.imwrite('assets/lineup.jpg',im)
 if n==155:cv2.imwrite('assets/poster.jpg',im)
 proc.stdin.write(im.tobytes())
cap.release();proc.stdin.close();assert proc.wait()==0
