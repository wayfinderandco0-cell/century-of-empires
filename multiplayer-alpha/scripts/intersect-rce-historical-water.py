# Run against JSON from extract-rce-historical-water.py. Requires system GDAL/GEOS, no runtime dependency.
import ctypes as C,ctypes.util,json,sys
g=C.CDLL(ctypes.util.find_library('gdal'));P=C.c_void_p;S=C.c_char_p;I=C.c_int
def b(n,r,args):
 f=getattr(g,n);f.restype=r;f.argtypes=args;return f
b('GDALAllRegister',None,[])();create=b('OGR_G_CreateGeometryFromJson',P,[S]);union=b('OGR_G_Union',P,[P,P]);intersection=b('OGR_G_Intersection',P,[P,P]);valid=b('OGR_G_IsValid',I,[P]);makevalid=b('OGR_G_MakeValid',P,[P]);export=b('OGR_G_ExportToJson',P,[P]);free=b('VSIFree',None,[P]);destroy=b('OGR_G_DestroyGeometry',None,[P])
raw=json.load(open(sys.argv[1],encoding='utf-8'));unions=[]
for layer,data in raw.items():
 R=None
 for category,kind,coords in data['features']:
  if category!='buitenwater':continue
  f=create(json.dumps({'type':kind,'coordinates':coords}).encode())
  if not valid(f):
   q=makevalid(f);destroy(f);f=q
  if R:
   q=union(R,f);destroy(R);destroy(f);R=q
  else:R=f
 unions.append(R)
assert len(unions)==2
result=intersection(*unions);assert valid(result)
x=export(result);geo=json.loads(C.string_at(x));free(x)
def rd(v):return [round(z,4) for z in v] if isinstance(v,list) and v and isinstance(v[0],(int,float)) else [rd(z) for z in v]
geo['coordinates']=rd(geo['coordinates']);print(json.dumps(geo,separators=(',',':')))
