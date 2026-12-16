#!/usr/bin/env python3
"""Isolated stdlib HTTP API for untrusted ZOZAC Olympics score submissions."""
import http.server, json, os, socketserver, sqlite3
from urllib.parse import urlparse, parse_qs
DB=os.getenv('SCOREBOARD_DB','/var/lib/zozac-scoreboard/scores.sqlite3')
PORT=int(os.getenv('PORT','8787'))
ORIGINS=set(filter(None,os.getenv('ALLOWED_ORIGINS','https://www.zozac.com.au,https://zozac.com.au,https://ben0551.github.io,http://localhost:8000').split(',')))
MAX_BODY=65536
EVENT_MAX={'hurdles-110m':4000,'summer-100m':3000,'summer-javelin':6000,'winter-slalom':3000,'winter-skijump':6000}
def connect():
 os.makedirs(os.path.dirname(DB) or '.',exist_ok=True)
 c=sqlite3.connect(DB,timeout=10)
 c.execute('PRAGMA busy_timeout=10000')
 return c

def initialize():
 c=connect(); c.execute('PRAGMA journal_mode=WAL')
 c.execute('CREATE TABLE IF NOT EXISTS scores (nickname TEXT NOT NULL,event_id TEXT NOT NULL,season TEXT NOT NULL,score INTEGER NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(nickname,event_id))')
 c.close()
class ThreadedServer(socketserver.ThreadingMixIn,http.server.HTTPServer):
 daemon_threads=True
 request_queue_size=64
class Handler(http.server.BaseHTTPRequestHandler):
 server_version='ZozacScoreboard/1'
 def setup(self):
  super().setup(); self.connection.settimeout(8)
 def send(self,status,data):
  raw=json.dumps(data,separators=(',',':')).encode()
  self.send_response(status); self.send_header('Content-Type','application/json; charset=utf-8'); self.send_header('Content-Length',str(len(raw))); self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Vary','Origin')
  origin=self.headers.get('Origin')
  if origin in ORIGINS: self.send_header('Access-Control-Allow-Origin',origin)
  self.end_headers(); self.wfile.write(raw)
 def do_OPTIONS(self):
  if self.headers.get('Origin') not in ORIGINS: return self.send(403,{'error':'origin not allowed'})
  self.send_response(204); self.send_header('Access-Control-Allow-Origin',self.headers['Origin']); self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS'); self.send_header('Access-Control-Allow-Headers','Content-Type'); self.send_header('Access-Control-Max-Age','600'); self.send_header('Vary','Origin'); self.end_headers()
 def do_GET(self):
  p=urlparse(self.path)
  if p.path.rstrip('/').endswith('/health'): return self.send(200,{'ok':True})
  if not p.path.rstrip('/').endswith('/leaderboard'): return self.send(404,{'error':'not found'})
  season=parse_qs(p.query).get('season',[''])[0]
  if season not in ('summer','winter'): return self.send(400,{'error':'invalid season'})
  c=connect(); rows=c.execute('SELECT nickname,SUM(score) score,MAX(updated) updated FROM scores WHERE season=? GROUP BY nickname ORDER BY score DESC,nickname COLLATE NOCASE LIMIT 50',(season,)).fetchall(); c.close()
  return self.send(200,{'season':season,'entries':[{'nickname':n,'score':s,'updated':t} for n,s,t in rows],'untrusted':True})
 def do_POST(self):
  if urlparse(self.path).path.rstrip('/').split('/')[-1]!='scores': return self.send(404,{'error':'not found'})
  if self.headers.get('Origin') not in ORIGINS: return self.send(403,{'error':'origin not allowed'})
  if self.headers.get('Transfer-Encoding'): return self.send(400,{'error':'transfer encoding not supported'})
  try: size=int(self.headers.get('Content-Length','0'))
  except ValueError: return self.send(400,{'error':'invalid length'})
  if size<1: return self.send(400,{'error':'content length required'})
  if size>MAX_BODY: return self.send(413,{'error':'request too large'})
  try: raw=self.rfile.read(size)
  except (TimeoutError,OSError): return self.send(408,{'error':'request timeout'})
  if len(raw)!=size: return self.send(400,{'error':'incomplete request'})
  try: d=json.loads(raw)
  except (ValueError,UnicodeDecodeError): return self.send(400,{'error':'invalid JSON'})
  if not isinstance(d,dict): return self.send(400,{'error':'invalid payload'})
  name=d.get('nickname'); ev=d.get('eventId'); season=d.get('seasonId'); score=d.get('score')
  if not isinstance(name,str): return self.send(400,{'error':'invalid nickname'})
  name=' '.join(name.split())
  if not 1<=len(name)<=14 or any(ord(ch)<32 or ord(ch)==127 for ch in name): return self.send(400,{'error':'invalid nickname'})
  if not isinstance(ev,str) or ev not in EVENT_MAX or season!=('winter' if ev.startswith('winter-') else 'summer'): return self.send(400,{'error':'invalid event'})
  if isinstance(score,bool) or not isinstance(score,int) or not 1<=score<=EVENT_MAX[ev]: return self.send(400,{'error':'score outside allowed range'})
  c=connect(); c.execute('INSERT INTO scores VALUES(?,?,?,?,strftime("%s","now")) ON CONFLICT(nickname,event_id) DO UPDATE SET score=MAX(score,excluded.score),updated=excluded.updated',(name,ev,season,score)); c.commit(); c.close()
  return self.send(201,{'saved':True,'untrusted':True})
 def log_message(self, format, *args): pass
if __name__=='__main__':
 initialize()
 ThreadedServer(('127.0.0.1',PORT),Handler).serve_forever()
