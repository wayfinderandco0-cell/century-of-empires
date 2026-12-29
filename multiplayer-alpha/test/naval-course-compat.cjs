'use strict';
const assert=require('node:assert/strict');
// Exact approved selected-course visual delta. Reverse only these unique spans before historical byte assertions.
const patches=[
  [
    "],#atlas.mapOnlyOverview [data-selected-sea-course],#atlas.mapOnlyOverview #navalRoutePreview,#atlas",
    "],#atlas.mapOnlyOverview #navalRoutePreview,#atlas"
  ],
  [
    "s<br><span style=\"color:#e7f3db\">━◉</span> Selected sailing course / destination<br><span style=\"color:#83d3b2\">━</span> Selected",
    "s<br><span style=\"color:#83d3b2\">━</span> Selected"
  ],
  [
    "// One visible sea-course stroke per leg. The raw geometry stays available for route QA but is not painted.\nfunction drawSelectedSeaCourse(parent,f,pos,other={}){\n const ids=[f.location,...f.route],legs=ids.slice(1).map((id,i)=>seaPath(ids[i],id));if(!legs.length)return;\n legs[0]=remainingCourse(legs[0],pos);const stops=legs.flat(),layer=el('g',{'data-selected-sea-course':f.id,mask:'url(#seaMask)','pointer-events':'none',...other},parent);\n el('polyline',{points:stops.map(z=>z.x+','+z.y).join(' '),fill:'none',mask:'url(#seaMask)',stroke:'none','data-atlas-fleet-route':f.id,'data-atlas-sea-geometry':'true','pointer-events':'none',...other},layer);\n for(const pts of legs)renderSeaInk(layer,pts,{stroke:'#e7f3db','stroke-width':2.4,'stroke-dasharray':'none',opacity:.98,'data-atlas-active-ink':f.id,'data-active-naval-trail':f.id,...other});\n const current=routeLegCenter(legs[0]);if(current){const arrow=routeDecoration(layer,current.x,current.y);arrow.dataset.activeNavalTrail=f.id;el('path',{d:'M-3.5 -2.5 L4 0 -3.5 2.5Z',fill:'#e7f3db',stroke:'#325e6b','stroke-width':.7,transform:'rotate('+current.angle+')','pointer-events':'none'},arrow);}\n const end=stops.at(-1);if(end){const marker=routeDecoration(layer,end.x,end.y);marker.dataset.courseEnd='true';marker.dataset.navalCourseDestination=ids.at(-1);el('circle',{cx:0,cy:0,r:3,fill:'#203c4a',stroke:'#e7f3db','stroke-width':1.5},marker);el('title',{},marker).textContent='Destination: '+(find(ids.at(-1))?.name||ids.at(-1));}\n}\n",
    ""
  ],
  [
    " marches=fleetMarches;const selectedSeaCourses=mapSubLayer(svg,'selectedSeaCourses');svg.insertBefore(selectedSeaCourses,$('labels'));selectedSeaCourses.replaceChildren();\n",
    " marches=fleetMarches;\n"
  ],
  [
    "&f.id===activeTrailFocus)drawSelectedSeaCourse(selectedSeaCourses,f,pos,otherTrail(f.id));}\n",
    "&f.id===activeTrailFocus){const ids=[f.location,...f.route];const legs=ids.slice(1).map((id,i)=>seaPath(ids[i],id));legs[0]=remainingCourse(legs[0],pos);const stops=legs.flat();courseTip(marches,stops,'#e7f3db');el('polyline',{points:stops.map(z=>z.x+','+z.y).join(' '),fill:'none',mask:'url(#seaMask)',stroke:'#a8e6ff','stroke-width':2,'vector-effect':'non-scaling-stroke','stroke-linecap':'round','stroke-linejoin':'round','data-atlas-fleet-route':f.id,'data-atlas-sea-geometry':'true','pointer-events':'none',...otherTrail(f.id)},marches);const visibleLegs=legs;for(const pts of visibleLegs){renderSeaInk(marches,pts,{stroke:'#325e6b','stroke-width':3.3,opacity:.78,'data-active-naval-trail':f.id,...otherTrail(f.id)});renderSeaInk(marches,pts,{stroke:'#e7f3db','stroke-width':1.8,'stroke-dasharray':'none',opacity:.98,'data-atlas-active-ink':f.id,'data-active-naval-trail':f.id,...otherTrail(f.id)});}const current=routeLegCenter(visibleLegs[0]||[]);if(current){const arrow=routeDecoration(marches,current.x,current.y);arrow.dataset.activeNavalTrail=f.id;if(activeTrailFocus&&activeTrailFocus!==f.id)arrow.dataset.otherActiveTrail='true';el('path',{d:'M-3.5 -2.5 L4 0 -3.5 2.5Z',fill:'#e7f3db',stroke:'#325e6b','stroke-width':.7,transform:'rotate('+current.angle+')','pointer-events':'none'},arrow);}}}\n"
  ],
  [
    "[f.shipType].level+' · '+(f.route.length?(f.pausedAt?'Stopped':'Sailing')+' to '+(find(f.route.at(-1))?.name||'destination')+(f.route.length>1?' · Next: '+(find(f.route[0])?.name||'port'):''):'In port: '+find(f.location).name),()=>{selectedFleet=f.id;",
    "[f.shipType].level+' · '+find(f.location).name,()=>{selectedFleet=f.id;"
  ],
  [
    "','pointer-events':'none',mask:'url(#seaMask)'},map);map.insertBefore(g,$('labels'));for(let i=1;i<p.route.length;i++){const points=seaPath(p.route[i-1],p.route[i]);if(i===p.route.length-1&&points.length){const end=points.at(-1),marker=routeDecoration(g,end.x,end.y);marker.dataset.navalCourseDestination=p.route.at(-1);el('circle',{cx:0,cy:0,r:3,fill:'#203c4a',stroke:'#91c9c6','stroke-width':1.5},marker);}if(points.length)el('poly",
    "','pointer-events':'none'},map);for(let i=1;i<p.route.length;i++){const points=seaPath(p.route[i-1],p.route[i]);if(i===p.route.length-1)courseTip(g,points,'#91c9c6');if(points.length)el('poly"
  ]
];
function preNavalCourseHtml(value){let s=value.toString();for(const [after,before] of patches){assert.equal(s.split(after).length,2,'Exact selected naval course delta occurs once');s=s.replace(after,before);}return Buffer.isBuffer(value)?Buffer.from(s):s;}
module.exports={preNavalCourseHtml};
