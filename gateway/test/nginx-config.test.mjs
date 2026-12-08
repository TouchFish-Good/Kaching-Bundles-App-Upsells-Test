import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const script=fileURLToPath(new URL('../deploy/configure-nginx.py',import.meta.url));
function render(text){return spawnSync('python3',['-c',"import importlib.util,sys; s=importlib.util.spec_from_file_location('gateway_nginx',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);print(m.render_config(sys.stdin.read()))",script],{input:text,encoding:'utf8'});}
const base='server { listen 80; server_name shopline-egress.vswwy.cn; return 301 https://$host$request_uri; }\nserver { listen 443 ssl; server_name shopline-egress.vswwy.cn; ssl_certificate /cert/fullchain.pem; location / { try_files $uri $uri/ =404; } }';
test('adds gateway routes to the matching TLS server only, preserving redirect and certificate',()=>{const r=render(base);assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/return 301 https/);assert.match(r.stdout,/ssl_certificate \/cert\/fullchain.pem/);assert.equal(r.stdout.indexOf('include /etc/nginx/snippets/shopline-egress.conf;')>r.stdout.indexOf('listen 443'),true);assert.doesNotMatch(r.stdout,/try_files/);});
test('configuration is idempotent',()=>{const first=render(base);assert.equal(first.status,0,first.stderr);const second=render(first.stdout);assert.equal(second.status,0,second.stderr);assert.equal((second.stdout.match(/include \/etc\/nginx\/snippets\/shopline-egress.conf;/g)||[]).length,1);});
test('quoted braces and comments do not select the wrong server block',()=>{const r=render('# server { listen 443; }\n'+base.replace('ssl_certificate','set $example "}"; ssl_certificate'));assert.equal(r.status,0,r.stderr);});
test('a custom root location is never silently overwritten',()=>{assert.notEqual(render(base.replace('try_files $uri $uri/ =404;','proxy_pass http://custom;')).status,0);});
test('missing or ambiguous target servers are refused',()=>{assert.notEqual(render('server { listen 443 ssl; server_name unrelated.example; }').status,0);assert.notEqual(render(base+'\nserver { listen 443 ssl; server_name shopline-egress.vswwy.cn; }').status,0);});
