import os
exec(open(os.environ['MAP_PIPELINE']+'/bothnia-route-common.py').read())
# Outer approach of documented Dalarö historical pilot/toll station; exact contemporary physical wet mask validated separately.
port=(790.916,356.597);assert safe(*port)
a['portApproaches']['stockholm']={**a['portApproaches']['stockholm'],'x':port[0],'y':port[1],'sources':['baltic1779','stockholmDalaro1636'],'note':'Water-only generalized approach near historical Dalarö pilot/toll corridor into Stockholm archipelago; not exact historic berth. Historical gateway anchors docked map markers near this actual water access, rather than default far-offshore spacing.','historicalGateway':True,'stationaryWaterBox':{'minX':787,'maxX':801,'minY':351,'maxY':364}}
a['sources']['stockholmDalaro1636']={'title':'Stockholm University and Swedish National Maritime archaeology evidence: Dalarö customs and pilot station from 1636','url':'https://www.historia.su.se/forskning/forskning-pagar/forskarnas-basta-semestertips-2023','corroboration':'https://www.vrak.se/siteassets/start-vrak/dokument/marinarkeologi/rapporter--publikationer/rapporter-2008/t_vrak_rapport_2008_1_va-ledningar-mellan-dalaro-och-dalaro-skans.pdf#page=8','notes':'Historical maritime entry to Stockholm; modern source geographic approximation of the wet access point, not an exact surveyed 1780 voyage.'}
changed=[]
for k,v in a['sea'].items():
 orig=[(q['x'],q['y'])for q in v['points']]
 if 'stockholm' not in k.split(':'):continue
 assert v['to']=='stockholm'
 ps=orig[:-1]+[port]
 bad=[i for i,(p,q)in enumerate(zip(ps,ps[1:]))if not clear(p,q)]
 # Changed endpoint and every new invalid local span; preserve all old unaffected controls.
 if len(ps)-2 not in bad:bad.append(len(ps)-2)
 spans=[]
 for i in sorted(bad):
  j=i;k2=i+1
  while j>0 and not safe(*ps[j]):j-=1
  while k2<len(ps)-1 and not safe(*ps[k2]):k2+=1
  if spans and j<=spans[-1][1]+1:spans[-1][1]=max(spans[-1][1],k2)
  else:spans.append([j,k2])
 out=[];i=0
 for j,k2 in spans:
  out.extend(ps[i:j]);out.extend(solve(ps[j],ps[k2]));i=k2+1
 out.extend(ps[i:]);result=[(round(x,4),round(y,4))for x,y in out]
 v['points']=[{'x':x,'y':y}for x,y in result];v['arcLengthProgress']=True
 v['notes']=(v.get('notes')or'')+' Local water-only geometry revised to the source-based Swedish/Finnish Baltic coast and historic Dalarö approach.'
 changed.append((k,len(orig),len(result),length(orig),length(result),spans));print(changed[-1],flush=True)
assert len(changed)==8
json.dump(a,open(R+'/bothnia-atlas-candidate.json','w'),indent=2)
json.dump(changed,open(R+'/bothnia-sea-changes.json','w'),indent=2)
