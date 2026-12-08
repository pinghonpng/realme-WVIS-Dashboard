/* Calendar-day sales review. All three groupings use the same filtered transactions. */
function salesTrendDate(value){
 const text=String(value||'').trim();let m=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),y,mo,d;
 if(m){[,y,mo,d]=m.map(Number);}else if((m=text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))){mo=+m[1];d=+m[2];y=+m[3];}
 else {m=text.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);if(!m)return null;mo=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[1].slice(0,3).toLowerCase())+1;d=+m[2];y=+m[3];}
 const dt=new Date(Date.UTC(y,mo-1,d));return y>=1900&&mo>=1&&mo<=12&&dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d?dt.getTime()/86400000:null;
}
function salesTrendReport(all,month,filters=[],dates=null){
 const day=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
 const valid=all.filter(r=>r._date instanceof Date&&!isNaN(r._date));
 const [year,num]=month.split('-').map(Number),monthStart=Date.UTC(year,num-1,1)/86400000,monthEnd=Date.UTC(year,num,0)/86400000;
 const monthRows=valid.filter(r=>day(r._date)>=monthStart&&day(r._date)<=monthEnd);
 if(!dates&&!monthRows.length)return null;
 const start=dates?salesTrendDate(dates.start):monthStart,cutoff=dates?salesTrendDate(dates.end):monthRows.reduce((v,r)=>Math.max(v,day(r._date)),-Infinity);
 const priorStart=dates?salesTrendDate(dates.compareStart):Date.UTC(year,num-2,1)/86400000,priorEnd=dates?salesTrendDate(dates.compareEnd):Math.min(priorStart+cutoff-start,monthStart-1);
 if([start,cutoff,priorStart,priorEnd].some(v=>v===null)||start>cutoff||priorStart>priorEnd)return {error:'Enter valid start/end dates for both periods, with each end on or after its start.'};
 const elapsed=cutoff-start+1,startDate=new Date(start*86400000),endDate=new Date(cutoff*86400000);
 const projectable=startDate.getUTCDate()===1&&startDate.getUTCMonth()===endDate.getUTCMonth()&&startDate.getUTCFullYear()===endDate.getUTCFullYear();
 const daysInMonth=new Date(Date.UTC(endDate.getUTCFullYear(),endDate.getUTCMonth()+1,0)).getUTCDate();
 const min=valid.reduce((v,r)=>Math.min(v,day(r._date)),Infinity),max=valid.reduce((v,r)=>Math.max(v,day(r._date)),-Infinity);
 const sourceMonths=new Set(valid.map(r=>r._date.getFullYear()+'-'+r._date.getMonth()));
 const covered=(a,b)=>{if(min>a||max<b)return false;for(let d=a;d<=b;d++){const dt=new Date(d*86400000);if(!sourceMonths.has(dt.getUTCFullYear()+'-'+dt.getUTCMonth()))return false;}return true;};
 const periods=[[start,cutoff],[priorStart,priorEnd],[cutoff-14,cutoff],[cutoff-29,cutoff-15]];
 const days=Array.from({length:28},(_,i)=>cutoff-27+i),weeks=Array.from({length:4},(_,i)=>[cutoff-27+i*7,cutoff-21+i*7]);
 const scoped=valid.filter(r=>filters.every(([key,value])=>value==='ALL'||(Array.isArray(value)?value.includes(r[key]):value===r[key])));
 const aggregate=key=>{
  const groups=new Map(),blank=name=>({name,values:periods.map(()=>0),daily:days.map(()=>0),weekly:weeks.map(()=>0),prices:[],priceDate:-Infinity});
  for(const r of scoped){const d=day(r._date);if(d<Math.min(start,priorStart,cutoff-29)||d>Math.max(cutoff,priorEnd))continue;
   const name=r[key]||'Unclassified';if(!groups.has(name))groups.set(name,blank(name));const g=groups.get(name),q=Number(r._qty)||0;
   periods.forEach(([a,b],i)=>{if(d>=a&&d<=b)g.values[i]+=q;});
   if(d>=days[0]&&d<=cutoff)g.daily[d-days[0]]+=q;
   weeks.forEach(([a,b],i)=>{if(d>=a&&d<=b)g.weekly[i]+=q;});
   const raw=String(r['Sales Amount']??r.Amount??'').replace(/(?:PHP|₱|,|\s)/gi,''),price=raw!==''?Number(raw)/q:NaN;
   if(d<=cutoff&&q>0&&Number.isFinite(price)&&price>=0&&d>=g.priceDate){if(d>g.priceDate)g.prices=[];g.priceDate=d;g.prices.push(price);}
  }
  const rows=[...groups.values()].sort((a,b)=>b.values[0]-a.values[0]||a.name.localeCompare(b.name));
  const total=blank('TOTAL');rows.forEach(g=>['values','daily','weekly'].forEach(k=>g[k].forEach((v,i)=>total[k][i]+=v)));
  const finalize=g=>({...g,values:g.values.map((v,i)=>covered(...periods[i])?v:null),daily:g.daily.map((v,i)=>covered(days[i],days[i])?v:null),weekly:g.weekly.map((v,i)=>covered(...weeks[i])?v:null),projection:projectable&&covered(start,cutoff)?g.values[0]/elapsed*daysInMonth:null});
  return {rows:rows.map(finalize),total:finalize(total)};
 };
 return {month,start,cutoff,elapsed,projectable,periods,days,weeks,models:aggregate('_model'),series:aggregate('_series'),prices:aggregate('_priceRange')};
}
if(typeof module!=='undefined')module.exports={salesTrendReport,salesTrendDate};
if(typeof document!=='undefined')(()=>{
 const tab=document.createElement('button');tab.className='nav-item';tab.dataset.section='salesTrends';tab.textContent='Sales Trend Review';
 document.querySelector('[data-section="dealers"]').after(tab);
 const section=document.createElement('section');section.id='salesTrendsSection';section.className='dashboard-section';
 section.innerHTML='<article class="card trend-intro"><h2>Sales Trend Review</h2><div class="trend-date-controls">'+[['start','Sales start date'],['end','Sales end date'],['compareStart','Comparison start date'],['compareEnd','Comparison end date']].map(([id,name])=>'<label>'+name+'<input type="text" id="trend-date-'+id+'" placeholder="YYYY-MM-DD or M/D/YYYY" autocomplete="off"></label>').join('')+'<button type="button" class="secondary-btn" id="trend-reset-dates">Reset to selected month</button></div><p role="status" id="trend-period">Choose a month with uploaded sales.</p><p role="note" style="display:block!important">Paste dates as YYYY-MM-DD, M/D/YYYY or November 20, 2026. These four dates control this tab independently of Month; other universal filters apply to every table. Daily averages use 15 calendar days (including zero-sales days). EOM is available only for a period starting on day 1 and ending in the same month: units ÷ selected calendar days × days in month; this is a projection, not a target. Weekly IR compares Week 4 with Week 3. — means source coverage is unavailable; New means zero prior sales.</p></article>'+[['models','Model sales'],['series','Series sales'],['prices','Price-range sales']].map(([key,title])=>'<article class="card table-card"><div class="card-head"><h2>'+title+'</h2></div><div class="table-wrap"><table data-mobile-actual="true" class="trend-table model-history-table" id="trend-'+key+'"><thead></thead><tbody></tbody><tfoot></tfoot></table></div></article>').join('');
 $('dealersSection').after(section);
 const style=document.createElement('style');style.textContent=`#salesTrendsSection{min-width:0}.trend-date-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:end}.trend-date-controls label{font-size:12px;font-weight:600;flex:1 1 180px}.trend-date-controls input{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--text)}.trend-intro{padding:20px;margin-bottom:18px}#salesTrendsSection .trend-intro p{display:block!important;font-size:12px;color:var(--muted);line-height:1.6}.trend-table{width:max-content!important;min-width:100%;table-layout:auto!important}.trend-table :is(th,td){min-width:64px;padding:10px 8px;white-space:nowrap!important;font-variant-numeric:tabular-nums}.trend-table th{white-space:normal!important;max-width:140px}.trend-table thead tr:first-child th{background:#ffcd00!important;color:#161616}.trend-table :is(th,td):first-child{position:sticky;left:0;min-width:230px;max-width:300px;white-space:normal!important;text-align:left;background:var(--card,#fff);z-index:1}.trend-table thead :is(th,td):first-child{z-index:2}.trend-table tfoot :is(th,td){background:#ffcd00!important;color:#161616;font-weight:700}.trend-table .trend-boundary{border-left:3px solid #9ca3af}.trend-table small{display:block;font-size:10px}.trend-table td{font-size:12px}#salesTrendsSection .table-wrap{overflow:auto;max-height:650px}#salesTrendsSection .table-card{margin-bottom:18px}@media(max-width:640px){.trend-table :is(th,td):first-child{min-width:150px;max-width:170px}}`;
 document.head.append(style);
 const label=d=>new Date(d*86400000).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}),range=p=>label(p[0])+'–'+label(p[1]);
 const cell=(v,dec=0,cls='')=>'<td class="'+cls+'" data-sort-value="'+(v??'')+'">'+(v===null?'—':fmt(v,dec))+'</td>';
 const dateIds=['start','end','compareStart','compareEnd'];let datesInitialized=false;
 const iso=d=>new Date(d*86400000).toISOString().slice(0,10);
 function setDates(report){if(!report||report.error)return;[report.periods[0][0],report.periods[0][1],report.periods[1][0],report.periods[1][1]].forEach((d,i)=>{$('trend-date-'+dateIds[i]).value=iso(d);});datesInitialized=true;}
 function clearTables(message){$('trend-period').textContent=message;section.querySelectorAll('tbody').forEach(b=>b.innerHTML=emptyRow(1));section.querySelectorAll('thead,tfoot').forEach(b=>b.innerHTML='');}
 function draw(){
  const month=selected('monthFilter');if(!/^\d{4}-\d{2}$/.test(month))return;
  const filters=[['_area','areaFilter'],['_asm','asmFilter'],['_customer','customerFilter'],['_channel','channelFilter'],['_productType','productTypeFilter'],['_model','modelFilter'],['_series','seriesFilter'],['_priceRange','priceRangeFilter']].map(([k,id])=>[k,selected(id)]);
  const all=salesEnriched();if(!datesInitialized)setDates(salesTrendReport(all,month,filters));
  const dates=datesInitialized?Object.fromEntries(dateIds.map(id=>[id,$('trend-date-'+id).value])):null;
  const report=salesTrendReport(all,month,filters,dates);
  if(!report||report.error){clearTables(report?.error||'No sales source available for the selected month.');return;}
  const fullRange=p=>iso(p[0])+' to '+iso(p[1]);
  $('trend-period').textContent='Sales: '+fullRange(report.periods[0])+' ('+report.elapsed+' days) vs '+fullRange(report.periods[1])+' ('+(report.periods[1][1]-report.periods[1][0]+1)+' days). Daily sales: '+fullRange([report.days[0],report.cutoff])+'. '+(report.elapsed!==report.periods[1][1]-report.periods[1][0]+1?'Different period lengths: unit IR is not adjusted for the number of days. ':'')+'All three totals use the same filtered sales. Latest SRP is the latest recorded sale price, not a price-list guarantee.';
  for(const [key,title] of [['models','Model'],['series','Series'],['prices','Price range']]){
   const table=$('trend-'+key),data=report[key],labels=[title,key==='models'?'Latest SRP':'Market share',range(report.periods[0])+' units',range(report.periods[1])+' units','Period IR','EOM projection',range(report.periods[2])+' / day',range(report.periods[3])+' / day','Daily average IR',...report.days.map(label),...report.weeks.map((p,i)=>'Week '+(i+1)+' · '+range(p)),'W4 vs W3 IR'];
   table.tHead.innerHTML='<tr><th colspan="6">Selected period comparison</th><th colspan="3">Daily average · 15 days</th><th colspan="28">Daily sales · units</th><th colspan="5">Weekly sales · units</th></tr><tr>'+labels.map((v,i)=>'<th scope="col" data-sort-column="'+i+'">'+escapeHtml(v)+'</th>').join('')+'</tr>';
   function row(g,total=false){const [current,previous,recent,prior]=g.values,prices=g.prices;let second;
    if(key==='models')second='<td>'+(total?'—':prices.length?php(Math.min(...prices))+(Math.max(...prices)!==Math.min(...prices)?'–'+php(Math.max(...prices)):''):'—')+'</td>';
    else second=cell(data.total.values[0]>0?current/data.total.values[0]*100:null,2).replace('</td>',data.total.values[0]>0?'%</td>':'</td>');
    return '<tr><'+(total?'th':'td')+'>'+escapeHtml(g.name)+'</'+(total?'th':'td')+'>'+second+cell(current)+cell(previous)+modelRateCell(current,previous)+cell(g.projection,0)+cell(recent===null?null:recent/15,2,'trend-boundary')+cell(prior===null?null:prior/15,2)+modelRateCell(recent,prior)+g.daily.map((v,i)=>cell(v,0,i===0?'trend-boundary':'')).join('')+g.weekly.map((v,i)=>cell(v,0,i===0?'trend-boundary':'')).join('')+modelRateCell(g.weekly[3],g.weekly[2])+'</tr>';
   }
   table.tBodies[0].innerHTML=data.rows.map(g=>row(g)).join('')||emptyRow(labels.length);table.tFoot.innerHTML=row(data.total,true);
  }
 }
 dateIds.forEach(id=>{const input=$('trend-date-'+id);input.addEventListener('input',()=>{datesInitialized=true;draw();});input.addEventListener('change',()=>{datesInitialized=true;draw();});});
 $('trend-reset-dates').addEventListener('click',()=>{datesInitialized=false;draw();});
 const before=render;render=()=>{before();draw();};
})();
