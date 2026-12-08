"""Local dev server for the game (the preview in .claude/launch.json).

Same as `python -m http.server 8080`, but every file is sent with "Cache-Control: no-store", so a
plain reload always runs the files as they are on disk. With the stock server the browser kept old
copies of edited JS/CSS (an edited viewport.js did not reach the page after a reload).

    python tools/devServer.py [port]      (default 8080, serves the game folder)
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    handler = functools.partial(NoCacheHandler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("", port), handler) as httpd:
        print(f"Serving {ROOT} at http://localhost:{port}/ (no cache)")
        httpd.serve_forever()
