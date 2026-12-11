// #1212: offline builder of the display selection of LUMEN V2 for the Real Sky.
// Nineteen constellations take a figure validated by the owner; the 69 others, and the
// Western atlas itself (stellarium-western-figures.json), are left untouched.
//   node scripts/build-v2-validated-figures.mjs --write   regenerates the runtime file
//   node scripts/build-v2-validated-figures.mjs --check   the runtime file equals its sources
// Never connects: sources and Hipparcos II coordinates are the fixtures beside this script.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {projectAstronomicalFigure} from '../src/ui/astronomical-projection.js';

const read=relative=>JSON.parse(fs.readFileSync(new URL(relative,import.meta.url),'utf8'));
const OUTPUT=new URL('../src/data/astronomy/v2-validated-figures.json',import.meta.url);
export function validatedFigureInputs(){
 return {
  selection:read('./fixtures/astronomy/v2-validated-lines.json'),
  atlas:read('../src/data/astronomy/stellarium-western-figures.json'),
  coordinates:{...read('./fixtures/astronomy/hipparcos-line-coordinates.json'),...read('./fixtures/astronomy/hipparcos-v2-validated-coordinates.json').stars}
 };
}
// Order in which a figure lights its stars when none is given: first appearance in its
// segments (the rule of astronomicalIllumination).
export function illuminationOrder(figure){
 const ordered=[],seen=new Set();
 for(const pair of figure.edges)for(const i of pair)if(!seen.has(i)){seen.add(i);ordered.push(i)}
 for(let i=0;i<figure.count;i++)if(!seen.has(i))ordered.push(i);
 return ordered;
}
export function buildValidatedFigures({selection,atlas,coordinates}){
 const figures={},seen=new Set();
 for(const entry of selection.constellations){
  const {iau,source,lines}=entry,previous=atlas.figures[iau];
  if(!previous||seen.has(iau))throw Error('Unknown or repeated constellation '+iau);
  if(!selection.sources[source])throw Error('Unknown source for '+iau);
  seen.add(iau);
  if(!Array.isArray(lines)||!lines.length||lines.some(l=>!Array.isArray(l)||l.length!==2||l.some(v=>!Number.isInteger(v)||v<=0)||l[0]===l[1]))
   throw Error('Invalid validated segment in '+iau);
  const pairs=new Set(lines.map(([a,b])=>a<b?a+'-'+b:b+'-'+a));
  if(pairs.size!==lines.length)throw Error('Repeated segment in '+iau);
  const validated=[...new Set(lines.flat().map(String))];
  for(const hip of validated){
   const c=coordinates[hip];
   // A star without a Hipparcos II position is never drawn: no fictitious star.
   if(!c||!Number.isFinite(c.raDeg)||!Number.isFinite(c.decDeg))throw Error('No Hipparcos II position for HIP '+hip+' ('+iau+')');
  }
  // Stars already in the figure come first, in the order they were lit until now; the
  // added stars follow in the order of the validated segments. A returning player thus
  // finds the stars they knew, and the lit set only ever grows.
  const kept=illuminationOrder(previous).map(i=>previous.hipIds[i]).filter(hip=>validated.includes(hip));
  const hipIds=[...kept,...validated.filter(hip=>!kept.includes(hip))];
  const shape=projectAstronomicalFigure({stars:hipIds.map(hip=>({id:hip,raDeg:coordinates[hip].raDeg,decDeg:coordinates[hip].decDeg})),lines});
  if(shape.count!==hipIds.length||shape.edges.length!==lines.length)throw Error('Projection lost a star or a segment in '+iau);
  figures[iau]={iau,source,hipIds,...shape,order:hipIds.map((_,i)=>i)};
 }
 return {
  schema:'lumen-v2-validated-figures-v1',
  issue:selection.issue,
  validatedOn:selection.validatedOn,
  license:'CC BY-SA 4.0',
  sources:Object.fromEntries(Object.entries(selection.sources).map(([id,s])=>[id,{label:s.label,license:s.license}])),
  figures
 };
}
const text=catalogue=>JSON.stringify(catalogue)+'\n';
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const built=buildValidatedFigures(validatedFigureInputs());
 if(process.argv.includes('--write')){fs.writeFileSync(OUTPUT,text(built));console.log('Validated figures written: '+Object.keys(built.figures).length)}
 else if(process.argv.includes('--check')){
  if(!isDeepStrictEqual(JSON.parse(fs.readFileSync(OUTPUT,'utf8')),built))throw Error('v2-validated-figures.json differs from its sources; run --write');
  console.log('Validated figures match their sources: '+Object.keys(built.figures).length);
 }else console.log(JSON.stringify(Object.values(built.figures).map(f=>[f.iau,f.count,f.edges.length])));
}
