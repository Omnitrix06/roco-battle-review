"""将本地录像和 export.cjs 生成的信息板按时间戳合成为无声的 16:9 MP4。"""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import cv2
import imageio_ffmpeg

os.chdir(Path(__file__).resolve().parents[1])
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("plates", nargs="?", type=Path, default=Path("work/plates"))
parser.add_argument("target", nargs="?", type=Path)
parser.add_argument("--audio", action="store_true", help="保留输入录像的音轨")
args = parser.parse_args()
plates = args.plates / "list.ffconcat"
if not plates.exists():
    raise SystemExit("请先运行 node tools/export.cjs 生成分段画面")
layout = json.loads(plates.with_name("layout.json").read_text(encoding="utf8"))
x, y, w, h = layout["large"]
video = Path(layout["video"])
target = args.target or video.with_name(video.stem + "_复盘.mp4")
if target.resolve() == video.resolve() or target.suffix.lower() != ".mp4" or not video.is_file():
    raise SystemExit("请检查输入录像和 MP4 输出路径")
fps = 30
count = math.ceil(layout["length"] * fps - 1e-4)
temp = target.with_suffix(".rendering.mp4")
# 先用显示比例 dar（含非方形像素）计算适配尺寸，再补边。不能直接按编码尺寸或播放器宽高拉伸。
fit = (f"scale=w='min({w},max(2,round({h}*dar/2)*2))':"
       f"h='min({h},max(2,round({w}/dar/2)*2))':flags=lanczos,"
       f"setsar=1,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=0x060b14")
filters = (
    f"[0:v]fps={fps},tpad=stop_mode=clone:stop_duration=1,format=yuv420p[base];"
    f"[1:v]setpts=PTS-STARTPTS,fps={fps},{fit}[clip];"
    f"[base][clip]overlay={x}:{y}:eof_action=repeat:enable='gte(t,{layout['intro']})':format=yuv420,setsar=1[out]")
subprocess.run([
    imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y",
    "-threads", "3", "-f", "concat", "-safe", "0", "-i", str(plates), "-threads", "4", "-i", str(video),
    "-filter_complex_threads", "4", "-filter_complex", filters,
    "-map", "[out]", *(["-map","1:a:0?","-c:a","aac","-b:a","192k"] if args.audio else ["-an"]),
    "-t", str(count / fps), "-c:v", "libx264", "-preset", "veryfast",
    "-crf", "17", "-threads", "8", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(temp)
], check=True)
cap = cv2.VideoCapture(str(temp))
actual = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
size = (int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)))
cap.release()
if actual != count or size != (layout["width"], layout["height"]):
    raise SystemExit(f"预期 {count} 帧，合成后 {actual} 帧，尺寸 {size}，请核对。")
temp.replace(target)
print(target, actual, "frames", size, target.stat().st_size)
