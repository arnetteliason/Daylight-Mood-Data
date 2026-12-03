import {TYPES, MOODS, TAGS, dayKey, localInput, daysBack, average, durationHours, validateEntry, validateBackup, mergeEntries, dailyValues, csvCell} from './model.mjs';

const $ = selector => document.querySelector(selector);
const KEY='daylight.journal.v1', PREF='daylight.preferences.v1';
const icons={
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  chart:'<path d="M4 3v17h17M8 14l4-5 4 3 5-7"/>',
  book:'<path d="M12 6c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v15"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="3" fill="currentColor" stroke="none"/>',
  shield:'<path d="M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  mood:'<circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M8 9h.01M16 9h.01"/>',
  sleep:'<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
  medication:'<path d="m9 15 6-6m-9 9a5 5 0 0 1 0-7l5-5a5 5 0 0 1 7 7l-5 5a5 5 0 0 1-7 0Z"/>',
  food:'<path d="M5 3v6m3-6v6m3-6v6M5 7h6v3a3 3 0 0 1-6 0Zm3 6v8M19 3c-4 3-4 8 0 9v9m0-18v9"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  edit:'<path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-5-5L4 14Z"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.mood}</svg>`;
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names = {mood:'Mood',sleep:'Sleep',medication:'Medication',food:'Food & drinks'};
let entries=[], prefs={name:'',sleepGoal:8}, storageIssue='', page='today', range=7, editId=null, pendingDelete=null, toastTimer, lastFocus;
let filters={search:'',type:'all',date:''};
try {
  const raw=localStorage.getItem(KEY);
  if(raw) entries=validateBackup(JSON.parse(raw));
  const saved=JSON.parse(localStorage.getItem(PREF)||'{}');
  if(typeof saved.name==='string') prefs.name=saved.name.slice(0,40);
  if(Number(saved.sleepGoal)>=1 && Number(saved.sleepGoal)<=16) prefs.sleepGoal=Number(saved.sleepGoal);
} catch(e) { storageIssue='Your saved journal could not be read. Existing data has been left untouched. Download a raw backup in Your space before making changes.'; }

function hydrateIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}
function backup(data=entries){return {app:'daylight',version:1,exportedAt:new Date().toISOString(),entries:data};}
function persist(next){
  if(storageIssue) throw Error(storageIssue);
  const sorted=[...next].sort((a,b)=>new Date(b.at)-new Date(a.at));
  try{localStorage.setItem(KEY,JSON.stringify(backup(sorted)));}catch(e){throw Error('Could not save. Your browser may have blocked storage or run out of space. Export your journal before continuing.');}
  entries=sorted;
}
function notify(message,action){
  clearTimeout(toastTimer); const toast=$('#toast');toast.replaceChildren();
  const label=document.createElement('span');label.textContent=message;toast.append(label);
  if(action){const b=document.createElement('button');b.textContent=action.label;b.onclick=()=>{action.run();toast.classList.remove('visible');};toast.append(b);}
  toast.classList.add('visible');toastTimer=setTimeout(()=>toast.classList.remove('visible'),action?15000:6500);
}
function friendlyDate(value,opts={}){return new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',...opts});}
function time(value){return new Date(value).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});}
function hoursText(h){if(h===null)return '—'; const mins=Math.round(h*60);return `${Math.floor(mins/60)}h${mins%60?' '+mins%60+'m':''}`;}
function dateLabel(day){return friendlyDate(day+'T12:00:00',{weekday:'long',year:'numeric'});}
function datePill(){return `<span class="date-pill">${icon('calendar')}${friendlyDate(new Date(),{weekday:'short'})}</span>`;}
function head(title,subtitle,action=''){return `<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>${action||datePill()}</div>`;}
function empty(title,description,i='book'){return `<div class="empty">${icon(i)}<strong>${title}</strong><p>${description}</p></div>`;}
function rangeControl(){return `<div class="range" aria-label="Chart date range">${[7,30,90].map(n=>`<button data-range="${n}" class="${range===n?'selected':''}" aria-pressed="${range===n}">${n}d</button>`).join('')}</div>`;}
function face(level){return `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="18" r="14"/><circle cx="13" cy="15" r=".9" fill="currentColor"/><circle cx="23" cy="15" r=".9" fill="currentColor"/>${level<3?`<path d="M12 ${level===1?26:24}Q18 ${level===1?17:20} 24 ${level===1?26:24}"/>`:level===3?'<path d="M12 23h12"/>':`<path d="M12 21Q18 ${level===5?32:28} 24 21"/>`}</svg>`;}
function chart(kind='mood'){
  const days=daysBack(range),sleep=kind==='sleep';
  const vals=dailyValues(entries,days,sleep?'sleep':'mood',sleep?'hours':'mood');
  const energy=sleep?[]:dailyValues(entries,days,'mood','energy');
  const width=500,height=170,left=35,right=10,top=12,bottom=20,max=sleep?Math.max(12,...vals.filter(v=>v!==null),prefs.sleepGoal):5,min=sleep?0:1;
  const x=i=>left+i*(width-left-right)/Math.max(days.length-1,1), y=v=>height-bottom-(v-min)/(max-min)*(height-top-bottom);
  const ticks=sleep?[0,4,8,12].filter(n=>n<=max):[1,2,3,4,5];
  let svg=ticks.map(v=>`<line x1="${left}" x2="${width-right}" y1="${y(v)}" y2="${y(v)}" stroke="#efedf5" stroke-dasharray="3 5"/><text x="16" y="${y(v)+4}" text-anchor="middle" class="chart-axis">${v}${sleep?'h':''}</text>`).join('');
  const series=(values,color)=>{
    let previous=null,path='';
    values.forEach((v,i)=>{if(v===null){previous=null;return;}path+=`${previous===null?'M':'L'}${x(i).toFixed(2)},${y(v).toFixed(2)} `;previous=i;});
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`+values.map((v,i)=>v===null?'':`<circle cx="${x(i)}" cy="${y(v)}" r="3.3" fill="${color}" stroke="white" stroke-width="1.5"><title>${friendlyDate(days[i]+'T12:00:00')}: ${sleep?hoursText(v):v.toFixed(1)+'/5'}</title></circle>`).join('');
  };
  if(sleep)svg+=`<line x1="${left}" x2="${width-right}" y1="${y(prefs.sleepGoal)}" y2="${y(prefs.sleepGoal)}" stroke="#b9c9df" stroke-dasharray="5 5"/>`;
  svg+=series(vals,sleep?'#7c96bd':'#8a77c6');if(!sleep)svg+=series(energy,'#cfad77');
  const hasData=vals.some(v=>v!==null);
  return `<div class="chart-wrap"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${sleep?'Average sleep duration':'Average mood and energy'} per day, last ${range} days. ${hasData?'Points represent days with entries; gaps indicate days without entries.':'No entries in this period.'}">${svg}</svg>${!hasData?`<div class="chart-empty">${sleep?'Your sleep story starts with one night.':'Your patterns will take shape here.'}<br>Log ${sleep?'your sleep':'a mood check-in'} to get started.</div>`:''}</div><div class="chart-labels">${[days[0],days[Math.floor(days.length/2)],days.at(-1)].map(d=>`<span>${friendlyDate(d+'T12:00:00')}</span>`).join('')}</div><div class="legend">${sleep?`<span><i style="background:#7c96bd"></i> Sleep hours</span><span>Dashed line: ${prefs.sleepGoal}h goal</span>`:'<span><i></i> Mood</span><span><i class="energy-dot"></i> Energy</span>'}</div>`;
}
function summary(){
  const days=daysBack(range), relevant=entries.filter(e=>days.includes(dayKey(e.at))),moods=relevant.filter(e=>e.type==='mood'),sleep=relevant.filter(e=>e.type==='sleep');
  const moodMean=average(dailyValues(relevant,days,'mood','mood').filter(v=>v!==null));
  const sleepMean=average(dailyValues(relevant,days,'sleep','hours').filter(v=>v!==null));
  return `<div class="summary-strip"><div class="stat"><small>Average mood</small><strong>${moodMean===null?'—':moodMean.toFixed(1)}<span>/ 5</span></strong></div><div class="stat"><small>Average sleep</small><strong>${hoursText(sleepMean)}</strong></div><div class="stat"><small>Days checked in</small><strong>${new Set(moods.map(e=>dayKey(e.at))).size}<span>/ ${range}</span></strong></div></div>`;
}
function calendar(){
  return `<div class="day-grid">${daysBack(28).map(d=>{const avg=average(entries.filter(e=>e.type==='mood'&&dayKey(e.at)===d).map(e=>e.mood));const val=avg===null?0:Math.round(avg);return `<div class="day-cell ${val?'mood-'+val:''} ${d===dayKey()?'is-today':''}" title="${dateLabel(d)} · ${val?MOODS[val-1]+' (daily average)':'No mood entry'}">${Number(d.slice(-2))}</div>`;}).join('')}</div><div class="calendar-note">Past 28 days<span class="mini-scale" aria-label="Mood color scale: very low through very good">${MOODS.map((m,i)=>`<i class="mood-${i+1}" title="${m}"></i>`).join('')}</span></div>`;
}
function describe(e){
  if(e.type==='mood')return {title:`${MOODS[e.mood-1]} · ${e.mood}/5`,detail:`Energy ${e.energy}/5${e.tags.length?' · '+e.tags.join(', '):''}`};
  if(e.type==='sleep')return {title:`${hoursText(durationHours(e.start,e.end))} of sleep`,detail:`${time(e.start)} – ${time(e.end)} · Quality ${e.quality}/5`};
  if(e.type==='medication')return {title:`${e.name} · ${e.dose}`,detail:e.status};
  return {title:e.meal,detail:`${e.food}${e.caffeine?' · '+e.caffeine+' mg caffeine':''}`};
}
function entryHTML(e){const d=describe(e);return `<article class="entry"><div class="icon-tile ${e.type}">${icon(e.type)}</div><div class="entry-body"><h3>${esc(d.title)}</h3><p>${esc(d.detail)}</p>${e.notes?`<p>${esc(e.notes)}</p>`:''}<time datetime="${esc(e.at)}">${time(e.at)}</time></div><div class="entry-actions"><button class="icon-button" data-edit="${esc(e.id)}" aria-label="Edit ${esc(names[e.type])} entry">${icon('edit')}</button><button class="icon-button" data-remove="${esc(e.id)}" aria-label="Remove ${esc(names[e.type])} entry">${icon('trash')}</button></div></article>`;}
const heroArt=`<svg class="hero-art" viewBox="0 0 250 230" fill="none" aria-hidden="true"><circle cx="156" cy="96" r="58" fill="#e2d9f1"/><circle cx="156" cy="96" r="38" fill="#f7d9ad"/><path d="M156 27V16m48 30 9-9m-8 59h13m-62 69v12M108 47l-9-9m-8 58H79" stroke="#c4b6da" stroke-width="2" stroke-linecap="round"/><path d="M20 230c5-56 59-118 105-78 40 35 82-40 125-19v97" fill="#c7b9e0"/><path d="M54 230c28-62 77-51 113-40 37 12 51-30 83-25v65" fill="#b3a0d2"/><path d="M160 230c11-42 28-58 56-57" stroke="#f0e9fa" stroke-width="2"/><path d="M197 189c-27 0-29-19-29-19 18-1 27 7 29 19Zm-13 17c25 0 32-18 32-18-18-2-28 5-32 18Z" fill="#e8ddf3"/><circle cx="62" cy="117" r="3" fill="#c7b5df"/><circle cx="226" cy="63" r="3" fill="#c7b5df"/></svg>`;
function todayPage(){
  const todayEntries=entries.filter(e=>dayKey(e.at)===dayKey());
  const hints={mood:'Notice how you’re feeling',sleep:'Rest is part of the picture',medication:'Record a dose and time',food:'What’s fueling your day?'};
  const greeting=new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening';
  const mood=todayEntries.find(e=>e.type==='mood');
  return head(`${greeting}${prefs.name?', '+esc(prefs.name):''}.`,'A moment for yourself. A clearer picture over time.')+
  `<section class="hero"><div class="hero-copy"><span class="eyebrow">A LITTLE SPACE TO CHECK IN</span><h2>${mood?'Every check-in tells a little more.':'How are you feeling today?'}</h2><p>No perfect days needed. Just a little honesty,<br>and a minute to notice how you’re doing.</p><button class="button primary" data-add="mood">${icon('plus')}${mood?'Add a check-in':'Check in with yourself'}</button></div>${heroArt}</section>
  <section aria-labelledby="quick-title"><div class="section-head"><h2 id="quick-title">Your daily essentials</h2><span>Make room for the little things</span></div><div class="quick-grid">${TYPES.map(type=>{const logged=todayEntries.filter(e=>e.type===type);let detail=hints[type];if(logged.length){if(type==='mood')detail=MOODS[logged[0].mood-1]+' · Energy '+logged[0].energy+'/5';else if(type==='sleep')detail=hoursText(logged.reduce((sum,e)=>sum+durationHours(e.start,e.end),0))+' logged today';else detail=logged.length+' '+(type==='medication'?'dose':'entry')+(logged.length===1?'':'s')+' recorded';}return `<button class="quick-card" data-add="${type}"><span class="plus" aria-hidden="true">+</span><span class="icon-tile ${type}">${icon(type)}</span><strong>${names[type]}</strong><small>${esc(detail)}</small></button>`;}).join('')}</div></section>
  <div class="dashboard-grid"><div><section class="panel"><div class="section-head"><div><h2>Your rhythm</h2><p class="panel-subtitle">Mood and energy, one day at a time</p></div>${rangeControl()}</div>${chart()}${summary()}</section><section class="panel"><div class="section-head"><h2>Today’s journal</h2><span>${todayEntries.length} ${todayEntries.length===1?'entry':'entries'}</span></div>${todayEntries.length?`<div class="timeline">${todayEntries.map(entryHTML).join('')}</div>`:empty('A fresh page for today','Add your first check-in, meal, medication, or night of sleep.','book')}</section></div><div class="right-stack"><section class="panel"><div class="section-head"><div><h2>A month of moments</h2><p class="panel-subtitle">Your daily mood at a glance</p></div></div>${calendar()}</section><section class="panel"><span class="eyebrow">ONE DAY AT A TIME</span><h2>Notice. Record. Reflect.</h2><p class="small-note" style="margin-top:12px">You don’t have to figure everything out today. Start with what you notice, and let the picture build.</p><a href="#trends" class="button quiet">Explore your trends</a></section></div></div>`;
}
function trendsPage(){
  const days=daysBack(range),relevant=entries.filter(e=>days.includes(dayKey(e.at))),moods=relevant.filter(e=>e.type==='mood'),meds=relevant.filter(e=>e.type==='medication'),sleep=relevant.filter(e=>e.type==='sleep'),food=relevant.filter(e=>e.type==='food');
  const m=average(dailyValues(relevant,days,'mood','mood').filter(v=>v!==null)),s=average(dailyValues(relevant,days,'sleep','hours').filter(v=>v!==null));
  const daysCount=new Set(relevant.map(e=>dayKey(e.at))).size;
  const tags=TAGS.map(t=>[t,moods.filter(e=>e.tags.includes(t)).length]).filter(([,n])=>n).sort((a,b)=>b[1]-a[1]);
  return head('Find your rhythm.','Look for patterns, with a little curiosity.',rangeControl())+
  `<div class="metric-grid">${[['Average mood',m===null?'—':m.toFixed(1)+' <small>/ 5</small>',`${moods.length} check-ins`],['Average sleep',hoursText(s),`${sleep.length} sleep entries`],['Medication logs',String(meds.filter(e=>e.status==='Taken').length),`${meds.filter(e=>e.status==='Skipped').length} skipped doses recorded`],['Days recorded',`${daysCount} <small>/ ${range}</small>`,`${relevant.length} total entries`]].map(([label,value,note])=>`<div class="panel"><h3>${label}</h3><div class="metric-number">${value}</div><span class="panel-subtitle">${note}</span></div>`).join('')}</div>
  <div class="trend-grid"><section class="panel"><h2>Mood & energy</h2><p class="panel-subtitle">Daily averages · scale of 1 to 5</p>${chart()}</section><section class="panel"><h2>Sleep duration</h2><p class="panel-subtitle">Average per sleep entry, grouped by wake-up day</p>${chart('sleep')}</section><section class="panel"><h2>What you’ve been noticing</h2><p class="panel-subtitle">Feelings tagged in your check-ins</p>${tags.length?`<div style="margin-top:20px;display:grid;gap:15px">${tags.map(([t,n])=>`<div style="display:flex;align-items:center;gap:12px;font-size:.8rem"><span style="width:85px">${esc(t)}</span><div style="flex:1;height:8px;background:#f3eff9;border-radius:5px"><div style="width:${n/moods.length*100}%;height:100%;background:#ac9bd3;border-radius:5px"></div></div><span class="muted">${n}</span></div>`).join('')}</div>`:empty('Put a name to the feeling','Optional feeling tags make it easier to reflect on your check-ins.','mood')}</section><section class="panel"><h2>Food & caffeine</h2><p class="panel-subtitle">A small part of your daily context</p><div class="summary-strip"><div class="stat"><small>Meals & drinks</small><strong>${food.length}</strong></div><div class="stat"><small>Caffeine recorded</small><strong>${food.reduce((n,e)=>n+e.caffeine,0)}<span>mg</span></strong></div></div><p class="small-note" style="margin-top:20px">These totals reflect only what you’ve logged. Add caffeine with drinks or meals to keep a record alongside your sleep and mood.</p></section></div><div class="trend-insight">Patterns are a starting point for reflection, not a diagnosis. This journal does not determine causes or recommend medication changes. You can export your entries to discuss with a clinician.</div>`;
}
function historyPage(){return head('Your story, so far.','All your moments, in one place.',`<button class="button primary" data-add="mood">${icon('plus')}Add entry</button>`)+`<section class="panel"><div class="filterbar"><input type="search" id="history-search" placeholder="Search notes, medications, meals…" aria-label="Search entries" value="${esc(filters.search)}"><select id="history-type" aria-label="Filter by category"><option value="all">All categories</option>${TYPES.map(t=>`<option value="${t}" ${filters.type===t?'selected':''}>${names[t]}</option>`).join('')}</select><input type="date" id="history-date" aria-label="Filter by date" value="${esc(filters.date)}"><button class="button secondary" id="clear-filters">Clear</button></div><div id="history-results"></div></section>`;}
function updateHistory(){
  const filtered=entries.filter(e=>{
    const d=describe(e);return (filters.type==='all'||e.type===filters.type)&&(!filters.date||dayKey(e.at)===filters.date)&&`${d.title} ${d.detail} ${e.notes}`.toLowerCase().includes(filters.search.toLowerCase());
  });
  let html='',prev='';for(const e of filtered){const d=dayKey(e.at);if(d!==prev){html+=`<h3 class="history-date">${dateLabel(d)}</h3>`;prev=d;}html+=entryHTML(e);}
  $('#history-results').innerHTML=html||empty(entries.length?'No matching entries':'Your journal is ready',entries.length?'Try another search or clear your filters.':'Your check-ins will appear here, organized by date.');
}
function settingsPage(){return head('A space that’s yours.','Make yourself at home. Keep your journal in your hands.')+`<div class="settings-grid"><div><section class="panel"><h2>The little details</h2><form id="preferences-form"><label class="label-block"><span>What should we call you?</span><input name="name" autocomplete="given-name" maxlength="40" placeholder="Your first name" value="${esc(prefs.name)}"></label><label class="label-block"><span>Personal sleep goal (hours)</span><input name="sleepGoal" type="number" min="1" max="16" step="0.5" value="${prefs.sleepGoal}" required></label><p>This adds a reference line to your sleep chart. Set a goal that makes sense for you.</p><button class="button primary" type="submit">Save preferences</button></form></section><section class="panel"><h2>Back up your journal</h2><p>Entries are saved in this browser on this device. They aren’t automatically synced. Download a JSON backup to restore on another device, or a CSV to review or share.</p><div class="settings-actions"><button class="button secondary" id="export-json">${icon('download')}Download backup</button><button class="button secondary" id="export-csv">${icon('download')}Export CSV</button></div><h3>Bring your journal with you</h3><p>Restore a Daylight JSON backup. Existing entries are kept; the most recently edited version wins when an entry appears in both journals.</p><button class="button secondary" id="restore-backup">${icon('upload')}Restore backup</button>${storageIssue?'<p><button class="button secondary" id="raw-backup">Download unreadable data</button></p>':''}<p class="small-note" id="backup-info">${entries.length} entries on this device.</p></section></div><div><section class="panel"><span class="eyebrow">YOUR INFORMATION, YOURS</span><h2>A note on privacy</h2><p>Your health entries stay in this browser’s local storage. Daylight has no analytics, tracking scripts, or cloud database.</p><ul><li>The app link opens a blank journal on a new device.</li><li>Anyone using this browser profile can open your journal.</li><li>Clearing site data or using private browsing can remove entries.</li><li>Downloaded backups contain your health information. Keep them somewhere private.</li></ul><p class="install-note"><strong>Keep it close on iPhone</strong><br>Open the Netlify link in Safari, tap Share, then Add to Home Screen. Use the same place to open your journal each time, and make regular backups.</p></section><div class="notice"><p>Daylight is a personal journal. It doesn’t diagnose conditions, monitor emergencies, or give medication advice.</p></div></div></div>`;}
function render(){
  page=['today','trends','history','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'today';
  document.querySelectorAll('[data-page]').forEach(a=>{a.classList.toggle('active',a.dataset.page===page);if(a.dataset.page===page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  $('#breadcrumb').textContent={today:'Your daily overview',trends:'Patterns & perspective',history:'Your journal history',settings:'Preferences & backups'}[page];
  $('#main').innerHTML=(storageIssue?`<div class="storage-warning" role="alert">${esc(storageIssue)}</div>`:'')+({today:todayPage,trends:trendsPage,history:historyPage,settings:settingsPage}[page])();
  $('#profile-button').textContent=prefs.name?prefs.name[0].toUpperCase():'Y';
  if(page==='history')updateHistory();
  if(page==='settings')$('#preferences-form').addEventListener('submit',e=>{e.preventDefault();const form=new FormData(e.target),next={name:String(form.get('name')).trim(),sleepGoal:Number(form.get('sleepGoal'))};try{localStorage.setItem(PREF,JSON.stringify(next));prefs=next;render();notify('Your space, updated.');}catch{notify('Preferences could not be saved in this browser.');}});
}

function field(label,name,type,value,extra=''){return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;}
function openEntry(type,id=null){
  lastFocus=document.activeElement;editId=id;const e=id?entries.find(x=>x.id===id):null;const now=new Date();
  const titles={mood:'How are you feeling?',sleep:'How did you sleep?',medication:'Make a medication note.',food:'What fueled your day?'};
  const descriptions={mood:'There’s no right answer. Just notice where you are.',sleep:'Record when you fell asleep and when you woke up.',medication:'Record what you took or skipped. Follow your prescribed plan.',food:'A meal, a snack, a coffee — it all adds context.'};
  $('#dialog-title').textContent=id?'Edit '+names[type].toLowerCase()+' entry':titles[type];$('#dialog-description').textContent=descriptions[type];$('#dialog-kicker').textContent=names[type].toUpperCase();$('#form-error').textContent='';
  const when=field('Date & time','at','datetime-local',localInput(e?.at||now),`required max="${localInput(now)}"`);
  let content='';
  if(type==='mood')content=`<fieldset><legend>Mood</legend><div class="mood-options">${MOODS.map((m,i)=>`<label class="mood-option"><input type="radio" name="mood" value="${i+1}" ${e?.mood===i+1?'checked':''} required><span>${face(i+1)}${m}</span></label>`).join('')}</div></fieldset><label class="field"><span>Energy level</span><div class="range-field"><input type="range" name="energy" min="1" max="5" step="1" value="${e?.energy||3}" aria-label="Energy level"><output class="range-value" id="energy-output">${e?.energy||3} / 5</output></div><div class="range-ends"><span>Very low</span><span>Very high</span></div></label><fieldset><legend>Anything else you notice? <span class="muted">(optional)</span></legend><div class="tag-options">${TAGS.map(t=>`<label class="tag-option"><input type="checkbox" name="tags" value="${t}" ${e?.tags.includes(t)?'checked':''}><span>${t}</span></label>`).join('')}</div></fieldset>${when}`;
  if(type==='sleep'){
    const end=e?.end||now,start=e?.start||new Date(new Date(end)-8*3600000);
    content=field('Fell asleep','start','datetime-local',localInput(start),`required max="${localInput(now)}"`)+field('Woke up','end','datetime-local',localInput(end),`required max="${localInput(now)}"`)+`<p class="small-note" id="sleep-duration">${hoursText(durationHours(start,end))} of sleep</p><label class="field"><span>Sleep quality</span><select name="quality">${['Very poor','Poor','Okay','Good','Very good'].map((v,i)=>`<option value="${i+1}" ${(e?.quality||3)===i+1?'selected':''}>${i+1} · ${v}</option>`).join('')}</select></label>`;
  }
  if(type==='medication')content=`${field('Medication name','name','text',e?.name||'','required maxlength="120" placeholder="e.g. medication name" autocomplete="off" list="medication-names"')}<datalist id="medication-names">${[...new Set(entries.filter(x=>x.type==='medication').map(x=>x.name))].map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist>${field('Dose','dose','text',e?.dose||'','required maxlength="80" placeholder="e.g. 10 mg" autocomplete="off"')}<label class="field"><span>Status</span><select name="status"><option ${e?.status==='Taken'?'selected':''}>Taken</option><option ${e?.status==='Skipped'?'selected':''}>Skipped</option></select></label>${when}`;
  if(type==='food')content=`<label class="field"><span>Meal or drink</span><select name="meal">${['Breakfast','Lunch','Dinner','Snack','Drink'].map(v=>`<option ${e?.meal===v?'selected':''}>${v}</option>`).join('')}</select></label><label class="field"><span>What did you have?</span><textarea name="food" required maxlength="1000" placeholder="e.g. eggs and toast, or an iced coffee">${esc(e?.food||'')}</textarea></label>${field('Caffeine <small>(mg, optional)</small>','caffeine','number',e?.caffeine||0,'min="0" max="5000" step="1"')}${when}`;
  content+=`<label class="field"><span>Notes <small>(optional)</small></span><textarea name="notes" maxlength="2000" placeholder="Anything you’d like to remember…">${esc(e?.notes||'')}</textarea></label><input type="hidden" name="type" value="${type}">`;
  $('#entry-fields').innerHTML=content;$('#entry-dialog').showModal();
}
function closeEntry(){$('#entry-dialog').close();lastFocus?.focus();}
$('#entry-form').addEventListener('submit',event=>{
  event.preventDefault();const form=new FormData(event.target),type=String(form.get('type'));
  try{
    let e={id:editId||crypto.randomUUID(),type,at:type==='sleep'?new Date(String(form.get('end'))).toISOString():new Date(String(form.get('at'))).toISOString(),updatedAt:new Date().toISOString(),notes:String(form.get('notes')||'')};
    if(type==='mood')e={...e,mood:Number(form.get('mood')),energy:Number(form.get('energy')),tags:form.getAll('tags')};
    if(type==='sleep')e={...e,start:new Date(String(form.get('start'))).toISOString(),end:new Date(String(form.get('end'))).toISOString(),quality:Number(form.get('quality'))};
    if(type==='medication')e={...e,name:String(form.get('name')),dose:String(form.get('dose')),status:String(form.get('status'))};
    if(type==='food')e={...e,meal:String(form.get('meal')),food:String(form.get('food')),caffeine:Number(form.get('caffeine')||0)};
    e=validateEntry(e);persist([...entries.filter(x=>x.id!==e.id),e]);closeEntry();render();notify(editId?'Entry updated.':'A little moment, recorded.');
  }catch(e){$('#form-error').textContent=e.message||'This entry could not be saved.';}
});
$('#entry-fields').addEventListener('input',event=>{
  if(event.target.name==='energy')$('#energy-output').textContent=event.target.value+' / 5';
  if(['start','end'].includes(event.target.name)){const form=$('#entry-form'),h=durationHours(form.elements.start.value,form.elements.end.value);$('#sleep-duration').textContent=Number.isFinite(h)&&h>0&&h<=24?hoursText(h)+' of sleep':'Choose a wake-up time after you fell asleep (up to 24 hours).';}
});
$('#close-dialog').onclick=closeEntry;$('#cancel-dialog').onclick=closeEntry;
$('#entry-dialog').addEventListener('cancel',()=>lastFocus?.focus());
$('#keep-entry').onclick=()=>$('#confirm-dialog').close();
$('#confirm-remove').onclick=()=>{
  const removed=entries.find(e=>e.id===pendingDelete);if(!removed)return;
  try{persist(entries.filter(e=>e.id!==removed.id));$('#confirm-dialog').close();render();notify('Entry removed.',{label:'Undo',run:()=>{try{persist(mergeEntries(entries,[removed]));render();notify('Entry restored.');}catch(e){notify(e.message);}}});}catch(e){$('#confirm-dialog').close();notify(e.message);}
};
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function exportCSV(){const cols=['Date and time','Category','Mood (1–5)','Energy (1–5)','Feelings','Sleep start','Sleep end','Sleep hours','Sleep quality (1–5)','Medication','Dose','Status','Meal','Food or drink','Caffeine (mg)','Notes'];const rows=entries.map(e=>[e.at,names[e.type],e.mood,e.energy,e.tags?.join('; '),e.start,e.end,e.type==='sleep'?durationHours(e.start,e.end).toFixed(2):'',e.quality,e.name,e.dose,e.status,e.meal,e.food,e.caffeine,e.notes]);download('\uFEFF'+[cols,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n'),'daylight-'+dayKey()+'.csv','text/csv;charset=utf-8');}
$('#import-file').addEventListener('change',async event=>{
  const file=event.target.files[0];if(!file)return;
  try{if(file.size>15*1024*1024)throw Error('Choose a backup smaller than 15 MB.');const incoming=validateBackup(JSON.parse(await file.text()));const before=entries.length;persist(mergeEntries(entries,incoming));render();notify(`Backup restored. ${entries.length-before} new entries added; newer edits merged.`);}catch(e){notify(e instanceof SyntaxError?'This file isn’t valid JSON. Choose a Daylight backup.':e.message);}finally{event.target.value='';}
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-add],[data-edit],[data-remove],[data-range],#export-json,#export-csv,#restore-backup,#clear-filters,#raw-backup');if(!button)return;
  if(button.dataset.add)openEntry(button.dataset.add);
  if(button.dataset.edit){const e=entries.find(e=>e.id===button.dataset.edit);if(e)openEntry(e.type,e.id);}
  if(button.dataset.remove){pendingDelete=button.dataset.remove;$('#confirm-dialog').showModal();}
  if(button.dataset.range){range=Number(button.dataset.range);render();}
  if(button.id==='export-json'){download(JSON.stringify(backup(),null,2),'daylight-backup-'+dayKey()+'.json','application/json');notify('Backup download started. Keep the file somewhere private.');}
  if(button.id==='export-csv')exportCSV();
  if(button.id==='restore-backup')$('#import-file').click();
  if(button.id==='raw-backup'){try{download(localStorage.getItem(KEY)||'','daylight-raw-backup.txt','text/plain');}catch{notify('Browser storage is unavailable.');}}
  if(button.id==='clear-filters'){filters={search:'',type:'all',date:''};render();}
});
document.addEventListener('input',event=>{if(event.target.id==='history-search'){filters.search=event.target.value;updateHistory();}});
document.addEventListener('change',event=>{if(event.target.id==='history-type'){filters.type=event.target.value;updateHistory();}if(event.target.id==='history-date'){filters.date=event.target.value;updateHistory();}});
$('#profile-button').onclick=()=>location.hash='settings';
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);$('#main').focus({preventScroll:true});});
window.addEventListener('storage',event=>{if(event.key===KEY){try{entries=event.newValue?validateBackup(JSON.parse(event.newValue)):[];render();notify('Journal updated from another tab.');}catch{notify('Another tab changed the journal, but its data could not be read. Reload before editing.');}}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
hydrateIcons();render();
