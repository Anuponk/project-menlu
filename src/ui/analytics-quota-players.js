// #1164 · Analytics › Activité & Premium › Quotas Gratuit / Premium: limit blocks and
// shop openings per player and per Paris day (docs/ANALYTICS_1044.md §7). One table,
// two views counted apart, from one aggregate read (lumen_admin_quota_players). The
// server sends nicknames and counts only: no account identifier, e-mail or raw event.
// Rules: a day that is not covered is « — », never 0; the current Paris day is
// flagged; day and grand totals come from the server and cover every player, whatever
// the page shown.
import {createTranslator} from './i18n.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const int=value=>value===null||value===undefined||value===''||!Number.isInteger(Number(value))||Number(value)<0?null:Number(value);
const french=createTranslator({locale:'fr'}).t;
const KEYS='admin.activity.';
export const QUOTA_PLAYERS_PAGE=25;
export const QUOTA_PLAYERS_DEFAULTS=Object.freeze({view:'blocks',filter:'all',offset:0});
export const QUOTA_PLAYERS_FILTERS=Object.freeze({
 blocks:Object.freeze({all:'qpKindAll',new:'newQuests',replay:'replays'}),
 shop:Object.freeze({all:'qpOriginAll',quota_new:'originQuotaNew',quota_replay:'originQuotaReplay',locked_adventure:'originLocked',premium_feature:'originFeature',other:'qpOriginOther'})});
// A state the server accepts: unknown view or filter falls back, never a free value.
export function quotaPlayersState(state){
 const view=state?.view==='shop'?'shop':'blocks',filter=Object.hasOwn(QUOTA_PLAYERS_FILTERS[view],state?.filter)?state.filter:'all';
 const offset=int(state?.offset)??0;
 return {view,filter,offset:offset-offset%QUOTA_PLAYERS_PAGE};
}
export function quotaPlayersArgs(filters,state){
 const s=quotaPlayersState(state);
 return {p_days:filters.days,p_include_internal:!!filters.includeInternal,p_view:s.view,p_filter:s.filter,p_channel:s.view==='shop'?filters.channel:'all',p_offset:s.offset,p_limit:QUOTA_PLAYERS_PAGE};
}
export function buildQuotaPlayersModel(data){
 if(!data||!Array.isArray(data.columns)||!Array.isArray(data.rows))return {available:false};
 const columns=data.columns.map(c=>({day:String(c.day),covered:c.covered===true,current:c.current===true,total:c.covered===true?int(c.total):null}));
 const rows=data.rows.map(r=>({position:int(r.position),nickname:typeof r.nickname==='string'&&r.nickname.trim()?r.nickname.trim():null,total:int(r.total)??0,
  counts:columns.map((c,i)=>c.covered?int(r.counts?.[i])??0:null)}));
 const players=int(data.players)??rows.length,offset=int(data.offset)??0;
 return {available:true,view:data.view==='shop'?'shop':'blocks',columns,rows,players,total:int(data.total)??0,offset,more:data.more===true,
  covered:columns.some(c=>c.covered),eventsStart:data.eventsStart||null,from:rows.length?offset+1:0,to:offset+rows.length};
}
const dayLabel=day=>{const [,m,d]=String(day).split('-');return d&&m?d+'/'+m:String(day)};

export function renderQuotaPlayers(host,{data,state,filters={},loading=false,failed=false,onChange=()=>{},t=french,locale='fr'}={}){
 if(!host)return;
 const tr=(key,params)=>t(KEYS+key,params),s=quotaPlayersState(state),m=buildQuotaPlayersModel(data);
 const fmt=value=>value===null?'—':value.toLocaleString(locale==='en'?'en-GB':locale);
 const options=QUOTA_PLAYERS_FILTERS[s.view];
 const tools='<div class="act-players-tools"><div class="act-players-views" role="group" aria-label="'+esc(tr('qpViews'))+'">'
  +[['blocks','qpViewBlocks'],['shop','qpViewShop']].map(([view,key])=>'<button type="button" data-quota-view="'+view+'" aria-pressed="'+(s.view===view)+'">'+esc(tr(key))+'</button>').join('')+'</div>'
  +'<label>'+esc(tr(s.view==='shop'?'qpOrigin':'qpKind'))+' <select data-quota-filter>'+Object.entries(options).map(([k,v])=>'<option value="'+k+'"'+(s.filter===k?' selected':'')+'>'+esc(tr(v))+'</option>').join('')+'</select></label></div>';
 const head='<h4 id="actPlayersTitle">'+esc(tr('qpTitle'))+'</h4>'+tools+'<p class="analytics-contract">'+esc(tr(s.view==='shop'?'qpShopDef':'qpBlocksDef'))+'</p>';
 let body;
 if(loading)body='<p class="act-players-status" role="status">'+esc(tr('qpLoading'))+'</p>';
 else if(failed||!m.available||m.view!==s.view)body='<p class="analytics-unavailable" role="status">'+esc(tr('qpUnavailable'))+'</p>';
 else{
  const legend='<p class="act-players-legend">'+esc(tr('qpLegend',{start:m.eventsStart?dayLabel(m.eventsStart):'—',internal:tr(filters.includeInternal?'internalIncluded':'internalExcluded')}))+'</p>';
  if(!m.covered)body='<p class="act-players-status" role="status">'+esc(tr('qpNoCoverage'))+'</p>';
  else if(!m.players)body='<p class="act-players-status" role="status" data-quota-empty>'+esc(tr(s.view==='shop'?'qpEmptyShop':'qpEmptyBlocks'))+'</p>'+legend;
  else{
   const cls=c=>(c.current?' act-today':'')+(c.covered?'':' act-uncovered');
   const cell=(value,c)=>'<td class="'+cls(c).trim()+(value===0?' act-zero':'')+'"'+(c.covered?'':' title="'+esc(tr('notMeasured'))+'"')+'>'+(c.covered?fmt(value):'<span aria-label="'+esc(tr('notMeasured'))+'">—</span>')+'</td>';
   // Nickname on the left and total on the right stay in place; the days scroll between them.
   const table='<p class="act-players-summary" id="actPlayersSummary" data-quota-summary>'+esc(tr(s.view==='shop'?'qpCaptionShop':'qpCaptionBlocks',{total:fmt(m.total),players:fmt(m.players)}))+'</p>'
    +'<div class="analytics-table-wrap act-players-wrap" tabindex="0" role="region" aria-labelledby="actPlayersTitle" data-quota-scroll>'
    +'<table class="analytics-table act-players-table" aria-describedby="actPlayersSummary"><thead><tr>'
    +'<th scope="col" class="act-sticky">'+esc(tr('qpPlayer'))+'</th>'
    +m.columns.map(c=>'<th scope="col" class="'+cls(c).trim()+'"'+(c.current?' title="'+esc(tr('qpToday',{day:dayLabel(c.day)}))+'" aria-label="'+esc(tr('qpToday',{day:dayLabel(c.day)}))+'"':'')+'>'+esc(dayLabel(c.day))+(c.current?'*':'')+'</th>').join('')+'<th scope="col" class="act-total">'+esc(tr('qpTotal'))+'</th></tr></thead><tbody>'
    +m.rows.map(r=>'<tr><th scope="row" class="act-sticky"><small>'+esc(fmt(r.position))+'</small> '+(r.nickname?esc(r.nickname):'<i>'+esc(tr('qpNoNickname'))+'</i>')+'</th>'
     +r.counts.map((value,i)=>cell(value,m.columns[i])).join('')+'<td class="act-total">'+esc(fmt(r.total))+'</td></tr>').join('')
    +'</tbody><tfoot><tr><th scope="row" class="act-sticky">'+esc(tr('qpDayTotal'))+'</th>'+m.columns.map(c=>cell(c.total,c)).join('')+'<td class="act-total">'+esc(fmt(m.total))+'</td></tr></tfoot></table></div>';
   const paged=m.offset>0||m.more;
   const pages=paged?'<div class="act-players-pages"><button type="button" data-quota-page="-1"'+(m.offset>0?'':' disabled')+'>'+esc(tr('qpPrev'))+'</button><span role="status">'
    +esc(tr('qpRange',{from:fmt(m.from),to:fmt(m.to),count:fmt(m.players)}))+'</span><button type="button" data-quota-page="1"'+(m.more?'':' disabled')+'>'+esc(tr('qpNext'))+'</button></div>':'';
   body=table+pages+legend;
  }
 }
 host.innerHTML='<section class="act-players" data-quota-view-shown="'+s.view+'">'+head+body+'</section>';
 for(const button of host.querySelectorAll('[data-quota-view]'))button.onclick=()=>{if(button.dataset.quotaView!==s.view)onChange({view:button.dataset.quotaView,filter:'all',offset:0})};
 const select=host.querySelector('[data-quota-filter]');if(select)select.onchange=()=>onChange({view:s.view,filter:select.value,offset:0});
 for(const button of host.querySelectorAll('[data-quota-page]'))button.onclick=()=>onChange({...s,offset:Math.max(0,s.offset+Number(button.dataset.quotaPage)*QUOTA_PLAYERS_PAGE)});
}
