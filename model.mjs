export const TYPES = ['mood', 'sleep', 'medication', 'food'];
export const MOODS = ['Very low', 'Low', 'Okay', 'Good', 'Very good'];
export const TAGS = ['Calm', 'Anxious', 'Irritable', 'Focused', 'Restless', 'Motivated', 'Tired', 'Stressed'];
export function dayKey(value = new Date()) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
export function localInput(value = new Date()) {
  const d = new Date(value);
  return `${dayKey(d)}T${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
export function daysBack(count, now = new Date()) {
  return Array.from({length:count}, (_, i) => {
    const d = new Date(now); d.setHours(12,0,0,0); d.setDate(d.getDate() - count + i + 1); return dayKey(d);
  });
}
export const average = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
export function durationHours(start,end) { return (new Date(end)-new Date(start))/3600000; }
const text = (v,max=2000) => typeof v === 'string' && v.length <= max;
const score = v => Number.isInteger(v) && v >= 1 && v <= 5;
const validDate = v => typeof v === 'string' && Number.isFinite(Date.parse(v));
export function validateEntry(e) {
  if (!e || typeof e !== 'object' || !text(e.id,100) || !/^[a-zA-Z0-9_-]{1,100}$/.test(e.id) || !TYPES.includes(e.type) || !validDate(e.at) || !validDate(e.updatedAt) || !text(e.notes)) throw Error('An entry has missing or invalid information.');
  if (new Date(e.at).getTime() > Date.now()+300000) throw Error('Entries cannot be dated in the future.');
  const clean = {id:e.id,type:e.type,at:new Date(e.at).toISOString(),updatedAt:new Date(e.updatedAt).toISOString(),notes:e.notes};
  if (e.type === 'mood') {
    if (!score(e.mood) || !score(e.energy) || !Array.isArray(e.tags) || e.tags.length > TAGS.length || !e.tags.every(t=>TAGS.includes(t))) throw Error('Choose a mood and energy level from 1 to 5.');
    return {...clean,mood:e.mood,energy:e.energy,tags:[...new Set(e.tags)]};
  }
  if (e.type === 'sleep') {
    const hours=durationHours(e.start,e.end);
    if (!validDate(e.start) || !validDate(e.end) || hours <= 0 || hours > 24 || !score(e.quality) || new Date(e.end)>new Date(Date.now()+300000)) throw Error('Sleep must end after it starts, last at most 24 hours, and end in the past.');
    return {...clean,at:new Date(e.end).toISOString(),start:new Date(e.start).toISOString(),end:new Date(e.end).toISOString(),quality:e.quality};
  }
  if (e.type === 'medication') {
    if (!text(e.name,120) || !e.name.trim() || !text(e.dose,80) || !e.dose.trim() || !['Taken','Skipped'].includes(e.status)) throw Error('Add a medication name, dose, and status.');
    return {...clean,name:e.name.trim(),dose:e.dose.trim(),status:e.status};
  }
  if (!['Breakfast','Lunch','Dinner','Snack','Drink'].includes(e.meal) || !text(e.food,1000) || !e.food.trim() || !Number.isFinite(e.caffeine) || e.caffeine < 0 || e.caffeine > 5000) throw Error('Add what you ate or drank and a valid caffeine amount.');
  return {...clean,meal:e.meal,food:e.food.trim(),caffeine:e.caffeine};
}
export function validateBackup(value) {
  if (!value || value.app !== 'daylight' || value.version !== 1 || !Array.isArray(value.entries) || value.entries.length > 30000) throw Error('Choose a Daylight JSON backup (version 1).');
  const entries = value.entries.map(validateEntry);
  if (new Set(entries.map(e=>e.id)).size !== entries.length) throw Error('This backup contains duplicate entry IDs.');
  return entries;
}
export function mergeEntries(existing,incoming) {
  const map = new Map(existing.map(e=>[e.id,e]));
  for (const e of incoming) { const prev=map.get(e.id); if (!prev || new Date(e.updatedAt)>new Date(prev.updatedAt)) map.set(e.id,e); }
  return [...map.values()].sort((a,b)=>new Date(b.at)-new Date(a.at));
}
export function dailyValues(entries,days,type,field) {
  return days.map(day => average(entries.filter(e=>e.type===type && dayKey(e.at)===day).map(e=>field==='hours'?durationHours(e.start,e.end):e[field])));
}
export function csvCell(value) {
  let str = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(str)) str="'"+str;
  return '"'+str.replaceAll('"','""')+'"';
}
