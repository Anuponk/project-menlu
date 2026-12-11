"""Compile drawing masters into staging-only points, segments and SVG. No game grids."""
from collections import Counter
import html
import json
from pathlib import Path
import math
import re
import sys
import unicodedata

from svgpathtools import parse_path, Line

ROOT = Path(__file__).resolve().parents[1]
META = json.loads((ROOT / "catalog/chapters.json").read_text(encoding="utf-8"))


def jread(path):
    return json.loads(path.read_text(encoding="utf-8"))


def jwrite(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def norm(text):
    return ' '.join(re.findall(r"\w+", ''.join(x for x in unicodedata.normalize("NFD", text.casefold())
                                              if not unicodedata.combining(x))))


def nwords(text):
    return len(re.findall(r"[^\W_]+(?:[’'-][^\W_]+)*", text, flags=re.UNICODE))


def geometry(item, cid):
    segments = parse_path(item["paths"])
    samples = []
    for seg in segments:
        length = seg.length(error=1e-4)
        if length < 0.1:
            continue
        pieces = 1 if isinstance(seg, Line) else max(2, min(12, math.ceil(length/9)))
        points = [seg.point(i/pieces) for i in range(pieces+1)]
        samples.extend((a, b) for a,b in zip(points,points[1:]) if abs(a-b)>0.05)
    if not samples:
        raise ValueError(f"{cid} empty figure")
    coords = [z for s in samples for z in s]
    x0,x1=min(z.real for z in coords),max(z.real for z in coords)
    y0,y1=min(z.imag for z in coords),max(z.imag for z in coords)
    scale = 0.84/max(x1-x0,y1-y0)
    def project(z):
        return (round(0.5+(z.real-(x0+x1)/2)*scale,5),
                round(0.5+(z.imag-(y0+y1)/2)*scale,5))
    # Small masters may be subdivided along their existing contour, never by
    # adding generic branches. If art is still too simple, review it by eye.
    while len(samples)<12:
        i=max(range(len(samples)), key=lambda n:abs(samples[n][0]-samples[n][1]))
        a,b=samples[i]
        samples[i:i+1]=[(a,(a+b)/2),((a+b)/2,b)]
    points=[]
    index={}
    edges=[]
    seen=set()
    for a,b in samples:
        e=[]
        for z in a,b:
            p=project(z)
            if p not in index:
                index[p]=len(points)
                points.append(p)
            e.append(index[p])
        k=tuple(sorted(e))
        if k not in seen and e[0]!=e[1]:
            seen.add(k)
            edges.append(tuple(e))
    degree=Counter(v for e in edges for v in e)
    focus=item.get("focus")
    main=(min(range(len(points)),key=lambda i:math.dist(points[i],project(complex(*focus))))
          if focus else min(edges[0],key=lambda i:(-degree[i],points[i][1],points[i][0])))
    # Ink follows author strokes, opening on the first incident stroke of the
    # key star. Subsequent disconnected paths are intentional design layers.
    i=next(i for i,e in enumerate(edges) if main in e)
    edges=edges[i:]+edges[:i]
    lengths=[math.dist(points[a],points[b]) for a,b in edges]
    prefix=[0.]
    for l in lengths:prefix.append(prefix[-1]+l)
    profile=[1.0,1.22,0.82,1.,1.16,.85,1.18,1.,.79,.98]
    targets=[x*prefix[-1]/sum(profile) for x in profile]
    n=len(edges)
    if n<10:
        raise ValueError(f"{cid} fewer than ten unique edges ({n})")
    prev={0:(0.,[])}
    for stage,t in enumerate(targets,1):
        nxt={}
        for end in range(stage,n-(10-stage)+1):
            trials=[]
            for start,(score,cuts) in prev.items():
                if start<end:
                    extent=prefix[end]-prefix[start]
                    # Balance perceived revealed length, not equal edge counts.
                    penalty=((extent-t)/t)**2 + (3 if extent<0.035*prefix[-1] else 0)
                    trials.append((score+penalty,cuts+[end]))
            if trials:nxt[end]=min(trials,key=lambda p:p[0])
        prev=nxt
    cuts=prev[n][1]
    starts=[0]+cuts[:-1]
    reveal=[]
    lit={}
    starid=lambda n:f"s{n+1:03}"
    segments=[]
    for step,(start,end) in enumerate(zip(starts,cuts),1):
        new=[]
        frames=[]
        for n in range(start,end):
            a,b=edges[n]
            for j in a,b:
                if j not in lit:
                    lit[j]=step
                    new.append(starid(j))
            eid=f"e{n+1:03}"
            frames.append(eid)
            segments.append({"id":eid,"from":starid(a),"to":starid(b),"reveal":step})
        reveal.append({"step":step,"stars":new,"segments":frames,
                       "inkShare":round((prefix[end]-prefix[start])/prefix[-1],5)})
    stars=[{"id":starid(i),"x":x,"y":y,"size":round(2.6 if i==main else
            (1.45 if degree[i]>2 else 1.0 + ((i*13)%7)/25),2),"reveal":lit[i]}
           for i,(x,y) in enumerate(points)]
    return stars,segments,reveal,starid(main)


def svg(item):
    esc=html.escape
    g=item["figure"]
    by={p["id"]:p for p in g["stars"]}
    coords=lambda p: (p["x"]*320,p["y"]*320)
    out=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" role="img" aria-labelledby="{item["id"]}-t {item["id"]}-d">',
         f'<title id="{item["id"]}-t">{esc(item["name"])}</title>',
         f'<desc id="{item["id"]}-d">{esc(item["alt"])}</desc>',
         f'<g stroke="{g["colors"]["ink"]}" stroke-width="2.1" stroke-linecap="round" fill="none">']
    for e in g["segments"]:
        (ax,ay),(bx,by2)=coords(by[e["from"]]),coords(by[e["to"]])
        out.append(f'<line id="{e["id"]}" data-step="{e["reveal"]}" x1="{ax:.4f}" y1="{ay:.4f}" x2="{bx:.4f}" y2="{by2:.4f}"/>')
    out.append('</g>')
    for p in g["stars"]:
        x,y=coords(p)
        if p["id"]==g["principal"]:
            out.append(f'<circle cx="{x:.4f}" cy="{y:.4f}" r="8" fill="none" stroke="{g["colors"]["accent"]}" opacity=".72" data-step="{p["reveal"]}"/>')
        out.append(f'<circle id="{p["id"]}" data-step="{p["reveal"]}" cx="{x:.4f}" cy="{y:.4f}" r="{p["size"]*2.15:.3f}" fill="{g["colors"]["accent"] if p["id"]==g["principal"] else "#faf1e2"}"/>')
    return '\n'.join(out+['</svg>',''])


def play_order(ch):
    """Adventure numbers (stable ids) in the order they are played. Ids never move."""
    order=[int(x[1:]) for x in ch.get("adventureOrder",[])] or list(range(1,len(ch["adventures"])+1))
    if sorted(order)!=list(range(1,len(ch["adventures"])+1)):raise ValueError(f"C{ch['number']:02} adventureOrder")
    return order


def compile_all(only=None):
    catalogue=[]
    for ch in META:
        num=ch["number"]
        if only and num not in only:continue
        chapter={**ch,"key":f"C{num:02}","adventures":[]}
        for a,title in enumerate(ch["adventures"],1):
            key=f"C{num:02}-A{a:02}"
            src=ROOT/f"catalog/chapter-{num:02}/adventure-{a:02}.json"
            if not src.exists():continue
            av=jread(src)
            if norm(title)!=norm(av["title"]):raise ValueError((key, title, av["title"]))
            # `order` follows the stable id; `playOrder` is the position in the chapter (#1263).
            av={**av,"title":title,"id":key,"order":a,"playOrder":play_order(ch).index(a)+1}
            outdir=ROOT/f"chapters/chapter-{num:02}/adventure-{a:02}"
            cooked=[]
            if len(av["constellations"])!=10:
                raise ValueError(f"{key}: {len(av['constellations'])} masters")
            for k,raw in enumerate(av["constellations"],1):
                cid=f"{key}-K{k:02}"
                stars,segments,frames,chief=geometry(raw,cid)
                colors=av["colors"]
                item={i:v for i,v in raw.items() if i not in ('paths','focus')}
                item.update({"id":cid,"chapter":num,"chapterTitle":ch["title"],"adventureId":key,"adventureTitle":title,
                             "order":k,"nature":"imaginaire","latinType":"pseudo-latin fictif","figureStatus":"concept-only",
                             "figure":{"coordinateSystem":"normalized-fictional-y-down-v1","stars":stars,"segments":segments,
                                       "starCount":len(stars),"segmentCount":len(segments),"principal":chief,
                                       "colors":{"ink":colors[0],"accent":colors[1],"background":"#0b1124"},
                                       "reveal":frames,"svg":f"svg/{cid}.svg"}})
                s=outdir/f"svg/{cid}.svg"
                s.parent.mkdir(parents=True,exist_ok=True)
                s.write_text(svg(item),encoding="utf-8",newline="\n")
                jwrite(outdir/f"constellations/{cid}.json",item)
                cooked.append(item)
            av["constellations"]=cooked
            jwrite(outdir/"adventure.json",{**av,"constellations":[x["id"] for x in cooked]})
            chapter["adventures"].append(av)
        catalogue.append(chapter)
    return catalogue


def read_compiled():
    catalogue=[]
    for ch in META:
        num=ch["number"]
        chapter={**ch,"key":f"C{num:02}","adventures":[]}
        for a in range(1,len(ch["adventures"])+1):
            directory=ROOT/f"chapters/chapter-{num:02}/adventure-{a:02}"
            if not (directory/"adventure.json").exists():continue
            av=jread(directory/"adventure.json")
            av["constellations"]=[jread(directory/f"constellations/{i}.json") for i in av["constellations"]]
            chapter["adventures"].append(av)
        catalogue.append(chapter)
    return catalogue


if __name__=="__main__":
    cats=compile_all({int(x) for x in sys.argv[1:]} if len(sys.argv)>1 else None)
    print("Compiled",[(ch["key"],sum(len(a["constellations"]) for a in ch["adventures"])) for ch in cats])
