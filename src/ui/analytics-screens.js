// #1078 · Analytics › Acquisition & engagement › Écrans consultés
// (docs/ANALYTICS_1078.md). Presentation of one aggregate read
// (lumen_admin_screen_adoption): which screens signed-in players open, and from
// which screen. Rules: before the measurement started nothing is shown as 0; every
// rate names its denominator and its sample; « openers » opened Lumen, « players »
// started a quest, the two are never mixed; no account identifier is ever received.
import {createTranslator} from './i18n.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const int=value=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))||Number(value)<0?null:Math.round(Number(value));
const french=createTranslator({locale:'fr'}).t;
const KEYS='admin.activity.';
// Screen names are the navigation's own labels, so the cockpit says what the player sees.
export const SCREEN_KEYS=Object.freeze({play:'v2.navPlay',sky:'v2.navSky',constellation:KEYS+'svConstellation',challenges:'v2.compChallenges',rankings:'v2.compRankings',social:'v2.navSocial',account:'mySpace.title'});
export const SCREEN_ADOPTION_MAX_DAYS=90;
// The cockpit period (1, 7, 30 days or « history ») bounded to what the read accepts.
export const screenAdoptionDays=days=>Math.min(SCREEN_ADOPTION_MAX_DAYS,Math.max(1,int(days)??30));
export const share=(part,whole)=>{const a=int(part),b=int(whole);return a===null||!b?null:Math.round(a/b*1000)/10};

export function buildScreenAdoptionModel(data){
 if(!data||!Array.isArray(data.screens)||!Array.isArray(data.daily))return {available:false};
 const openers=int(data.openers)??0,daily=data.daily.map(d=>({day:String(d.day),covered:d.covered===true,current:d.current===true}));
 const known=row=>Object.hasOwn(SCREEN_KEYS,row);
 const screens=data.screens.filter(s=>known(s.screen)).map(s=>{const visitors=int(s.visitors)??0,views=int(s.views)??0;
  return {screen:s.screen,visitors,views,visitorDays:int(s.visitorDays)??0,share:share(visitors,openers),perVisitor:visitors?Math.round(views/visitors*10)/10:null}});
 const transitions=(Array.isArray(data.transitions)?data.transitions:[]).filter(x=>known(x.from)&&known(x.to))
  .map(x=>({from:x.from,to:x.to,views:int(x.views)??0,visitors:int(x.visitors)??0}));
 const covered=daily.filter(d=>d.covered).length;
 return {available:true,start:data.viewsStart||null,covered,days:daily.length,measured:covered>0,
  openers,players:int(data.players),playOnly:int(data.playOnly)??0,playOnlyShare:share(data.playOnly,openers),screens,transitions};
}

export function renderScreenAdoption(host,{data,includeInternal=false,loading=false,failed=false,onInternal=()=>{},t=french,locale='fr'}={}){
 if(!host)return;
 const tr=(key,params)=>t(KEYS+key,params),m=buildScreenAdoptionModel(data);
 const fmt=value=>value===null||value===undefined?'—':value.toLocaleString(locale==='en'?'en-GB':locale);
 const pct=value=>value===null?'—':fmt(value)+' %';
 const dayLabel=day=>{const [,mo,d]=String(day).split('-');return d&&mo?d+'/'+mo:String(day)};
 const kpi=(label,value,note='')=>'<div class="admin-kpi"><strong>'+esc(value)+'</strong><span>'+esc(label)+'</span>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>';
 const name=screen=>t(SCREEN_KEYS[screen]);
 const head='<h3 id="svTitle">'+esc(tr('svTitle'))+'</h3><label class="act-check"><input type="checkbox" data-screens-internal'+(includeInternal?' checked':'')+'> '+esc(tr('includeInternal'))+'</label>';
 let body;
 if(loading)body='<p class="act-players-status" role="status">'+esc(tr('svLoading'))+'</p>';
 else if(failed||!m.available)body='<p class="analytics-unavailable" role="status">'+esc(tr('svUnavailable'))+'</p>';
 else if(!m.measured)body='<p class="analytics-unavailable" role="status" data-screens-unmeasured>'+esc(tr('svNotMeasured'))+'</p>';
 else{
  const kpis='<div class="admin-kpis">'+kpi(tr('svOpeners'),fmt(m.openers),tr('svOpenersNote'))+kpi(tr('svPlayers'),fmt(m.players),tr('svPlayersNote'))
   +kpi(tr('svPlayOnly'),fmt(m.playOnly),m.openers?tr('svPlayOnlyNote',{share:pct(m.playOnlyShare),count:fmt(m.openers)}):'')+'</div>';
  const screens=m.screens.length?'<div class="analytics-table-wrap"><table class="analytics-table" data-screens-table><thead><tr>'
   +[tr('svScreen'),tr('svVisitors'),tr('svShare'),tr('svViews'),tr('svPerVisitor'),tr('svVisitorDays')].map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'
   +m.screens.map(s=>'<tr><th scope="row">'+esc(name(s.screen))+'</th><td>'+esc(fmt(s.visitors))+'</td><td>'+esc(pct(s.share))+'</td><td>'+esc(fmt(s.views))+'</td><td>'+esc(fmt(s.perVisitor))+'</td><td>'+esc(fmt(s.visitorDays))+'</td></tr>').join('')
   +'</tbody></table></div>':'<p class="act-players-status" role="status">'+esc(tr('svEmpty'))+'</p>';
  const transitions=m.transitions.length?'<h4>'+esc(tr('svTransitions'))+'</h4><div class="analytics-table-wrap"><table class="analytics-table" data-screens-transitions><thead><tr>'
   +[tr('svFromTo'),tr('svViews'),tr('svVisitors')].map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'
   +m.transitions.slice(0,12).map(x=>'<tr><th scope="row">'+esc(name(x.from))+' → '+esc(name(x.to))+'</th><td>'+esc(fmt(x.views))+'</td><td>'+esc(fmt(x.visitors))+'</td></tr>').join('')
   +'</tbody></table></div>':'';
  body=kpis+screens+transitions
   +'<p class="analytics-contract">'+esc(tr('svContract',{start:m.start?dayLabel(m.start):'—',covered:fmt(m.covered),days:fmt(m.days),internal:tr(includeInternal?'internalIncluded':'internalExcluded')}))+'</p>';
 }
 host.innerHTML='<section class="analytics-block act-screens" aria-labelledby="svTitle">'+head+body+'</section>';
 const box=host.querySelector('[data-screens-internal]');if(box)box.onchange=()=>onInternal(box.checked);
}
