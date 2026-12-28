# Reproduce the source-backed pilot arc; print the rounded SVG path, never alter world automatically.
import urllib.request, zipfile, io, struct, math, json, hashlib
u='https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip'
b=urllib.request.urlopen(u).read(); assert hashlib.sha256(b).hexdigest()=='e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc'
z=zipfile.ZipFile(io.BytesIO(b)); f=z.read('ne_10m_land.shp')
out=[];p=100
while p<len(f):
 n,length=struct.unpack_from('>2i',f,p);p+=8;data=f[p:p+2*length];p+=2*length
 if struct.unpack_from('<i',data)[0]!=5:continue
 nparts,npoints=struct.unpack_from('<2i',data,36)
 indices=list(struct.unpack_from('<'+str(nparts)+'i',data,44))+[npoints]
 for a,c in zip(indices,indices[1:]):
  pts=[struct.unpack_from('<2d',data,44+4*nparts+16*i) for i in range(a,c)]
  if len(pts)>20 and any(-8<x<-3 and 55<y<59 for x,y in pts):
   out.append([[round(24.79352226720648*x+334.7152226720648,3),round(1376.8951281067657-793.4130605061828*math.log(math.tan(math.pi/4+y*math.pi/360)),3)] for x,y in pts if -9<x<0 and 52<y<61])
r=out[1]; pts=r[1237:2044][::-1];pts[0]=[210.5,369.19];pts[-1]=[196.21,453.57]
def dist(p,a,b):
 dx=b[0]-a[0];dy=b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy or 1)))
 return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
def simplify(p,e):
 if len(p)<3:return p
 d,i=max((dist(x,p[0],p[-1]),i) for i,x in enumerate(p[1:-1],1))
 return [p[0],p[-1]] if d<=e else simplify(p[:i+1],e)[:-1]+simplify(p[i:],e)
# Output vertices at 3 decimal precision; the committed SVG uses 2 decimals with JS rounding.
print(json.dumps(simplify(pts,.20)))
