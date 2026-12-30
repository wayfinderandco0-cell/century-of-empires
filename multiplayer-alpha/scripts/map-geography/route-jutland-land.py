import os
import os
src=open(os.environ['MAP_PIPELINE']+'/route-jutland-sea.py').read()
exec(src[:src.index('# use actual port endpoints')])
tr=json.load(open(B+'/data/terrain-land-routes-1780.json'));reg={r['id']:r for r in w['regions']};r=tr['records']['aalborg:aarhus']
im=Image.new('1',shape);draw=ImageDraw.Draw(im)
for id in ['aalborg','aarhus']:
 for rr in rings(reg[id]['path']):draw.polygon([px(*q)for q in rr],fill=1)
valid=np.array(im)&new;dist=distance_transform_edt(valid)/s
p0,p1=[(reg[id]['x'],reg[id]['y']) for id in ['aalborg','aarhus']]
proj=lambda lon,lat:(24.79352226720648*lon+334.7152226720648,1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+lat*math.pi/360)))
named=[p0,proj(9.7903,56.6431),proj(10.036,56.4605),p1]
out=[named[0]]
for p,q in zip(named,named[1:]):
 pts=[p,q]if clear(p,q)else solve(p,q)
 out.extend(pts[1:])
oldps=[p0]+[(x['x'],x['y'])for x in r['waypoints']]+[p1]
print('named historical route',out,'old length',length(oldps),'new length',length(out),'all dry',all(clear(p,q)for p,q in zip(out,out[1:])))
r['waypoints']=[{'x':round(x,4),'y':round(y,4)}for x,y in out[1:-1]]
r['source']='period-post-corridor-1736-1793';r['confidence']='Documented historic postal sequence Aalborg–Hobro–Randers–Aarhus; geographically dry generalized game route inferred from named towns; not measured 1780 road geometry.'
json.dump(tr,open(R+'/jutland-terrain-candidate.json','w'),indent=2)
