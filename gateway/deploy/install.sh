#!/bin/sh
# Run as root only after reviewing this release and approving test credential/service activation.
set -eu
stage=${1:?Usage: install.sh /absolute/release/directory}
[ "$(id -u)" = 0 ] || { echo 'Root required'; exit 1; }
case "$stage" in /*) ;; *) echo 'Absolute release directory required'; exit 1;; esac
/usr/bin/node -e 'const fs=require("fs");const c=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));if(Object.keys(c).join()!=="test"||!/^[a-f0-9]{64,128}$/.test(c.test))process.exit(1)' "$stage/clients.json"
for source in "$stage"/src/*.mjs; do /usr/bin/node --check "$source"; done
/usr/bin/node --test "$stage"/test/*.test.mjs
getent group shopline-egress >/dev/null || groupadd --system shopline-egress
id shopline-egress >/dev/null 2>&1 || useradd --system --gid shopline-egress --home-dir /nonexistent --shell /usr/sbin/nologin shopline-egress
install -d -m 0755 /opt/shopline-egress/src
install -d -m 0750 -o root -g shopline-egress /etc/shopline-egress
install -d -m 0700 -o shopline-egress -g shopline-egress /var/lib/shopline-egress
install -m 0644 "$stage"/src/*.mjs /opt/shopline-egress/src/
install -m 0640 -o root -g shopline-egress "$stage/clients.json" /etc/shopline-egress/clients.json
install -m 0644 "$stage/deploy/shopline-egress.service" /etc/systemd/system/shopline-egress.service
install -m 0644 "$stage/deploy/shopline-egress-limits.conf" /etc/nginx/conf.d/shopline-egress-limits.conf
install -m 0644 "$stage/deploy/shopline-egress.conf" /etc/nginx/snippets/shopline-egress.conf
backup=$(python3 "$stage/deploy/configure-nginx.py" /etc/nginx/sites-enabled/*)
if ! nginx -t; then
    original=${backup%.egress-backup-*}
    cp -p "$backup" "$original"
    echo 'Nginx validation failed; original site restored, new route not activated.'
    exit 1
fi
systemctl daemon-reload
systemctl enable shopline-egress
systemctl restart shopline-egress
curl -fsS --retry 5 --retry-connrefused --retry-delay 1 --max-time 5 http://127.0.0.1:3100/healthz
/usr/bin/node "$stage/deploy/probe.mjs" /etc/shopline-egress/clients.json
systemctl reload nginx
systemctl is-active shopline-egress
systemctl is-enabled shopline-egress
