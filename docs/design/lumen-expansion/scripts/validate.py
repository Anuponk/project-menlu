"""Audit staging artifacts; --strict is the gate for a full 800-item edition."""
import argparse
from collections import Counter
import html as h
import itertools
import json
import math
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

import fitz
import numpy as np
from PIL import Image, ImageDraw

from compile_figures import ROOT, META, read_compiled, norm, nwords, jwrite


def icon(c, size=48):
    g=c["figure"];pts={p["id"]:(round(p["x"]*(size-1)),round(p["y"]*(size-1))) for p in g["stars"]}
    im=Image.new("1",(size,size)); d=ImageDraw.Draw(im)
    for e in g["segments"]:d.line((pts[e["from"]],pts[e["to"]]),1,width=2)
    a=np.asarray(im,dtype=bool)
    return a


def audit(catalog, strict, documents, visuals=True):
    counts=Counter()
    errors=[]
    notes=[]
    figs=[]; normal={}
    fingerprints={}
    def test(value,message):
        if not value: errors.append(message)
    for ch in catalog:
        if strict and len(ch["adventures"])!=10:errors.append(f"{ch['key']} : {len(ch['adventures'])} aventures sur 10")
        for a in ch["adventures"]:
            counts["adventures"]+=1
            if len(a["constellations"])!=10:errors.append(f"{a['id']} : {len(a['constellations'])} constellations")
            for c in a["constellations"]:
                i=c["id"];figs.append(c);g=c["figure"]; counts["constellations"]+=1
                test(bool(re.fullmatch(r"C(?:0[3-9]|10)-A(?:0[1-9]|10)-K(?:0[1-9]|10)",i)), i+" malformed ID")
                for f in ("name","latin","summary","visual","region","star","legend","trivia","anecdote","alt"):
                    test(bool(c.get(f)),i+" missing "+f)
                for f in ("id","name","legend","trivia","anecdote"):
                    key=(f,norm(c[f]));same=normal.get(key)
                    test(same is None,f"{i} duplicate {f} with {same}")
                    normal[key]=i
                test(60<=nwords(c["legend"])<=120,f"{i} legend {nwords(c['legend'])} words")
                test(20<=nwords(c["trivia"])<=60,f"{i} trivia {nwords(c['trivia'])} words")
                counts["fiches"]+=1
                for field in ("triviaType","anecdoteType"):
                    test(c[field] in {"fact","fiction"},i+" incorrect kind")
                    if c[field]=="fact":
                        counts["rubriquesFactuelles"]+=1
                        test(bool(c["sources"]),i+" facts without sources")
                for source in c["sources"]:
                    test(bool(re.fullmatch(r"https://[^\s]+",source["url"])) and bool(source["title"]),i+" invalid link")
                p={x["id"]:x for x in g["stars"]}; seg={x["id"]:x for x in g["segments"]}
                test(len(p)==len(g["stars"])==g["starCount"],i+" star count/unique IDs")
                test(len(seg)==len(g["segments"])==g["segmentCount"],i+" edge count/unique IDs")
                test(g["principal"] in p,i+" principal absent")
                test(len({(x["x"],x["y"]) for x in p.values()})==len(p),i+" duplicate points")
                test(all(0<=x["x"]<=1 and 0<=x["y"]<=1 and x["size"]>0 for x in p.values()),i+" invalid coordinates")
                seen=set()
                for e in seg.values():
                    k=tuple(sorted((e["from"],e["to"])))
                    test(k not in seen and k[0]!=k[1] and set(k)<=p.keys(),i+" invalid or duplicate segment")
                    seen.add(k)
                    if set(k)<=p.keys():test(max(p[k[0]]["reveal"],p[k[1]]["reveal"])<=e["reveal"],i+" premature segment")
                test([f["step"] for f in g["reveal"]]==list(range(1,11)),i+" invalid steps")
                fstars=[];fedges=[]
                for f in g["reveal"]:
                    counts["etapes"]+=1
                    fstars+=f["stars"];fedges+=f["segments"]
                    test(bool(f["segments"]) and f["inkShare"]>=.025,f"{i} step {f['step']} insignificant")
                    test(all(e in seg and seg[e]["reveal"]==f["step"] for e in f["segments"]),i+" step edge drift")
                    test(all(s in p and p[s]["reveal"]==f["step"] for s in f["stars"]),i+" step star drift")
                test(Counter(fstars)==Counter(p.keys()) and Counter(fedges)==Counter(seg.keys()),i+" step coverage")
                svgpath=ROOT/f"chapters/chapter-{c['chapter']:02}/adventure-{a['order']:02}"/g["svg"]
                try:
                    node=ET.parse(svgpath).getroot()
                    ns={"s":"http://www.w3.org/2000/svg"}
                    vstars={x.get('id'):x for x in node.findall('.//s:circle',ns) if x.get('id')}
                    vedges={x.get('id'):x for x in node.findall('.//s:line',ns)}
                    test(set(vstars)==set(p) and set(vedges)==set(seg),i+" SVG coverage mismatch")
                    test(all(int(vstars[s].get('data-step'))==x["reveal"] and
                             abs(float(vstars[s].get('cx'))-x["x"]*320)<.0001 and
                             abs(float(vstars[s].get('cy'))-x["y"]*320)<.0001
                             for s,x in p.items()),i+" SVG stars drift")
                    test(all(int(vedges[e].get('data-step'))==x["reveal"] and
                        all(abs(float(vedges[e].get(attr))-p[x[end]][axis]*320)<.0001
                            for attr,end,axis in [('x1','from','x'),('y1','from','y'),('x2','to','x'),('y2','to','y')])
                             for e,x in seg.items()),i+" SVG edges drift")
                    counts["svg"]+=1
                except (OSError,ValueError,KeyError,AttributeError,ET.ParseError) as err:
                    errors.append(f"{i} invalid SVG: {err}")
                counts["etoiles"]+=g["starCount"];counts["segments"]+=g["segmentCount"]
    if strict:
        for field,n in (("adventures",80),("constellations",800),("fiches",800),("svg",800),("etapes",8000)):
            test(counts[field]==n,f"Total {field} {counts[field]} attendu {n}")
    near=[]
    if visuals:
        masks=[]
        for c in figs:
            ref=icon(c)
            variants=[np.rot90(a,n) for a in (ref,np.fliplr(ref)) for n in range(4)]
            sigs=np.array([i.ravel() for i in variants],dtype=np.float32)
            digest=min(y.tobytes() for y in variants)
            other=fingerprints.get(digest)
            test(other is None,f"Tracé identique à 48px et par symétrie : {c['id']} / {other}")
            fingerprints[digest]=c["id"]
            masks.append(sigs)
        if masks:
            matrix=np.stack(masks)
            scores=[]
            for n in range(8):
                scores.append(matrix[:,0,:] @ matrix[:,n,:].T)
            match=np.max(scores,axis=0);area=matrix[:,0,:].sum(axis=1)
            overlap=match/(area[:,None]+area[None,:]-match).clip(1)
            for x,y in zip(*np.where(np.triu(overlap>=.50,1))):
                near.append((round(float(overlap[x,y]),3),figs[x]["id"],figs[y]["id"]))
            near.sort(reverse=True)
    files={}
    if documents:
        htmlfile=ROOT/"atlas/html/Lumen-Atlas-Chapitres-03-10.html"
        contents=htmlfile.read_text(encoding="utf-8")
        hg=json.loads(re.search(r'<script type="application/json" id="dataset">(.*?)</script>',contents,re.S).group(1))
        test(hg==catalog,"HTML embedded catalogue differs")
        idre=re.compile(r"\bC\d\d-A\d\d-K\d\d\b")
        for filename,expected in [(f"Lumen-Atlas-Chapitre-{ch['number']:02}.pdf",[c for c in figs if c["chapter"]==ch["number"]])
                                  for ch in catalog if ch["adventures"]]+[
                                   ("Lumen-Atlas-Complet-Chapitres-03-10.pdf",figs),
                                   ("Lumen-Recueil-Fiches-Chapitres-03-10.pdf",figs)]:
            p=ROOT/"atlas/pdf"/filename
            try:
                with fitz.open(p) as doc:
                    pages=[page.get_text() for page in doc]
                    for pg,page in enumerate(doc):
                        test(len(pages[pg].strip())>=65,f"{filename}:{pg+1} empty text")
                        for block in page.get_text("blocks"):
                            x0,y0,x1,y1=block[:4]
                            test(x0>=5 and x1<=page.rect.width-5 and y0>=8 and y1<=page.rect.height-5,
                            f"{filename}:{pg+1} out of bounds {block[4][:45]}")
                    found=Counter(m for body in pages for m in idre.findall(body))
                    need={c["id"] for c in expected}
                    test(set(found)==need and all(x==1 for x in found.values()),filename+" missing/duplicate IDs")
                    files[filename]={"pages":len(pages),"IDs":len(found),"octets":p.stat().st_size}
            except (OSError,RuntimeError,ValueError) as err: errors.append(filename+": "+str(err))
    return {"edition":"complète" if strict else "contrôle partiel", "totaux":dict(counts),"pdf":files,
            "erreurs":errors,"pairesVisuellesAExaminer":near,
            "limites":["Le recouvrement pixellisé sous huit symétries signale la proximité ; il ne valide pas la qualité du dessin.",
                       "La présence d’une URL ne certifie pas l’exactitude d’une affirmation. Relecture de chaque repère factuel avant commercialisation.",
                       "Les longueurs visibles et identifiants sont vérifiés ; la qualité mobile et éditoriale dépend aussi de la revue visuelle."]}


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--strict",action="store_true")
    p.add_argument("--documents",action="store_true")
    p.add_argument("--no-visual",action="store_true")
    p.add_argument("--chapter",type=int)
    args=p.parse_args()
    catalog=read_compiled()
    if args.chapter:catalog=[c for c in catalog if c["number"]==args.chapter]
    result=audit(catalog,args.strict,args.documents,not args.no_visual)
    path=ROOT/"validation"/("rapport-global.json" if args.strict else f"rapport-C{args.chapter:02}.json" if args.chapter else "rapport-partiel.json")
    jwrite(path,result)
    print(json.dumps({k:v for k,v in result.items() if k!='pairesVisuellesAExaminer'},ensure_ascii=False,indent=2))
    print("Paires à examiner :",len(result["pairesVisuellesAExaminer"]),result["pairesVisuellesAExaminer"][:12])
    sys.exit(bool(result["erreurs"]))
