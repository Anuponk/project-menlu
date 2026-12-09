#!/usr/bin/env python3
"""Generate eight chapter storyboards from the checked 393 px captures."""
from pathlib import Path
import json
import os,subprocess
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image
BASE=Path(__file__).resolve().parent
FRAMES=Path(os.environ.get("STORY_FRAMES_DIR","/tmp/lumen-story-frames"))
SANS=Path(os.environ.get("LUMEN_FONT_DIR","/usr/share/fonts/truetype"))/"noto"
for key,file in [("Noto","NotoSans-Regular.ttf"),("NotoBold","NotoSans-Bold.ttf"),("NotoSerif","NotoSerif-Regular.ttf")]:
    pdfmetrics.registerFont(TTFont(key,str(SANS/file)))
W,H=1440,1010
p=BASE/'Lumen-Storyboards-Chapitres-03-10.pdf'
c=Canvas(str(p),pagesize=(W,H),pageCompression=1)
c.setTitle("Lumen · Storyboards des chapitres 3 à 10")
c.setSubject("Maquettes portrait de Mon ciel · Conception avant génération des grilles")
c.setCreator("Lumen · Atelier de conception")
def txt(x,y,s,font,size,color):
    c.setFillColor(HexColor(color));c.setFont(font,size);c.drawString(x,y,s)
def wrap(s,font,size,width):
    lines=[];line=''
    for w in s.split():
        trial=f'{line} {w}'.strip()
        if line and pdfmetrics.stringWidth(trial,font,size)>width:lines.append(line);line=w
        else:line=trial
    if line:lines.append(line)
    return lines
def paragraph(x,y,s,width,color="#CAD9E9",size=13):
    for line in wrap(s,"Noto",size,width):txt(x,y,line,"Noto",size,color);y-=size*1.39
    return y
meta=json.loads((BASE.parent/'catalog/chapters.json').read_text(encoding="utf-8"))
cue={
3:("Le sifflet muet déclenche le premier point.","Trois formes colorées font pivoter le cadre du Grand Bazar.","La parade n’allume d’abord que quatre lanternes.","Les huit fenêtres recomposent le théâtre."),
4:("Le silence précède un premier battement lumineux.","Le diapason trace les deux branches de l’invitation.","Quatre pupitres entrent ; le rythme reste lisible sans son.","Huit familles instrumentales partagent la mesure finale."),
5:("Une lampe se pose, pas de visage.","Les feuilles de musée font un tiroir de bronze.","Les premières vitrines se retournent vers le centre.","Le musée laisse une place vide pour le geste suivant."),
6:("Un noir de projection annonce le clap.","Le clap original ouvre le cadre rouge.","Les premiers genres rejoignent un montage ralenti.","La pellicule s’arrête sur ses huit vignettes."),
7:("Le chemin précède la carte.","Le rivage turquoise tourne la première page.","Quatre feuillets se posent dans le carnet.","Aucun continent n’occupe le centre du carnet."),
8:("Une première strate apparaît dans le noir.","Le cadran de cuivre donne l’orientation.","Les époques apparaissent par strates, sans mélanger leurs dates.","La frise conserve le présent comme repère ; futurs fictionnels."),
9:("Une veilleuse ouvre le premier cadre.","La porte bleue reste lisible sans mouvement.","Les reflets deviennent visibles à hauteur d’eau.","Les huit rêves restent distincts; la dernière lueur attend."),
10:("Un unique point d’or reste sans mouvement.","Les huit aventures trouvent leur place autour du point.","Les premières aventures rendent la dernière lumière au ciel.","Tous les chapitres reviennent autour de l’étoile initiale."),}
for item in meta:
    ch=item['number'];color=item['colors'][0]
    c.bookmarkPage(f'C{ch:02}');c.addOutlineEntry(f"C{ch:02} · {item['title']}",f'C{ch:02}')
    c.setFillColor(HexColor('#081321'));c.rect(0,0,W,H,fill=1,stroke=0)
    c.setFillColor(HexColor('#12243F'));c.rect(0,H-128,W,128,fill=1,stroke=0)
    c.setStrokeColor(HexColor(color));c.line(36,H-118,W-36,H-118)
    txt(36,H-39,f"LUMEN     MON CIEL V2     STORYBOARD {ch-2} / 8","NotoBold",12,color)
    txt(36,H-91,f"Chapitre {ch:02d} · {item['title']}","NotoSerif",36,"#F7F9FF")
    txt(1170,H-46,"MAQUETTES PORTRAIT","NotoBold",11,"#CAD9E9")
    txt(1170,H-67,"393 × 852  ·  Sans grilles","Noto",10,"#A6BAD6")
    cap=["01 · APPARITION","02 · INVITATION","03 · CÉLÉBRATION","04 · POINT D’ARRÊT"]
    sub=["Ouverture · premier signal","Ouverture · lecture stable","Fin · les motifs entrent","Fin · actions toujours disponibles"]
    for ix,(step,subtitle,hint) in enumerate(zip(cap,sub,cue[ch]),1):
        col=36+(ix-1)*347
        txt(col,859,step,"NotoBold",13,color)
        txt(col,838,subtitle,"Noto",11,"#CBD8E8")
        img=FRAMES/f'C{ch}-{ix:02}.png'
        with Image.open(img) as im: iw,ih=im.size
        fh=598; fw=fh*iw/ih; bx=col+(315-fw)/2; by=223
        c.setStrokeColor(HexColor('#52637D'));c.setLineWidth(1)
        c.roundRect(bx-5,by-5,fw+10,fh+10,13,stroke=1,fill=0)
        c.drawImage(str(img),bx,by,width=fw,height=fh,mask='auto')
        paragraph(col,197,hint,314)
    c.setStrokeColor(HexColor('#3A4B63'));c.line(36,151,W-36,151)
    txt(36,128,"MISE EN SCÈNE · OUVERTURE","NotoBold",11,color)
    paragraph(36,110,item["opening"],642,size=12)
    txt(720,128,"MISE EN SCÈNE · FINAL","NotoBold",11,color)
    paragraph(720,110,item["finale"],650,size=12)
    txt(36,28,"Version à mouvement réduit : les états stables conservent les textes, les commandes et la même information. Aucun son nécessaire.","Noto",10,'#B3C5DA')
    txt(1340,27,f"{ch-2:02} / 08","NotoBold",10,color)
    c.showPage()
c.save()
for i,ch in enumerate(meta,1):
    target=BASE/f'Lumen-Storyboard-Chapitre-{ch["number"]:02d}'
    subprocess.run(['pdftoppm','-png','-r','72','-f',str(i),'-l',str(i),'-singlefile',str(p),str(target)],check=True)
