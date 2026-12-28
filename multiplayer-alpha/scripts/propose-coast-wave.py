import urllib.request,zipfile,io,struct,math,json,re,sys,hashlib
with open(sys.argv[1],encoding='utf-8') as source: w=json.load(source)
def rings(s):return [re.findall(r'-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?',x) for x in s.split('M') if x]
land=rings(w['landPath']);edges=set((a,b) for r in land for a,b in zip(r,r[1:]));arcs=[]
for r in w['regions']:
 if r['owner'] not in {'GB','FR','ES','PT','IT','SW','OT'} or r['id'] in ['glasgow','constantinople','izmir','helsinki','oslo']:continue
 for ri,p in enumerate(rings(r['path'])):
  c=[]
  for a,b in zip(p,p[1:]):
   if (a,b) in edges:
    if not c:c=[a]
    c.append(b)
   else:
    if len(c)>=3:arcs.append((r['id'],c))
    c=[]
  if len(c)>=3:arcs.append((r['id'],c))
def xy(p):return tuple(map(float,p.split(',')))
def dist(p,q):return math.hypot(p[0]-q[0],p[1]-q[1])
def dseg(p,a,b):
 dx=b[0]-a[0];dy=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy or 1)));return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def simp(p,eps=.3):
 if len(p)<3:return p
 d,i=max((dseg(x,p[0],p[-1]),i) for i,x in enumerate(p[1:-1],1))
 return [p[0],p[-1]] if d<=eps else simp(p[:i+1],eps)[:-1]+simp(p[i:],eps)
u='https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip';raw=urllib.request.urlopen(u).read();assert hashlib.sha256(raw).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc';z=zipfile.ZipFile(io.BytesIO(raw));f=z.read('ne_10m_land.shp');p=100;sources=[]
while p<len(f):
 n,length=struct.unpack_from('>2i',f,p);p+=8;data=f[p:p+2*length];p+=2*length
 if struct.unpack_from('<i',data)[0]!=5:continue
 nparts,npoints=struct.unpack_from('<2i',data,36);indices=list(struct.unpack_from('<'+str(nparts)+'i',data,44))+[npoints]
 for a,c in zip(indices,indices[1:]):
  pts=[struct.unpack_from('<2d',data,44+4*nparts+16*i) for i in range(a,c)]
  if len(pts)<5 or not any(-15<x<41 and 30<y<70 for x,y in pts):continue
  chunks=[];chunk=[]
  for x,y in pts:
   if -17<x<43 and 29<y<72:chunk.append((round(24.79352226720648*x+334.7152226720648,3),round(1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+y*math.pi/360)),3)))
   elif chunk:chunks.append(chunk);chunk=[]
  if chunk:chunks.append(chunk)
  for seq in chunks:
   if len(seq)>4:sources.append((seq,(min(x for x,y in seq),max(x for x,y in seq),min(y for x,y in seq),max(y for x,y in seq))))
print('source rings/chunks',len(sources),'old arcs',len(arcs),file=sys.stderr)
out=[]
for id,arc in arcs:
 lengths=[];orig=[xy(x) for x in arc]
 for i in range(len(arc)-2):
  for j in range(i+2,len(arc)):
   length=sum(dist(a,b) for a,b in zip(orig[i:j],orig[i+1:j+1]))
   if length>=14 and length<=200:lengths.append((length,i,j))
 used=set()
 for length,i,j in sorted(lengths,reverse=True):
  if any(k in used for k in range(i,j)):continue
  old=orig[i:j+1];start,end=old[0],old[-1]
  if any(425<=x<=505 and 470<=y<=565 for x,y in old):continue
  if id=='stockholm' and any(y>332 for x,y in old):continue
  if id=='copenhagen' and any(x<640 for x,y in old):continue
  if id in ['venice','rotterdam','amsterdam','leeuwarden']:continue
  best=None
  for src,box in sources:
   minx,maxx,miny,maxy=box
   if not all(minx-3<=x<=maxx+3 and miny-3<=y<=maxy+3 for x,y in [start,end]):continue
   ix=[min(((dist(x,q),k) for k,q in enumerate(src)),key=lambda t:t[0]) for x in old]
   if ix[0][0]>3 or ix[-1][0]>3 or max(n for n,k in ix)>4:continue
   idx=[k for n,k in ix]
   if not (all(a<=b for a,b in zip(idx,idx[1:])) or all(a>=b for a,b in zip(idx,idx[1:]))):continue
   if idx[0]==idx[-1]:continue
   seg=src[min(idx[0],idx[-1]):max(idx[0],idx[-1])+1]
   if idx[0]>idx[-1]:seg=seg[::-1]
   seg=seg[:];seg[0]=start;seg[-1]=end
   candidate=simp(seg)
   if len(candidate)<len(old)*1.7:continue
   if max(min(dseg(q,a,b) for a,b in zip(old,old[1:])) for q in candidate)>18:continue
   newLen=sum(dist(a,b) for a,b in zip(candidate,candidate[1:]))
   if newLen/length>5 or newLen/length<.7:continue
   cost=sum(n for n,k in ix)
   if best is None or cost<best[0]:best=(cost,candidate,newLen)
  if best:
   _,candidate,newLen=best;out.append({'id':id,'old':' L'.join(arc[i:j+1]),'new':' L'.join(f'{x:.2f},{y:.2f}' for x,y in candidate),'oldN':len(old),'newN':len(candidate),'len':round(length,2),'newLen':round(newLen,2)})
   used.update(range(i,j))
print(json.dumps(out,separators=(',',':')))
