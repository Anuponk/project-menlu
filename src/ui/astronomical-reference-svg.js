import {verifiedAstronomicalFigure} from "./astronomical-catalogue.js";
import {secondaryStarsSvg} from "./quest-secondary-stars.js";
import {expansionFigures} from "../campaign/expansion-figure-store.js";
import {REVEAL_STEPS,projectFigure,visibleFigure} from "../campaign/expansion-figures.js";

// #1266: a constellation of chapters III to X is a drawing revealed in ten steps, one
// per quest. It is square and stands in the middle of the 290 x 115 frame every screen
// already uses; `frame` is the square itself, for a surface that can show it alone.
// What a player has not earned is not in the returned figure, so it cannot reach the
// page. Null while the chapter's drawings are on their way (the store asks for them).
export const EXPANSION_FRAME=Object.freeze({width:290,height:115,padding:6});
const round=value=>Math.round(value*100)/100;
export function expansionDrawing(id,earned,total){
 if(expansionFigures.chapterOf(id)===null)return null;
 const full=expansionFigures.figure(id);
 if(!full)return null;
 const slots=Math.max(0,Math.floor(Number(total)||0));
 const lit=Math.min(slots,Math.max(0,Math.floor(Number(earned)||0)));
 const step=slots===REVEAL_STEPS?lit:Math.floor(lit*REVEAL_STEPS/Math.max(slots,1));
 const visible=visibleFigure(full,step);
 if(!visible.stars.length)return null;
 const {width,height}=EXPANSION_FRAME,projected=projectFigure(visible,EXPANSION_FRAME);
 return Object.freeze({iau:id,imaginary:true,expansion:true,step,complete:visible.complete,
  pts:projected.pts,edges:projected.edges,count:projected.count,principal:visible.principal,
  sizes:visible.stars.map(star=>star.size),starSteps:visible.stars.map(star=>star.step),
  edgeSteps:visible.segments.map(segment=>segment.step),frame:Object.freeze([(width-height)/2,0,height,height])});
}
function expansionSvg(figure,beforeStep){
 const lines=figure.edges.map(([a,b],i)=>'<line class="sky-line on'+(figure.edgeSteps[i]>beforeStep?' new-line':'')+'" x1="'+figure.pts[a][0]+'" y1="'+figure.pts[a][1]+'" x2="'+figure.pts[b][0]+'" y2="'+figure.pts[b][1]+'"/>').join("");
 const stars=figure.pts.map(([x,y],i)=>{
  const fresh=figure.starSteps[i]>beforeStep?' new-star':'',radius=round(figure.sizes[i]*1.05);
  return (i===figure.principal?'<circle class="sky-principal'+fresh+'" cx="'+x+'" cy="'+y+'" r="'+round(radius+1.9)+'"/>':'')
   +'<circle class="sky-star on'+fresh+(i===figure.principal?' principal':'')+'" cx="'+x+'" cy="'+y+'" r="'+radius+'"/>';
 }).join("");
 return '<g class="sky-drawing" data-figure="expansion" data-step="'+figure.step+'">'+lines+stars+'</g>';
}
// Draw source-backed astronomical geometry as a subdued reference, never
// pretending historical earned stars map to HIP ids until certified.
export function astronomicalReferenceSvg(entry){
 const figure=verifiedAstronomicalFigure(entry);
 if(!figure)return "";
 const lines=figure.edges.map(([a,b])=>'<line x1="'+figure.pts[a][0]+'" y1="'+figure.pts[a][1]+'" x2="'+figure.pts[b][0]+'" y2="'+figure.pts[b][1]+'"/>').join("");
 const stars=figure.pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="1.65"/>').join("");
 return '<g class="astronomical-reference" fill="none" stroke="currentColor" stroke-opacity=".36" stroke-width="1.25">'+lines+'</g><g class="astronomical-reference-stars" fill="currentColor" opacity=".42">'+stars+'</g>';
}

// Standalone real-sky rendering for details and reveal: unlike a subdued overlay,
// this is the sole constellation silhouette. Player progress remains numerical;
// no historical index is falsely assigned to a HIP star.
// Real stars illuminate first. Only a reward surplus gets secondary sky lights;
// no historical saved index is assigned to a HIP identity.
export function astronomicalIllumination(entry,earned,total){
 if(expansionFigures.chapterOf(entry?.id)!==null){
  const drawing=expansionDrawing(entry.id,earned,total);
  if(!drawing)return null;
  const slots=Math.max(0,Math.floor(Number(total)||0));
  return {figure:drawing,litIndices:new Set(drawing.pts.keys()),displayCount:Math.min(slots,Math.max(0,Math.floor(Number(earned)||0))),slotCount:slots};
 }
 const figure=verifiedAstronomicalFigure(entry);
 if(!figure)return null;
 const slots=Math.max(0,Math.floor(Number(total)||0));
 const lit=Math.min(slots,Math.max(0,Math.floor(Number(earned)||0)));
 const ordered=[],seen=new Set();
 // #1212: a validated figure gives its own order (the stars it already had first), so
 // that the stars a player knew stay lit when the figure gains new ones.
 if(Array.isArray(figure.order))for(const i of figure.order)if(Number.isInteger(i)&&i>=0&&i<figure.pts.length&&!seen.has(i)){seen.add(i);ordered.push(i)}
 for(const [a,b] of figure.edges){
  for(const i of [a,b])if(Number.isInteger(i)&&i>=0&&i<figure.pts.length&&!seen.has(i)){seen.add(i);ordered.push(i)}
 }
 for(let i=0;i<figure.pts.length;i++)if(!seen.has(i))ordered.push(i);
 // If historical reward slots outnumber atlas stars, do not generate fake HIP.
 const primaryLit=ordered.length>=slots?Math.floor(lit*ordered.length/Math.max(slots,1)):Math.min(lit,ordered.length);
 const litIndices=new Set(ordered.slice(0,primaryLit));
 return {figure,litIndices,displayCount:lit,slotCount:slots};
}
export function astronomicalPrimarySvg(entry,earned=0,total=0,beforeEarned=null){
 const data=astronomicalIllumination(entry,earned,total);
 if(!data)return "";
 const {figure,litIndices}=data;
 if(figure.expansion)return expansionSvg(figure,beforeEarned===null?figure.step:astronomicalIllumination(entry,beforeEarned,total)?.figure.step??0);
 const before=beforeEarned===null?litIndices:astronomicalIllumination(entry,beforeEarned,total).litIndices;
 const arrived=i=>litIndices.has(i)&&!before.has(i);
 const lines=figure.edges.map(([a,b])=>'<line class="sky-line '+(litIndices.has(a)&&litIndices.has(b)?'on'+(arrived(a)||arrived(b)?' new-line':''):'')+'" x1="'+figure.pts[a][0]+'" y1="'+figure.pts[a][1]+'" x2="'+figure.pts[b][0]+'" y2="'+figure.pts[b][1]+'"/>').join("");
 const stars=figure.pts.map(([x,y],i)=>'<circle class="sky-star '+(litIndices.has(i)?'on'+(arrived(i)?' new-star':''):'')+'" cx="'+x+'" cy="'+y+'" r="'+(litIndices.has(i)?4:3)+'"/>').join("");
 return lines+stars+questSecondaryStarsSvg(entry,earned,total,beforeEarned);
}

// #1315: the step (the count of solved quests, from 1) at which each element drawn by
// astronomicalPrimarySvg is revealed, in the order it emits them; 0 for an element not
// revealed yet. A line appears with the later of its two stars. Read-only: the drawing
// itself, the progress and the rewards are untouched.
export function astronomicalRevealSteps(entry,earned,total){
 const data=astronomicalIllumination(entry,earned,total);
 if(!data)return null;
 const {figure,slotCount,displayCount}=data;
 if(figure.expansion){
  const quest=step=>slotCount===REVEAL_STEPS?step:Math.ceil(step*slotCount/REVEAL_STEPS);
  return {lines:figure.edgeSteps.map(quest),stars:figure.starSteps.map(quest),secondary:[]};
 }
 const stars=figure.pts.map(()=>0);
 for(let step=1;step<=displayCount;step++)
  for(const i of astronomicalIllumination(entry,step,total).litIndices)if(!stars[i])stars[i]=step;
 const lines=figure.edges.map(([a,b])=>stars[a]&&stars[b]?Math.max(stars[a],stars[b]):0);
 const extra=Math.max(0,slotCount-figure.count);
 const secondary=Array.from({length:extra},(_,i)=>figure.count+i+1<=displayCount?figure.count+i+1:0);
 return {lines,stars,secondary};
}

// Decorative lights are distinct from HIP points, unlinked, and only fill a
// shortfall. Source geometry and saved rewards are never modified.
export function questSecondaryStarsSvg(entry,earned,total,beforeEarned=null){
 const data=astronomicalIllumination(entry,earned,total);
 if(!data||data.figure.expansion)return '';
 const before=beforeEarned===null?data.displayCount:Math.max(0,Math.min(data.slotCount,Math.floor(Number(beforeEarned)||0)));
 return secondaryStarsSvg(data.figure,data.slotCount,data.displayCount,before);
}
