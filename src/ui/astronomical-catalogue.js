// Display-only astronomical reference for Mon ciel.
// Never overwrite canonical star order: cloud saved star indices are immutable.
import atlas from "../data/astronomy/stellarium-western-figures.json" with {type:"json"};
// #1212: the display selection of LUMEN V2. Nineteen constellations of the Real Sky take a
// figure validated by the owner (Stellarium Modern (IAU), H. A. Rey, or a Lumen proposal
// on Hipparcos II positions); the Western atlas above stays the reference of the 69 others
// and is not modified. Built offline by scripts/build-v2-validated-figures.mjs.
import validated from "../data/astronomy/v2-validated-figures.json" with {type:"json"};
import {CONTENT_CONSTELLATIONS} from "../campaign/content.js";
import {imaginaryFigure} from "../campaign/chapter-ii-figures.js";

const LEGACY_IAU=Object.freeze([
 "UMa","Cas","Cru","Lyr","Cyg","Leo","Sco","Gem","Tau","Aql",
 "And","Ori","Peg","Per","Dra","Cep","Boo","CrB","Sgr","Cap",
 "Aqr","Psc","Vir","CMa"
]);
const GENERATED_IAU=Object.freeze({ant:"Ant",aps:"Aps",ara:"Ara",ari:"Ari",aur:"Aur",cae:"Cae",cam:"Cam",cnc:"Cnc",cvn:"CVn",cmi:"CMi"});
const RESERVED_IAU=Object.freeze({
 "real-adventure-03-new-01":"Del","real-adventure-03-new-02":"Equ",
 "real-adventure-03-new-03":"Her","real-adventure-03-new-04":"Lep",
 "real-adventure-03-new-05":"Mon","real-adventure-03-new-06":"Oph"
});
const byId=new Map(CONTENT_CONSTELLATIONS.map(c=>[c.id,c]));
// Preserve the pinned source spelling and geometry; expose the official IAU code.
const sourceCode=iau=>iau==='TrA'?'Tra':iau;
export function iauForConstellation(entry){
 if(!entry?.id)return null;
 if(RESERVED_IAU[entry.id])return RESERVED_IAU[entry.id];
 const registered=byId.get(entry.id)||entry;
 if(registered.iau&&atlas.figures[sourceCode(registered.iau)])return registered.iau;
 if(registered.id?.startsWith("iau-"))return GENERATED_IAU[registered.id.slice(4)]||null;
 return LEGACY_IAU[registered.legacyIndex]||null;
}
export function verifiedAstronomicalFigure(entry){
 // #1175: an imaginary constellation has a hand-drawn figure and no IAU source. Its id
 // stands where the IAU code is used as a stable seed for the decorative lights.
 const drawn=entry?.id&&imaginaryFigure(entry.id);
 if(drawn)return Object.freeze({...drawn,iau:entry.id,imaginary:true});
 const iau=iauForConstellation(entry);
 const source=sourceCode(iau),figure=iau&&atlas.figures[source];
 if(!figure||figure.iau!==source||!Array.isArray(figure.pts)||!Array.isArray(figure.edges)
  ||figure.pts.length!==figure.count||figure.count===0)return null;
 const chosen=validatedFigure(iau);
 if(chosen)return chosen;
 return iau===source?figure:Object.freeze({...figure,iau,sourceIau:source});
}
// One shared choice for every surface that draws a real constellation: Mon ciel, the
// constellation screen, the quest reveal, the celebrations and the end of Chapter I.
// A malformed entry is ignored and the Western figure is drawn.
const validatedFigures=new Map();
function validatedFigure(iau){
 if(validatedFigures.has(iau))return validatedFigures.get(iau);
 const figure=validated.figures[iau];
 const usable=!!figure&&figure.iau===iau&&Array.isArray(figure.pts)&&Array.isArray(figure.edges)&&figure.count>0
  &&figure.pts.length===figure.count&&Array.isArray(figure.hipIds)&&figure.hipIds.length===figure.count
  &&figure.edges.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(i=>Number.isInteger(i)&&i>=0&&i<figure.count))
  &&Array.isArray(figure.order)&&figure.order.length===figure.count&&new Set(figure.order).size===figure.count
  &&figure.order.every(i=>Number.isInteger(i)&&i>=0&&i<figure.count);
 const result=usable?Object.freeze({...figure,validated:true}):null;
 validatedFigures.set(iau,result);
 return result;
}
export function validatedFigureCodes(){return Object.keys(validated.figures)}
// A visual reference, not a conversion of historical star progress. Lumen's
// lit count is displayed independently until explicit legacyIndex->HIP review.
export function astronomyVisualMetadata(){return {source:"Stellarium Western",license:"CC BY-SA",coverage:atlas.summary,
 validated:{count:Object.keys(validated.figures).length,validatedOn:validated.validatedOn,sources:validated.sources}};}
