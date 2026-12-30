import os
exec(open(os.environ['MAP_PIPELINE']+'/bothnia-route-common.py').read())
tr=json.load(open(B+'/data/terrain-land-routes-1780.json'));reg={r['id']:r for r in w['regions']}
proj=lambda lon,lat:(24.79352226720648*lon+334.7152226720648,1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+lat*math.pi/360)))
named={
'abo:helsinki':[('Paimio',22.687,60.456),('Pernio',23.133,60.2),('Pohja',23.52,60.096),('Siuntio',24.23,60.138),('Espoo',24.655,60.205)],
'helsinki:st_petersburg':[('Porvoo',25.665,60.39),('Hamina',27.196,60.57),('Virolahti',27.71,60.58),('Vyborg',28.75,60.71)]}
changes=[]
for key, towns in named.items():
 r=tr['records'][key];ids=[r['from'],r['to']];im=Image.new('1',shape);draw=ImageDraw.Draw(im)
 for id in ids:
  for rr in rings(reg[id]['path']):draw.polygon([px(*q)for q in rr],fill=1)
 valid=np.array(im)&new;dist=distance_transform_edt(valid)/s
 p0,p1=[(reg[id]['x'],reg[id]['y'])for id in ids]
 print(key,'anchors',p0,p1,safe(*p0),safe(*p1),flush=True)
 pts=[p0];used=[]
 for name,lon,lat in towns:
  q=proj(lon,lat);assert safe(*q),(name,q);pts.append(q);used.append((name,q))
 pts.append(p1);out=[pts[0]]
 for p,q in zip(pts,pts[1:]):
  seg=[p,q]if clear(p,q)else solve(p,q);out.extend(seg[1:])
 oldps=[p0]+[(x['x'],x['y'])for x in r['waypoints']]+[p1]
 assert all(clear(p,q)for p,q in zip(out,out[1:]))
 print(key,'old length',length(oldps),'new length',length(out),'segments',len(out),used,flush=True)
 r['waypoints']=[{'x':round(x,4),'y':round(y,4)}for x,y in out[1:-1]]
 r['length']=round(length(out),2);r['source']='period-great-coastal-road-1555-1780';r['confidence']='Generalized historic Great Coastal Highway via documented named towns, within the existing legal neighbor pair; not surveyed 1780 road.'
 changes.append({'key':key,'oldLength':length(oldps),'newLength':length(out),'named':used,'points':out})
json.dump(tr,open(R+'/bothnia-terrain-candidate.json','w'),indent=2);json.dump(changes,open(R+'/bothnia-road-changes.json','w'),indent=2)
