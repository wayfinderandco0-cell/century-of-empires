import urllib.request,ctypes as C,ctypes.util,collections,json,math,sys,hashlib
g=C.CDLL(ctypes.util.find_library('gdal'))
def b(n,r,args):f=getattr(g,n);f.restype=r;f.argtypes=args;return f
P=C.c_void_p;S=C.c_char_p;I=C.c_int;L=C.c_size_t
b('GDALAllRegister',None,[])();mount=b('VSIFileFromMemBuffer',P,[S,P,L,I]);close=b('VSIFCloseL',I,[P]);op=b('GDALOpenEx',P,[S,C.c_uint,P,P,P]);fetch=b('GDALDatasetGetLayerByName',P,[P,S]);nxt=b('OGR_L_GetNextFeature',P,[P]);fs=b('OGR_F_GetFieldAsString',S,[P,I]);destroy=b('OGR_F_Destroy',None,[P]);srs=b('OGR_L_GetSpatialRef',P,[P]);newSRS=b('OSRNewSpatialReference',P,[S]);imp=b('OSRImportFromEPSG',I,[P,I]);axis=b('OSRSetAxisMappingStrategy',None,[P,I]);octnew=b('OCTNewCoordinateTransformation',P,[P,P]);geom=b('OGR_F_GetGeometryRef',P,[P]);simp=b('OGR_G_SimplifyPreserveTopology',P,[P,C.c_double]);trans=b('OGR_G_Transform',I,[P,P]);exp=b('OGR_G_ExportToJson',P,[P]);free=b('VSIFree',None,[P]);gdestroy=b('OGR_G_DestroyGeometry',None,[P]);gdclose=b('GDALClose',None,[P])
base='https://www.cultureelerfgoed.nl/site/binaries/site-content/collections/documents/2019/01/01/paleogeografische-kaarten-zip/paleogeografischekrt2021_GIS_'
dst=newSRS(None);imp(dst,4326);axis(dst,0);output={}
for j,layer in [(1,'paleogeografie1500nc'),(2,'paleogeografie1850nc')]:
 raw=urllib.request.urlopen(base+str(j)+'van3_gdb.zip',timeout=45).read();buf=C.create_string_buffer(raw);pn=('/vsimem/part'+str(j)+'.zip').encode();h=mount(pn,C.cast(buf,P),len(raw),0);close(h);ds=op(('/vsizip'+pn.decode()+'/paleogeografischekrt2021_'+str(j)+'van3.gdb').encode(),4,None,None,None);l=fetch(ds,layer.encode());src=srs(l);axis(src,0);tx=octnew(src,dst);features=[]
 while True:
  f=nxt(l)
  if not f:break
  code=fs(f,0).decode(errors='replace')
  if code not in ['buitenwater','getijdenzone','binnenwater']:destroy(f);continue
  h=simp(geom(f),550)
  if not h:destroy(f);continue
  if trans(h,tx)!=0:print('transform error',file=sys.stderr);gdestroy(h);destroy(f);continue
  x=exp(h)
  if x:
   a=json.loads(C.string_at(x));free(x)
   def project(z):
    if isinstance(z,list) and z and isinstance(z[0],(int,float)):
     lon,lat=z[:2];return [round(24.79352226720648*lon+334.7152226720648,3), round(1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+lat*math.pi/360)),3)]
    return [project(q) for q in z]
   features.append([code,a['type'],project(a['coordinates'])])
  gdestroy(h);destroy(f)
 output[layer]={'sha256':hashlib.sha256(raw).hexdigest(),'features':features};gdclose(ds)
print(json.dumps(output,separators=(',',':')))
