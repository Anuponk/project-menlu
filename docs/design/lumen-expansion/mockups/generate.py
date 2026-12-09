#!/usr/bin/env python3
"""Build a standalone HTML prototype from the atelier's authored design masters."""
from pathlib import Path
import json
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from compile_figures import geometry
data=json.loads((ROOT/'catalog/chapters.json').read_text(encoding='utf-8'))
for chap in data:
    chap.update(examples=[])
    for adv in range(1,11):
        src=ROOT/f'catalog/chapter-{chap["number"]:02d}/adventure-{adv:02d}.json'
        if not src.exists(): raise SystemExit(f'Missing source for visual: {src}')
        examples=[]
        for i,k in enumerate(json.loads(src.read_text(encoding='utf-8'))['constellations'],1):
            stars,segments,frames,principal=geometry(k,f'mock-{chap["number"]}-{adv}-{i}')
            examples.append({**{key:k[key] for key in ('name','summary','legend','star','latin','alt')},'stars':stars,'segments':segments,'principal':principal})
        chap['examples'].append(examples)
base=ROOT/'mockups'
(base/'Lumen-Maquettes-Mobiles.html').write_text((base/'prototype-template.html').read_text(encoding='utf-8').replace('@@JSON@@',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')),encoding='utf-8')
