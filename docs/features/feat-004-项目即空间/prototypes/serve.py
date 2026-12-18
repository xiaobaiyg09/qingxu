#!/usr/bin/env python3
"""
画布式 Hub 本地伺服器

为什么需要它：
  file:// 协议下浏览器把每个页面当独立源，Hub 无法读取 iframe 内部 DOM，
  元素批注（框选）与卡内跳转跟随会失效。本脚本把原型目录用回环 HTTP
  伺服出来，所有页面同源，框选/跟随/演示全部可用。

用法（在原型目录，即 index.html 所在目录运行）：
  python3 serve.py            # 自动挑空闲端口，伺服当前目录并打开浏览器
  python3 serve.py 8080       # 指定端口
  python3 serve.py --no-open  # 只起服务不开浏览器

零依赖，仅 Python 3.8+ 标准库。
"""
import argparse
import http.server
import json
import os
import socket
import socketserver
import sys
import threading
import time
import webbrowser

try:
    from urllib.parse import unquote
except ImportError:  # Python 2 兜底（不应出现）
    from urllib import unquote


def free_port(preferred=None):
    """优先用 preferred 端口；被占则从 8120 起挑一个空闲的（范围 8120-8140）。"""
    if preferred:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", preferred))
                return preferred
            except OSError:
                pass
    for port in range(8120, 8141):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("8120-8140 范围内无空闲端口")


ANNOT_FILE = "annotations.json"
_write_lock = threading.Lock()


class HubHandler(http.server.SimpleHTTPRequestHandler):
    """静默日志 + 强制 HTML 字符集，其余沿用标准实现。"""

    def log_message(self, fmt, *args):
        pass  # 静默访问日志，保持终端干净

    def end_headers(self):
        # 确保中文 HTML 不乱码（标准实现已带 charset，这里保险）
        self.send_header("Cache-Control", "no-store")  # 原型迭代频繁，禁缓存
        super().end_headers()

    # ---- 批注文件读写接口 ----
    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/__api/annotations.json":
            self._serve_annotations()
        elif path == "/__api/root":
            self._serve_root()
        else:
            super().do_GET()

    def _serve_root(self):
        """返回伺服根目录的绝对路径（供前端拼接批注文件绝对路径）。"""
        body = json.dumps({"root": os.path.abspath(self.directory)}, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.split("?")[0] == "/__api/annotations.json":
            self._save_annotations()
        else:
            self.send_error(404, "Not Found")

    def _serve_annotations(self):
        fp = os.path.join(self.directory, ANNOT_FILE)
        data = {}
        try:
            with open(fp, encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            data = {}  # 不存在或损坏时返回空对象
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _save_annotations(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length)
            data = json.loads(raw)  # 非法 JSON 抛 ValueError
            json.dumps(data)  # 确认可序列化
        except (ValueError, TypeError):
            self.send_error(400, "Invalid JSON")
            return
        fp = os.path.join(self.directory, ANNOT_FILE)
        tmp = fp + ".tmp"
        with _write_lock:  # 单人本地使用，简单互斥即可
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
            os.replace(tmp, fp)  # 原子替换，避免写一半损坏
        self.send_response(204)
        self.end_headers()


class ThreadingServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="画布式 Hub 本地伺服器")
    parser.add_argument("port", nargs="?", type=int, default=None, help="端口（默认自动挑选）")
    parser.add_argument("--no-open", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()

    root = os.getcwd()
    if not os.path.isfile(os.path.join(root, "index.html")):
        print("[警告] 当前目录没有 index.html——请在 Hub 所在的原型目录运行", file=sys.stderr)

    port = free_port(args.port)
    url = "http://127.0.0.1:%d/index.html" % port

    # Python 3.7+ SimpleHTTPRequestHandler 支持 directory 参数
    server = ThreadingServer(("127.0.0.1", port), lambda *a, **kw: HubHandler(*a, directory=root, **kw))

    print("画布式 Hub 已就绪")
    print("  目录: %s" % root)
    print("  地址: %s" % url)
    print("  批注文件: %s" % os.path.join(root, ANNOT_FILE))
    print("  停止: Ctrl+C")

    if not args.no_open:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
        server.shutdown()


if __name__ == "__main__":
    main()

