import ctypes as C,ctypes.util,json,sys,re,math
g=C.CDLL(ctypes.util.find_library('gdal'));P=C.c_void_p;S=C.c_char_p;I=C.c_int
def b(n,r,args):f=getattr(g,n);f.restype=r;f.argtypes=args;return f
b('GDALAllRegister',None,[])();fromjson=b('OGR_G_CreateGeometryFromJson',P,[S]);diff=b('OGR_G_Difference',P,[P,P]);intr=b('OGR_G_Intersection',P,[P,P]);valid=b('OGR_G_IsValid',I,[P]);makevalid=b('OGR_G_MakeValid',P,[P]);exp=b('OGR_G_ExportToJson',P,[P]);free=b('VSIFree',None,[P]);destroy=b('OGR_G_DestroyGeometry',None,[P]);area=b('OGR_G_Area',C.c_double,[P]);raw=json.load(open(sys.argv[1],encoding='utf-8'));water=fromjson(json.dumps(raw['stableWater']).encode())
if not valid(water): water=makevalid(water)
def signed(r):return sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(r,r[1:]))/2
def svg(r,orient=None):
 if orient is not None and signed(r)*orient<0:r=r[::-1]
 p=[]
 for x,y in r:
  v=(round(x,4),round(y,4))
  if not p or p[-1]!=v:p.append(v)
 if p[0]!=p[-1]:p.append(p[0])
 if len(p)<4 or abs(signed(p))<.00005:return ''
 def f(v):return f'{v:.2f}' if abs(v-round(v,2))<1e-8 else f'{v:.4f}'
 return 'M'+' L'.join(f(x)+','+f(y) for x,y in p)+'Z'
def polyrings(g):
 if g['type']=='Polygon':return [g['coordinates']]
 if g['type']=='MultiPolygon':return g['coordinates']
 if g['type']=='GeometryCollection':return [p for x in g['geometries'] for p in polyrings(x)]
 return []
def clip(path,id):
 parts=[p.strip()+'Z' for p in path.split('Z') if p.strip()];out=[];removed=0;changed=0;prenum=0;postnum=0
 for literal in parts:
  r=[list(map(float,p)) for p in re.findall(r'(-?[\d.]+),(-?[\d.]+)',literal)];prenum+=len(r)
  if not r:continue
  if r[0]!=r[-1]:r.append(r[0])
  if max(x for x,y in r)<415 or min(x for x,y in r)>516 or max(y for x,y in r)<495 or min(y for x,y in r)>548:
   out.append(literal);postnum+=len(r);continue
  f=fromjson(json.dumps({'type':'Polygon','coordinates':[r]}).encode())
  if not valid(f):
   print('invalid baseline ring',id,file=sys.stderr);out.append(literal);postnum+=len(r);destroy(f);continue
  ov=intr(f,water);a=area(ov);destroy(ov)
  if a<.00001:out.append(literal);postnum+=len(r);destroy(f);continue
  h=diff(f,water)
  if not h or not valid(h):raise Exception('invalid difference '+id)
  removed+=a;changed+=1;x=exp(h);j=json.loads(C.string_at(x));free(x)
  for p in polyrings(j):
   for i,ring in enumerate(p):
    v=svg(ring,signed(r) if i==0 else -signed(r))
    if v:out.append(v);postnum+=len(ring)
  destroy(h);destroy(f)
 return {'path':' '.join(out),'removed':removed,'ringsChanged':changed,'verticesBefore':prenum,'verticesAfter':postnum}
output={'world':clip(raw['world'],'world'),'regions':{v['id']:clip(v['path'],v['id']) for v in raw['regions']}};print(json.dumps(output,separators=(',',':')))
