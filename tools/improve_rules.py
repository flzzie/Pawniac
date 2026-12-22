"""Apply the reviewed beta changes to a local Realtime Database rules export.
python tools/improve_rules.py current.json database.rules.json
Publish together with the beta client. No network access is needed.
"""
import hashlib
import json
import sys
from pathlib import Path

if len(sys.argv) != 3:
    raise SystemExit(__doc__)
rules = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
patch = json.loads(Path(__file__).with_name('improve_rules_patch.json').read_text())
for path, (digest, value) in patch.items():
    node = rules['rules']['hb']
    *parents, key = path.split('/')
    for parent in parents:
        node = node[parent]
    if node.get(key) == value:
        continue
    current = json.dumps(node.get(key), sort_keys=True).encode()
    if hashlib.sha256(current).hexdigest() != digest:
        raise SystemExit('Rules changed since review at hb/' + path)
    node[key] = value
with open(sys.argv[2], 'x', encoding='utf-8') as output:
    json.dump(rules, output, indent=2)
