# Scoreboard deployment (Oracle API VM)

The API accepts untrusted, self-reported scores. There are no accounts or proof of play; bounds and throttling limit accidental abuse, not determined cheating. Nicknames are plain display text. Never use this board for prizes or verified results. SQLite stores nickname, event, best score, and update time.

## Install service

On the Oracle VM, create a dedicated account and directories, copy `server/app.py` to `/opt/zozac-scoreboard/app.py`, then install the included systemd unit:

```sh
sudo useradd --system --home /opt/zozac-scoreboard --shell /usr/sbin/nologin zozac-scoreboard
sudo install -d -o zozac-scoreboard -g zozac-scoreboard /opt/zozac-scoreboard /var/lib/zozac-scoreboard
sudo install -o root -g root -m 0644 app.py /opt/zozac-scoreboard/app.py
sudo install -o root -g root -m 0644 zozac-scoreboard.service /etc/systemd/system/zozac-scoreboard.service
sudo systemctl daemon-reload
sudo systemctl enable --now zozac-scoreboard
curl -fsS http://127.0.0.1:8787/health
```

Set exact allowed origins: `https://ben0551.github.io`, `https://www.zozac.com.au`, and `https://zozac.com.au`. Add other exact origins explicitly; never use `*`.

## Nginx proxy and rate limit

Nginx is the client-facing rate limiter. The API binds only to loopback. Do not add a second per-IP throttle in Python: behind nginx, the API peer is 127.0.0.1 for every visitor. Install `nginx-http.conf` in the http context (e.g. `/etc/nginx/conf.d/zozac-scoreboard-limit.conf`) and insert `nginx-zozac-location.conf` inside the existing HTTPS server block for `www.zozac.com.au`. The isolated prefix location precedes the static-site catch-all. It enforces a 64 KiB request cap, 30 requests/minute per client with burst 10, connection limit, and short body/proxy timeouts. The limiter keys on nginx `$binary_remote_addr`; do not trust supplied `X-Forwarded-For`. If a trusted proxy is added in front, configure `real_ip` only for its known addresses.

Run `sudo nginx -t` and inspect the resulting vhost before reloading. This change does not install or reload anything on the VM.

## Browser deployment

The browser calls `https://www.zozac.com.au/olympics-api/` (localhost uses the local proxy path), so production requires the nginx location above. Add the exact GitHub Pages origin `https://ben0551.github.io` to CORS as shown in the service unit. Local `npm start` alone intentionally shows an offline state unless the API and `server/dev_server.py` are running. After completing an event, the device submits its best score when a nickname exists; completing it again retries a failed upload. Local results remain available offline, and failures are surfaced rather than shown as shared scores.

## Persistence and operations

SQLite lives at `/var/lib/zozac-scoreboard/scores.sqlite3` (WAL enabled). Back up database and WAL consistently; stop the service or use SQLite's backup API for snapshots. Check systemd status/journal, nginx 429s and `/health`. There is no moderation/account recovery system. Event maxima and rate limits are guardrails, not anti-cheat; scores remain user-controlled.
