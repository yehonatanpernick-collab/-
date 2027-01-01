# Packs ground textures for the web. usage: packtex.py mesoDir polyhavenDir packedDir dataDir
import numpy as np, sys, json, zlib, shutil
from PIL import Image, ImageFile
ImageFile.MAXBLOCK=2**24
from concurrent.futures import ThreadPoolExecutor as TP
Image.MAX_IMAGE_PIXELS=None
M,P,K,D=sys.argv[1:5]
jobs=[]
def meso(n,i): Image.open(f'{M}/{n}.png').save(f'{D}/tex/meso{i}.webp',quality=84,method=5)
for i,n in enumerate(['conifer','broad','grass','alpine','red','sage','snow','slick']): jobs.append((meso,(n,i)))
def farm():
    f=Image.open(f'{M}/farm.png'); f.save(f'{D}/tex/farm4k.webp',quality=78,method=5); f.resize((2048,2048),Image.LANCZOS).save(f'{D}/tex/farm2k.webp',quality=84,method=5); Image.open(f'{M}/farm_trees.png').save(f'{D}/tex/farmtrees.png',optimize=True); shutil.copy(f'{M}/farm_houses.json',f'{D}/map/farm_houses.json')
jobs.append((farm,()))
# micro: R,G = tangent normal, B = brightness detail around 0.5
def micro(n,i):
    a=np.asarray(Image.open(f'{P}/{n}_diff.jpg').convert('RGB')).astype(np.float32)/255; l=(a**2.2)@np.array([.2126,.7152,.0722],np.float32); nr=np.asarray(Image.open(f'{P}/{n}_nor_gl.jpg').convert('RGB')).astype(np.float32)/255
    # remove the large-scale part so tiling stays quiet
    s=np.asarray(Image.fromarray(l).resize((8,8),Image.BOX).resize((1024,1024),Image.BICUBIC)); d=l/np.maximum(0.6*s+0.4*l.mean(),1e-3); d=np.clip(0.5*d**(1/1.6),0,1)
    o=np.stack([nr[...,0],nr[...,1],d],-1); Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(f'{D}/tex/micro{i}.jpg',quality=86,subsampling=0,keep_rgb=True,optimize=True)
for i,n in enumerate(['leafy_grass','forrest_ground_01','rock_face_03','cliff_side','gravelly_sand','snow_02','asphalt_02','brown_mud_leaves_01']): jobs.append((micro,(n,i)))
def ctl(n,bits):
    a=np.asarray(Image.open(f'{K}/{n}.ppm')); q=a.astype(np.int32)
    for c,b in enumerate(bits): st=1<<(8-b); q[...,c]=np.clip(((q[...,c]+st//2)//st)*st,0,255)
    Image.fromarray(q.astype(np.uint8)).save(f'{D}/map/{n}.webp',lossless=True,quality=100,method=5)
jobs+=[(ctl,('ctlA',(5,5,5))),(ctl,('ctlB',(5,6,4))),(ctl,('ctlC',(5,4,3)))]
def sdf(): Image.open(f'{K}/sdf.ppm').save(f'{D}/map/sdf.webp',lossless=True,quality=90,method=4)
jobs.append((sdf,()))
def height():
    d=open(f'{K}/height.res','rb').read(); n=len(d)//2; c=zlib.compressobj(9,zlib.DEFLATED,-15); o=c.compress(d[:n])+c.compress(d[n:])+c.flush(); open(f'{D}/map/height.bin','wb').write(o)
jobs.append((height,()))
with TP(4) as ex: list(ex.map(lambda j:j[0](*j[1]),jobs))
