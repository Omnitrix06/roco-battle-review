"""将录像和复盘存档导出成 16:9 MP4。"""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def run(args, env):
    proc = subprocess.run(args, cwd=ROOT, env=env, capture_output=True, encoding="utf-8",
                          errors="replace", timeout=7200, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if proc.returncode:
        details = (proc.stderr or proc.stdout).strip()
        if "Cannot find module 'playwright'" in details:
            raise RuntimeError("请在项目目录安装 Playwright，详见 README.md")
        raise RuntimeError("合成失败 " + details[:600])


def render(video, project, target, audio=True):
    video, target = Path(video).resolve(), Path(target).resolve()
    if not video.is_file() or target.suffix.lower() != ".mp4" or target.exists():
        raise ValueError("请检查输入录像，并选择尚不存在的 .mp4 文件名")
    if not isinstance(project, dict) or not isinstance(project.get("rows"), list) or len(project["rows"]) > 3000:
        raise ValueError("复盘存档格式有误")
    runtime = Path.home()/".cache/codex-runtimes/codex-primary-runtime/dependencies/node"
    bundled = runtime/"bin/node.exe"
    node = os.getenv("REVIEW_NODE") or (str(bundled) if bundled.is_file() else shutil.which("node"))
    if not node:
        raise RuntimeError("请先安装 Node.js 20 或以上版本")
    env = dict(os.environ, PYTHONUTF8="1")
    env["NODE_PATH"] = os.pathsep.join(filter(None, [str(runtime/"node_modules"), env.get("NODE_PATH")]))
    db = json.loads((ROOT/"studio/catalog.json").read_text("utf-8-sig"))
    db["local"] = {k: "图标库/"+v for k, v in db["icons"].items()}
    spec = dict(catalog=db, project=project, sample=False, manual=False, url=video.as_uri())
    # 以 JSON.parse 读取，禁用对存档中任何字符串的脚本解释。
    payload = json.dumps(json.dumps(spec, ensure_ascii=False), ensure_ascii=False).replace("<", "\\u003c")
    template = (ROOT/"index.html").read_text("utf-8-sig")
    html = template.replace('<script src="assets/auto.js"></script>',
                            '<script>window.reviewSource=JSON.parse('+payload+');</script>')
    html = html.replace('poster="assets/poster.jpg"', '').replace('src="assets/lineup.jpg"', '')
    target.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(prefix="replay-") as directory:
        temp = Path(directory)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".html", dir=ROOT, delete=False) as page:
            page.write(html)
        try:
            run([node, "tools/export.cjs", page.name, temp], env)
        finally:
            Path(page.name).unlink(missing_ok=True)
        # 仅使用指定的原始录像，忽略页面返回的文件路径。
        path = temp/"layout.json"
        layout = json.loads(path.read_text("utf-8"))
        layout["video"] = str(video)
        path.write_text(json.dumps(layout), encoding="utf-8")
        args = [sys.executable, "tools/render.py", temp, temp/"film.mp4"]
        run(args + (["--audio"] if audio else []), env)
        shutil.move(temp/"film.mp4", target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--mute", action="store_true", help="静音输出")
    opts = parser.parse_args()
    print(render(opts.video, json.loads(opts.archive.read_text("utf-8-sig")), opts.target, not opts.mute))

