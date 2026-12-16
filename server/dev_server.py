#!/usr/bin/env python3
"""Local browser-test server with an API path proxy matching production nginx."""
import http.server, urllib.request, urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(ROOT),**kwargs)
 def api(self):
  target='http://127.0.0.1:8787/'+self.path.split('/olympics-api/',1)[-1]
  body=self.rfile.read(int(self.headers.get('Content-Length','0'))) if self.command=='POST' else None
  request=urllib.request.Request(target,data=body,method=self.command,headers={'Origin':'http://localhost:8000','Content-Type':self.headers.get('Content-Type','application/json')})
  try:
   with urllib.request.urlopen(request,timeout=8) as response: status=response.status; data=response.read()
  except urllib.error.HTTPError as exc: status=exc.code; data=exc.read()
  self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(data))); self.end_headers(); self.wfile.write(data)
 def do_GET(self):
  if self.path.startswith('/olympics-api/'): return self.api()
  super().do_GET()
 def do_POST(self):
  if self.path.startswith('/olympics-api/'): return self.api()
  self.send_error(404)
 def log_message(self,*args): pass
if __name__=='__main__': http.server.ThreadingHTTPServer(('127.0.0.1',8000),Handler).serve_forever()
