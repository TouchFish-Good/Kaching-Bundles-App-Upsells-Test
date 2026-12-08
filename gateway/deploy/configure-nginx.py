#!/usr/bin/env python3
"""Merge into Certbot's existing TLS host, refusing unfamiliar root routes."""
import os
import re
import shutil
import sys
import time
from pathlib import Path

DOMAIN = 'shopline-egress.vswwy.cn'
INCLUDE = 'include /etc/nginx/snippets/shopline-egress.conf;'
TOKEN = re.compile(r'''\#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{};]|[^\s{};\#'"]+''')

def tokens(text):
    return [(m.group(), m.start(), m.end()) for m in TOKEN.finditer(text) if not m.group().startswith('#')]

def closing(ts, start):
    depth = 0
    for i in range(start, len(ts)):
        if ts[i][0] == '{': depth += 1
        elif ts[i][0] == '}':
            depth -= 1
            if depth == 0: return i
    raise ValueError('Unbalanced Nginx block')

def target_block(ts):
    found = []
    for i in range(len(ts) - 1):
        if ts[i][0] != 'server' or ts[i+1][0] != '{': continue
        end = closing(ts, i+1)
        names, listens, depth = [], [], 1
        for j in range(i+2, end):
            value = ts[j][0]
            if depth == 1 and value in ['server_name', 'listen']:
                directive = []
                for item in ts[j+1:end]:
                    if item[0] == ';': break
                    directive.append(item[0].strip('\'"'))
                if value == 'server_name': names.extend(directive)
                else: listens.extend(directive)
            if value == '{': depth += 1
            elif value == '}': depth -= 1
        if DOMAIN in names and any(re.search(r'(^|:)443$', x) for x in listens): found.append((i+1,end))
    if len(found) != 1: raise ValueError('Expected exactly one matching HTTPS server')
    return found[0]

def render_config(text):
    ts = tokens(text)
    start, end = target_block(ts)
    body = text[ts[start][2]:ts[end][1]]
    if INCLUDE in body: return text
    remove = []
    depth = 1
    for i in range(start+1,end):
        if depth == 1 and ts[i][0] == 'location' and ts[i+1][0] == '/' and ts[i+2][0] == '{':
            finish = closing(ts,i+2)
            if [x[0] for x in ts[i:finish+1]] != ['location','/','{','try_files','$uri','$uri/','=404',';','}']:
                raise ValueError('Custom root location needs manual review')
            remove.append((ts[i][1],ts[finish][2]))
        if ts[i][0] == '{': depth += 1
        elif ts[i][0] == '}': depth -= 1
    for lo,hi in reversed(remove): text = text[:lo] + text[hi:]
    ts = tokens(text); _,end = target_block(ts)
    return text[:ts[end][1]] + '\n    ' + INCLUDE + '\n' + text[ts[end][1]:]

if __name__ == '__main__':
    candidates = []
    for filename in sys.argv[1:]:
        path = Path(filename).resolve()
        if not path.is_file(): continue
        text = path.read_text()
        try: target_block(tokens(text))
        except ValueError: continue
        candidates.append((path,text))
    if len(candidates) != 1: raise SystemExit('Refusing missing or ambiguous TLS site')
    path,text = candidates[0]
    updated = render_config(text)
    backup = Path(str(path) + '.egress-backup-' + str(time.time_ns()))
    shutil.copy2(path,backup)
    temporary = Path(str(path) + '.egress-new')
    temporary.write_text(updated)
    os.chmod(temporary,path.stat().st_mode & 0o777)
    os.replace(temporary,path)
    print(backup)
