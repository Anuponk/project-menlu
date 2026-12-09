"""Verifiable offline archive; no runtime app or player data."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from compile_figures import ROOT

def pack(out, paths):
    out.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(out,"w",compression=ZIP_DEFLATED,compresslevel=7) as z:
        for path in sorted(set(paths)):
            z.write(path,path.relative_to(ROOT).as_posix())
    with ZipFile(out) as z:
        if z.testzip() is not None: raise ValueError(f"{out.name} CRC mismatch")

def add_files(directory):
    return [p for p in directory.rglob('*') if p.is_file() and '__pycache__' not in p.parts]

if __name__=="__main__":
    import sys
    dest=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/"atlas"
    for i in range(3,11):
        src=ROOT/f"chapters/chapter-{i:02}"
        if len(list(src.rglob('*.svg')))!=100:raise ValueError(src)
        pack(ROOT/f"atlas/vectors/Lumen-C{i:02}-JSON-SVG.zip",add_files(src))
    parts=[ROOT/"README.md",ROOT/"PROGRESS.md"]
    for direc in ("catalog","chapters","mockups","storyboards","specification","scripts","validation","atlas/html"):
        parts.extend(x for x in add_files(ROOT/direc) if x.name not in {"rapport-partiel.json"})
    parts.extend(sorted((ROOT/"atlas/pdf").glob("Lumen-Atlas-Chapitre-*.pdf")))
    pack(dest/"Lumen-Chapitres-03-10-Dossier-de-conception.zip",parts)
    pack(dest/"Lumen-Atlas-Chapitres-03-10-Volumes.zip",list((ROOT/"atlas/pdf").glob("Lumen-Atlas-Chapitre-*.pdf")))
