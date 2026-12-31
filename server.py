"""洛克复盘 · 本机服务。只对回环地址开放。"""
import sys,os,threading,webbrowser,json,tempfile,mimetypes,re
from pathlib import Path
from urllib.parse import urlsplit,unquote
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
ROOT=Path(__file__).resolve().parent
os.chdir(ROOT)
lock=threading.Lock()
class Handler(SimpleHTTPRequestHandler):
    def valid(self):
        return self.headers.get('Host')==self.server.server_name_port
    def do_GET(self):
        if not self.valid():return self.send_error(403)
        req=unquote(urlsplit(self.path).path)
        if '\\' in req or ':' in req or '..' in req.split('/'):return self.send_error(404)
        if req=='/api/location':
            self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{}');return
        base=ROOT/'计算器'; sub=req.lstrip('/') or 'index.html'
        if req.startswith('/review/'):
            base=ROOT;sub=req[8:] or 'index.html'
            if not (sub in {'index.html','app.js','style.css','broadcast.css','engine.js','analysis.js','manual.js','solver.js','studio/model.js'} or sub.startswith('assets/')):return self.send_error(404)
        if req.startswith(('/studio/','/图标库/')):base=ROOT
        f=(base/sub).resolve()
        if f.is_dir():f=f/'index.html'
        if not f.is_relative_to(base.resolve()) or not f.is_file():return self.send_error(404)
        size=f.stat().st_size
        ran=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''))
        start,end=(int(ran[1]),min(int(ran[2] or size-1),size-1)) if ran else (0,size-1)
        if ran and start>end:return self.send_error(416)
        self.send_response(206 if ran else 200)
        if ran:self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
        self.send_header('Content-Type','text/javascript' if f.suffix=='.js' else mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
        self.send_header('Accept-Ranges','bytes');self.send_header('Content-Length',str(end-start+1))
        self.send_header('Cache-Control','no-cache');self.end_headers()
        try:
            with f.open('rb') as fp:
                fp.seek(start)
                while start<=end:
                    chunk=fp.read(min(524288,end-start+1))
                    if not chunk:break
                    self.wfile.write(chunk);start+=len(chunk)
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
    def do_HEAD(self):self.send_error(405)
    def do_POST(self):
        if not self.valid() or self.path not in ('/scan','/film') or self.headers.get('Origin')!='http://'+self.server.server_name_port:return self.send_error(403)
        left=int(self.headers.get('Content-Length','0'))
        if not 0<left<6*1024**3:return self.send_error(413)
        try:
            with lock,tempfile.TemporaryDirectory() as folder:
                path=Path(folder)/'match.mp4'
                if self.path=='/film':
                    header=self.rfile.readline(min(left,8*1024**2))
                    if not header.endswith(b'\n') or len(header)>=left:raise ValueError('存档过大或缺少录像')
                    project=json.loads(header)
                    left-=len(header)
                with path.open('wb') as fp:
                    while left:
                        chunk=self.rfile.read(min(left,1048576))
                        if not chunk:raise ValueError('录像传输中断')
                        fp.write(chunk);left-=len(chunk)
                if self.path=='/film':
                    from datetime import datetime
                    from tools.film import render
                    output=ROOT/'导出'/datetime.now().strftime('洛克复盘_%Y%m%d_%H%M%S_%f.mp4')
                    render(path,project,output)
                    data={'file':output.name}
                else:
                    from tools.recognize import analyze
                    data=analyze(path)
        except ModuleNotFoundError as e:data={'error':'缺少识别依赖 '+e.name+'，请运行安装识别组件.cmd'}
        except Exception as e:data={'error':str(e)}
        body=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def log_message(self,*args):pass
if __name__=='__main__':
    mode='auto' if 'auto' in sys.argv else 'manual'
    try:
        http=ThreadingHTTPServer(('127.0.0.1',int(os.getenv('REVIEW_PORT',18766))),Handler)
    except OSError:
        if 'REVIEW_PORT' in os.environ:raise
        http=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    with http:
        http.server_name_port='127.0.0.1:'+str(http.server_port)
        url='http://'+http.server_name_port+'/?mode='+mode
        print(url,flush=True)
        if '--test' not in sys.argv:webbrowser.open(url)
        try:http.serve_forever()
        except KeyboardInterrupt:pass

