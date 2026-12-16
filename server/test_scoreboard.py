import json, os, socket, subprocess, tempfile, time, unittest, urllib.request, urllib.error

class ScoreboardE2E(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            self.port=str(sock.getsockname()[1])
        env={**os.environ,'SCOREBOARD_DB':self.tmp.name+'/scores.db','PORT':self.port,'ALLOWED_ORIGINS':'http://localhost:8000,https://ben0551.github.io'}
        self.env=env; self.start()
    def start(self):
        self.proc=subprocess.Popen(['python3','server/app.py'],env=self.env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(50):
            if self.proc.poll() is not None:
                self.fail('server exited before becoming ready')
            try: self.req('/health'); return
            except Exception: time.sleep(.1)
        self.fail('server did not start')
    def tearDown(self):
        if self.proc.poll() is None: self.proc.terminate(); self.proc.wait()
        self.tmp.cleanup()
    def req(self,path,method='GET',body=None,origin='http://localhost:8000'):
        data=json.dumps(body).encode() if body is not None else None
        r=urllib.request.Request('http://127.0.0.1:'+self.port+path,data=data,method=method,headers={'Content-Type':'application/json','Origin':origin})
        try:
            with urllib.request.urlopen(r) as x: return x.status,x.headers,json.loads(x.read())
        except urllib.error.HTTPError as e:
            try: return e.code,e.headers,json.loads(e.read())
            finally: e.close()
    def test_submit_global_persistence_and_xss_safe_data(self):
        body={'nickname':'<b>Zoe</b>','eventId':'summer-100m','seasonId':'summer','score':1234}
        self.assertEqual(self.req('/scores','POST',body)[0],201)
        lower={**body,'score':999}
        self.assertEqual(self.req('/scores','POST',lower)[0],201)
        self.assertEqual(self.req('/leaderboard?season=summer')[2]['entries'][0]['nickname'],body['nickname'])
        self.proc.terminate(); self.proc.wait(); self.start()
        self.assertEqual(self.req('/leaderboard?season=summer')[2]['entries'][0]['score'],1234)
    def test_validation_origin_and_oversize(self):
        self.assertEqual(self.req('/scores','POST',{'nickname':'x','eventId':'bad','seasonId':'summer','score':1})[0],400)
        self.assertEqual(self.req('/scores','POST',{'nickname':'x','eventId':'summer-100m','seasonId':'summer','score':1},'https://evil.invalid')[0],403)
        self.assertEqual(self.req('/scores','POST',{'nickname':'x','eventId':'summer-100m','seasonId':'summer','score':1e20})[0],400)
        self.assertEqual(self.req('/scores','POST',{'nickname':'x','eventId':'summer-100m','seasonId':'summer','score':3001})[0],400)
        oversized={'nickname':'x','eventId':'summer-100m','seasonId':'summer','score':1000,'junk':'x'*66000}
        self.assertEqual(self.req('/scores','POST',oversized)[0],413)
        status,headers,_=self.req('/scores','POST',{'nickname':'Zoe','eventId':'summer-100m','seasonId':'summer','score':1000},'https://ben0551.github.io')
        self.assertEqual(status,201); self.assertEqual(headers.get('Access-Control-Allow-Origin'),'https://ben0551.github.io')

    def test_nginx_proxy_uses_real_client_ip_rate_and_size_guards(self):
        from pathlib import Path
        root=Path(__file__).resolve().parents[1]
        limits=(root/'deploy/nginx-http.conf').read_text()
        proxy=(root/'deploy/nginx-zozac-location.conf').read_text()
        self.assertIn('$binary_remote_addr',limits)
        self.assertIn('rate=30r/m',limits)
        self.assertIn('client_max_body_size 64k',proxy)
        self.assertIn('limit_req zone=zozac_api_per_ip burst=10 nodelay',proxy)
        self.assertIn('proxy_read_timeout 8s',proxy)

if __name__=='__main__': unittest.main()
