"""按本场 Wiki 图标来源清单取回 PNG。先检查格式，避免错误页覆盖图像。"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import requests, json, io, sys
from PIL import Image
root = Path(__file__).resolve().parents[1] / 'assets'
def download(pair):
    name,url=pair
    target=root/'icons'/(name+'.png')
    if target.is_file() and '--force' not in sys.argv: return
    try:
        response=requests.get(url,headers={'Referer':'https://wiki.biligame.com/nrc/','User-Agent':'RocoBattleReview/1.0'},timeout=18)
        response.raise_for_status()
        im=Image.open(io.BytesIO(response.content))
        assert im.format=='PNG'
        im.verify()
        target.write_bytes(response.content)
        print(name,im.size)
    except Exception as err:
        print('失败',name,err)
        return name
if __name__=='__main__':
    (root/'icons').mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        failures=list(filter(bool,pool.map(download,json.loads((root/'sources.json').read_text(encoding='utf8')).items())))
    if failures: sys.exit('请重试 '+', '.join(failures))
