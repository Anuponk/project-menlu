"""Generate offline reading editions from the compiled fictional graph."""
from collections import defaultdict
from html import escape
from pathlib import Path
import math
import os
import random

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

from compile_figures import ROOT, read_compiled

FONT=Path(os.environ.get("LUMEN_FONT_DIR","/usr/share/fonts/truetype"))
for key,file in {"Titel":"noto/NotoSerif-Regular.ttf","Note":"noto/NotoSans-Regular.ttf",
                 "Bold":"noto/NotoSans-Bold.ttf","It":"noto/NotoSerif-Italic.ttf"}.items():
    pdfmetrics.registerFont(TTFont(key,str(FONT/file)))
W,H=A4
P=43
NIGHT="#0b1124"; TEXT="#f6eee0"; FADE="#b9c9e0"; RULE="#2b3851"; CARD="#111a31"


def ink(c, name, stroke=False):
    (c.setStrokeColor if stroke else c.setFillColor)(colors.HexColor(name))


def label(c,x,y,txt,size=9,color=FADE,font="Note"):
    c.setFont(font,size);ink(c,color);c.drawString(x,y,txt)


def para(c,x,top,text,width,size=11,leading=16,color=TEXT,font="Note",limit=400):
    st=ParagraphStyle("line",fontName=font,fontSize=size,leading=leading,textColor=colors.HexColor(color),
                      splitLongWords=False,spaceShrinkage=0,alignment=TA_LEFT)
    p=Paragraph(escape(str(text)),st)
    w,h=p.wrap(width,limit)
    if h>limit:
        raise ValueError(f"{c.getPageNumber()} overflow ({h} > {limit}): {str(text)[:120]}")
    for line in p.blPara.lines:
        if isinstance(line,tuple) and line[0] < -1:
            raise ValueError(f"{c.getPageNumber()} horizontal overflow {line}: {str(text)[:120]}")
    p.drawOn(c,x,top-h)
    return top-h


def frame(c,tag,accent="#e7bc82"):
    ink(c,NIGHT);c.rect(0,0,W,H,fill=1,stroke=0)
    rng=random.Random(135+c.getPageNumber())
    for i in range(115):
        ink(c,("#22314d","#2b3a56","#374665")[i%3]);c.circle(rng.uniform(5,W-5),rng.uniform(14,H-10),rng.uniform(.24,.76),fill=1,stroke=0)
    label(c,P,H-38,"L U M E N   /   "+tag.upper(),8,accent,"Bold")
    ink(c,RULE,True);c.line(P,36,W-P,36)
    label(c,P,21,"ATLAS DES CIELS IMAGINAIRES   ·   ÉDITION DE CONCEPTION",7.5)
    ink(c,accent);c.setFont("Note",8);c.drawRightString(W-P,21,f"{c.getPageNumber():03d}")


def figure(c,item,x,y,w,h,step=10):
    g=item["figure"]; pts={p["id"]:p for p in g["stars"]}
    d=min(w,h); ox=x+(w-d)/2; oy=y+(h-d)/2
    pos=lambda n:(ox+pts[n]["x"]*d,oy+(1-pts[n]["y"])*d)
    # Each printed mark is the same normalized source graph as the full SVG.
    c.setLineCap(1)
    for width,palette in [(5.0,"#25304a"),(1.42,g["colors"]["ink"])]:
        c.setLineWidth(width);ink(c,palette,True)
        for e in g["segments"]:
            if e["reveal"]<=step:c.line(*pos(e["from"]),*pos(e["to"]))
    for s in g["stars"]:
        if s["reveal"]>step:continue
        X,Y=pos(s["id"]); hero=s["id"]==g["principal"]
        radius=max(.85,min(1.85,d*.0065))*s["size"]
        if hero:
            ink(c,g["colors"]["accent"],True);c.setLineWidth(.9);c.circle(X,Y,radius+2.7,stroke=1,fill=0)
        ink(c,g["colors"]["accent"] if hero else TEXT);c.circle(X,Y,radius,fill=1,stroke=0)


def cover(c,chapters,title,tag):
    active=[ch for ch in chapters if ch["adventures"]]
    ch=active[0];accent=ch["colors"][0]
    frame(c,tag,accent)
    c.setLineWidth(.6);ink(c,RULE,True)
    c.circle(W/2,522,156,stroke=1,fill=0);c.circle(W/2,522,176,stroke=1,fill=0)
    card=ch["adventures"][0]["constellations"][0]
    figure(c,card,P,365,W-2*P,310)
    label(c,P,327,"A T L A S   C É L E S T E     /     É D I T I O N   P R I V É E",8,accent,"Bold")
    bottom=para(c,P,303,title,W-2*P,37,44,TEXT,"Titel",150)
    if len(active)==1:
        para(c,P,bottom-19,ch["eyebrow"],W-2*P,13,20,FADE,"It",60)
    else:
        para(c,P,bottom-19,"Huit univers de fiction, racontés par leurs étoiles.",W-2*P,13,20,FADE,"It",60)
    total=sum(len(a["constellations"]) for z in active for a in z["adventures"])
    chapters_label="Un chapitre" if len(active)==1 else f"{len(active)} chapitres"
    label(c,P,79,f"{chapters_label}   /   {total} constellations illustrées   /   aucun plateau de jeu",9)
    c.showPage()


def intro(c,ch,mark=True,page_map=None):
    accent=ch["colors"][0];frame(c,f'chapitre {ch["number"]:02d}',accent)
    if mark:
        c.bookmarkPage(ch["key"])
        c.addOutlineEntry(ch["title"],ch["key"],0,False)
    para(c,P,735,ch["title"],W-2*P,34,41,TEXT,"Titel",105)
    para(c,P,625,ch["intro"],W-2*P,13,20,FADE,"Note",100)
    for i,a in enumerate(ch["adventures"]):
        y=505-i*46
        ink(c,RULE,True);c.line(P,y-15,W-P,y-15)
        label(c,P,y,f"{a['order']:02d}",10,accent,"Bold")
        label(c,P+39,y,a["title"],13,TEXT,"Titel")
        if page_map:
            c.setFont("Note",10);ink(c,accent);c.drawRightString(W-P,y,f"{page_map[a['id']]:03d}")
        if mark:c.linkRect("",a["id"],(P,y-12,W-P,y+18),relative=False,thickness=0)
    c.showPage()


def adventure(c,ch,a,mark=True):
    accent=a["colors"][0];frame(c,a["id"],accent)
    if mark:
        c.bookmarkPage(a["id"]);c.addOutlineEntry(a["title"],a["id"],1,True)
    para(c,P,726,a["title"],W-2*P,34,42,TEXT,"Titel",104)
    para(c,P,615,a["identity"],W-2*P,12,18,FADE,"Note",90)
    featured=max(a["constellations"],key=lambda x:x["figure"]["starCount"])
    figure(c,featured,P,130,W-2*P,390)
    label(c,P,91,"FIGURE DE COUVERTURE DE L’AVENTURE   /   "+featured["name"],8,accent,"Bold")
    c.showPage()


def detail(c,x,top,width,height,item):
    g=item["figure"]; accent=g["colors"]["accent"]
    ink(c,CARD);c.roundRect(x,top-height,width,height,11,fill=1,stroke=0)
    figH=height-106
    figure(c,item,x+8,top-figH-6,width-16,figH)
    y=top-figH-8
    label(c,x+12,y,item["id"],7.6,accent,"Bold")
    y=para(c,x+12,y-7,item["name"],width-24,16 if width<400 else 24,
           18 if width<400 else 27,TEXT,"Titel",55)
    y=para(c,x+12,y-4,f"{g['starCount']} étoiles · {g['segmentCount']} segments · {item['star']}",
           width-24,7.8,11,FADE,"Note",24)
    para(c,x+12,y-3,item["summary"],width-24,8.7,12,TEXT,"Note",y-(top-height)-8)


def atlas_groups(items):
    groups=[];group=[]
    for item in items:
        if item["figure"]["starCount"]>=62:
            if group: groups.append(group);group=[]
            groups.append([item])
        else:
            group.append(item)
            if len(group)==4:groups.append(group);group=[]
    if group:groups.append(group)
    return groups


def page_map(chapters,start,kind):
    index={}
    for ch in chapters:
        index[ch["key"]]=start;start+=1
        for a in ch["adventures"]:
            index[a["id"]]=start;start+=1
            start+=11-1 if kind=="fiches" else 1 if kind=="contact" else len(atlas_groups(a["constellations"]))
    return index


def atlas(file,chapters,complete=False,contact=False):
    active=[ch for ch in chapters if ch["adventures"]]
    if not active:return
    c=canvas.Canvas(str(file),pagesize=A4,pageCompression=1,invariant=1)
    c.setTitle("Lumen · Atlas des chapitres imaginaires");c.setAuthor("Lumen · conception")
    title=(active[0]["title"] if len(active)==1 else "Des ciels à inventer")
    pages=page_map(active,3 if len(active)>1 else 2,"contact" if contact else "atlas")
    cover(c,active,title,("planches de revue" if contact else "atlas des tracés"))
    if len(active)>1:
        frame(c,"Sommaire");para(c,P,742,"Table des chapitres",W-2*P,30,36,TEXT,"Titel")
        for i,ch in enumerate(active):
            y=630-i*58
            label(c,P,y,f'{ch["number"]:02d}',13,ch["colors"][0],"Bold")
            label(c,P+53,y,ch["title"],19,TEXT,"Titel")
            c.setFont("Note",10);ink(c,ch["colors"][0]);c.drawRightString(W-P,y,f"{pages[ch['key']]:03d}")
            c.linkRect("",ch["key"],(P,y-10,W-P,y+23),relative=False,thickness=0)
        c.showPage()
    for ch in active:
        assert c.getPageNumber()==pages[ch["key"]]
        intro(c,ch,page_map=pages)
        for av in ch["adventures"]:
            assert c.getPageNumber()==pages[av["id"]]
            adventure(c,ch,av)
            items=av["constellations"]
            if contact:
                frame(c,av["id"],av["colors"][0])
                for i,item in enumerate(items):
                    col=i%2; row=i//2; ww=(W-2*P-12)/2;hh=141
                    x=P+col*(ww+12);top=772-row*hh
                    figure(c,item,x,top-115,ww,114)
                    para(c,x+4,top-115,item["id"]+"  "+item["name"],ww-10,7.6,9,FADE,"Note",22)
                c.showPage()
                continue
            # Single figures get an airy, full folio rather than an orphaned tile.
            for group in atlas_groups(items):
                frame(c,av["id"],av["colors"][0]);gap=12;ww=(W-2*P-gap)/2;hh=354
                if len(group)==1:
                    detail(c,P,770,W-2*P,705,group[0])
                else:
                    for i,item in enumerate(group):
                        detail(c,P+(i%2)*(ww+gap),770-(i//2)*(hh+12),ww,hh,item)
                c.showPage()
    c.save()


def fiches(file,chapters):
    active=[ch for ch in chapters if ch["adventures"]]
    if not active:return
    c=canvas.Canvas(str(file),pagesize=A4,pageCompression=1,invariant=1)
    c.setTitle("Lumen · Recueil des fiches astronomiques imaginaires");c.setAuthor("Lumen · conception")
    cover(c,active,"Fiches des ciels imaginaires","recueil des fiches")
    pages=page_map(active,3,"fiches")
    frame(c,"Sommaire")
    para(c,P,728,"Table des chapitres",W-2*P,30,36,TEXT,"Titel")
    for i,ch in enumerate(active):
        yy=641-i*57
        label(c,P,yy,f'C{ch["number"]:02d}',10,ch["colors"][0],"Bold");label(c,P+46,yy,ch["title"],16,TEXT,"Titel")
        c.setFont("Note",10);ink(c,ch["colors"][0]);c.drawRightString(W-P,yy,f"{pages[ch['key']]:03d}")
        c.linkRect("",ch["key"],(P,yy-11,W-P,yy+22),relative=False,thickness=0)
    c.showPage()
    for ch in active:
        assert c.getPageNumber()==pages[ch["key"]]
        intro(c,ch,page_map=pages)
        for a in ch["adventures"]:
            assert c.getPageNumber()==pages[a["id"]]
            adventure(c,ch,a)
            for item in a["constellations"]:
                accent=a["colors"][0]; g=item["figure"]
                frame(c,item["id"],accent)
                figure(c,item,W-190,600,135,150)
                y=para(c,P,735,item["name"],W-P-190,27,34,TEXT,"Titel",120)
                y=para(c,P,y-12,f'{item["latin"]} · pseudo-latin fictif',W-P-190,10,15,FADE,"It",40)
                y=para(c,P,y-9,f'{item["chapterTitle"]} / {item["adventureTitle"]}',W-P-190,8.5,12,FADE,"Note",32)
                y=para(c,P,y-8,f'Région fictive : {item["region"]} • {g["starCount"]} étoiles • Principale : {item["star"]}',W-P-190,9,13,TEXT,"Note",52)
                y=min(y-18,565)
                for heading,text in [
                    ("LÉGENDE / FICTION",item["legend"]),
                    ("LE SAVAIS-TU ? / "+("REPÈRE FACTUEL" if item["triviaType"]=="fact" else "FICTION"),item["trivia"]),
                    ("ANECDOTE / "+("REPÈRE FACTUEL" if item["anecdoteType"]=="fact" else "FICTION"),item["anecdote"]),
                    ("TRACÉ / TEXTE ALTERNATIF",item["alt"]),
                ]:
                    label(c,P,y,heading,8,accent,"Bold")
                    y=para(c,P,y-10,text,W-2*P,10.2,14.4,TEXT,"Note",y-48)-21
                if item["sources"]:
                    label(c,P,y,"SOURCES / LIENS CLIQUABLES",8,accent,"Bold");y-=13
                    for source in item["sources"]:
                        before=y
                        y=para(c,P,y,source["title"],W-2*P,8.5,11,FADE,"Note",y-45)-3
                        c.linkURL(source["url"],(P,y+3,W-P,before),relative=0,thickness=0)
                c.showPage()
    c.save()


def build_pdf(catalog,only=None,preflight=False):
    out=ROOT/"atlas/pdf"
    out.mkdir(parents=True,exist_ok=True)
    for ch in catalog:
        if not ch["adventures"] or (only and ch["number"] not in only):continue
        name=f"Lumen-Atlas-Chapitre-{ch['number']:02d}.pdf"
        atlas(out/name,[ch])
    if only:return
    atlas(out/"Lumen-Atlas-Complet-Chapitres-03-10.pdf",catalog,complete=True)
    fiches(out/"Lumen-Recueil-Fiches-Chapitres-03-10.pdf",catalog)
    validation=ROOT/"validation"
    validation.mkdir(exist_ok=True)
    atlas(validation/"Lumen-Planches-de-contact.pdf",catalog,contact=True)


if __name__=="__main__":
    import sys
    build_pdf(read_compiled(),{int(x) for x in sys.argv[1:]} if len(sys.argv)>1 else None)
