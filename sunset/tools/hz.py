import sys,math,os,json,urllib.request,numpy as np
from sites import S
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
def fx(lat,lon,z):
  n=2**z*256;return (lon+180)/360*n,(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*n
C={}
def fetch(t):
  f='dem/%d_%d_%d.png'%t
  if not os.path.exists(f):
    d=urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png'%t,timeout=30).read();open(f,'wb').write(d)
def tile(t):
  if t not in C:
    fetch(t);a=np.asarray(Image.open('dem/%d_%d_%d.png'%t).convert('RGB')).astype(float);C[t]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
  return C[t]
def elev(lat,lon,z):
  lat=np.atleast_1d(np.asarray(lat,float));lon=np.atleast_1d(np.asarray(lon,float));x,y=fx(lat,lon,z);x=x.astype(int);y=y.astype(int)
  o=np.zeros(len(x))
  T=set(zip(x//256,y//256))
  for tx,ty in T:
    m=(x//256==tx)&(y//256==ty);o[m]=tile((z,int(tx),int(ty)))[y[m]%256,x[m]%256]
  return np.where(lon<35.15,np.maximum(o,0),o)   # bathymetry -> sea level
def dest(lat,lon,az,d):
  R=6371.0;p=np.radians(lat);a=np.radians(az);s=d/R
  la=np.arcsin(np.sin(p)*np.cos(s)+np.cos(p)*np.sin(s)*np.cos(a));lo=np.radians(lon)+np.arctan2(np.sin(a)*np.sin(s)*np.cos(p),np.cos(s)-np.sin(p)*np.sin(la))
  return np.degrees(la),np.degrees(lo)
if __name__=="__main__":
  need={(12,)+tuple(int(v//256) for v in fx(s[3]+a,s[4]+b,12)) for s in S for a in(-.01,0,.01) for b in(-.01,0,.01)}
  list(ThreadPoolExecutor(10).map(fetch,need))
  for s in S:
    g=np.linspace(-600,600,41);X,Y=np.meshgrid(g,g);la=s[3]+Y.ravel()/111000;lo=s[4]+X.ravel()/111000/math.cos(math.radians(s[3]))
    e=elev(la,lo,12);i=e.argmax();h=elev(s[3],s[4],12)[0]
    print(f"{s[0]:14} known={s[5]} dem={h:.0f} max600m={e[i]:.0f} at {la[i]:.4f},{lo[i]:.4f}  sea%={np.mean(e<=0.5)*100:.0f}")
