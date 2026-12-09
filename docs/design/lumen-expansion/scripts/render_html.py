import json
from compile_figures import ROOT,read_compiled

if __name__=="__main__":
    data=json.dumps(read_compiled(),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    out=ROOT/'atlas/html/Lumen-Atlas-Chapitres-03-10.html'
    out.parent.mkdir(parents=True,exist_ok=True)
    template=(ROOT/'scripts/atlas-template.html').read_text(encoding='utf-8')
    out.write_text(template.replace('__DATA__',data),encoding='utf-8')
    print(out.name,out.stat().st_size)
