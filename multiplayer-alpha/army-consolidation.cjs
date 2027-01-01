'use strict';
// Keep individual troop formations intact; return logical army assignments.
function provinceArmyAssignments(armies, includeDetached=false) {
  const buckets = new Map(), assignments = new Map(), explicit = new Map();
  for (const a of Object.values(armies)) {
    if (!a || a.shipType || a.status!=='stationed' || a.troops<=0 || a.route?.length || !a.groupId || a.combinedArmy!==true || (!includeDetached&&a.detached)) continue;
    const key=JSON.stringify([a.nation,a.location,a.groupId]);if(!explicit.has(key))explicit.set(key,[]);explicit.get(key).push(a);
  }
  for(const [key,units] of explicit)if(units.length>1)for(const a of units)assignments.set(a.id,'group:'+key);
  for (const a of Object.values(armies)) {
    if (!a || assignments.has(a.id) || a.shipType || a.status !== 'stationed' || a.troops <= 0 || (!includeDetached && a.detached) || a.route?.length) continue;
    if (a.detached) { assignments.set(a.id,'detached:'+JSON.stringify([a.nation,a.location,a.groupId||a.id])); continue; }
    const key = JSON.stringify([a.nation,a.location]);
    if (!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(a);
  }
  for (const [key, units] of buckets) {
    units.sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    const leaders = units.filter(a=>a.commander);
    if (!leaders.length) {
      for (const a of units) assignments.set(a.id,'province:'+key);
      continue;
    }
    const totals = leaders.map(a=>a.troops);
    leaders.forEach(a=>assignments.set(a.id,'commander:'+a.id));
    for (const a of units.filter(a=>!a.commander).sort((a,b)=>b.troops-a.troops||String(a.id).localeCompare(String(b.id)))) {
      let i=0;
      for(let j=1;j<totals.length;j++) if(totals[j]<totals[i]) i=j;
      assignments.set(a.id,'commander:'+leaders[i].id);
      totals[i]+=a.troops;
    }
  }
  return assignments;
}
module.exports={provinceArmyAssignments};
