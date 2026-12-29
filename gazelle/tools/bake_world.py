"""Bakes the game world from real SRTM elevation (Judean Hills: Nahal Sorek, Har Eitan, Sataf).
usage: bake_world.py <dem dir with a.hgt=N31E035 b.hgt=N31E034> <out dir>"""
import numpy as np, heapq, json, sys
from scipy import ndimage as nd
from PIL import Image
src, out = sys.argv[1:3]
rng = np.random.default_rng(7)
import gzip
def pack(b,f): open(f'{out}/{f}','wb').write(gzip.compress(b,9))
LAT0, LON0 = 31.765, 35.107
MLA, MLO = 110880., 111320.*np.cos(np.radians(LAT0))
Y0 = 600.
D = np.hstack([np.fromfile(f'{src}/b.hgt','>i2').reshape(3601,3601)[:,:-1], np.fromfile(f'{src}/a.hgt','>i2').reshape(3601,3601)]).astype(np.float32)
D = D[int((32-31.95)*3600):int((32-31.58)*3600), int((34.90-34)*3600):int((35.32-34)*3600)]
D = nd.gaussian_filter(D, 1.1)
def dem(x, z, order=3):
    lat = LAT0 - z/MLA; lon = LON0 + x/MLO
    return nd.map_coordinates(D, [(31.95-lat)*3600, (lon-34.90)*3600], order=order, mode='nearest')
def grid(n, size):
    c = (np.arange(n)+.5)/n*size - size/2
    return np.meshgrid(c, c)
def fbm(n, base, octs, seed, gain=.5):
    r = np.random.default_rng(seed); a = np.zeros((n,n),np.float32); amp=1; f=base; tot=0
    for _ in range(octs):
        g = r.standard_normal((f+3,f+3)).astype(np.float32)
        k = np.linspace(1, f+1, n, endpoint=False)
        a += amp*nd.map_coordinates(g, np.meshgrid(k,k,indexing='ij'), order=3, mode='nearest'); tot+=amp*amp
        amp*=gain; f=min(f*2, n)
    return a/np.sqrt(tot)
# ---------- far field 32 km
NF, SF = 512, 32000.
fx, fz = grid(NF, SF); far = nd.gaussian_filter(dem(fx, fz), .4)
# ---------- hydrology on a 25 m grid, 16 km window
NH, SH = 640, 16000.
hx, hz = grid(NH, SH); H = dem(hx, hz).astype(np.float64)
filled = H.copy(); done = np.zeros_like(H, bool); parent = -np.ones(NH*NH, int); order=[]
pq=[]
for i in range(NH):
    for a,b in ((0,i),(NH-1,i),(i,0),(i,NH-1)):
        if not done[a,b]: done[a,b]=True; heapq.heappush(pq,(H[a,b],a*NH+b))
nb=[(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]
while pq:
    h,i=heapq.heappop(pq); order.append(i); a,b=divmod(i,NH)
    for da,db in nb:
        c,d=a+da,b+db
        if 0<=c<NH and 0<=d<NH and not done[c,d]:
            done[c,d]=True; filled[c,d]=max(H[c,d],h+.01); parent[c*NH+d]=i; heapq.heappush(pq,(filled[c,d],c*NH+d))
acc=np.full(NH*NH,(SH/NH)**2)
for i in reversed(order):
    if parent[i]>=0: acc[parent[i]]+=acc[i]
A=acc.reshape(NH,NH)/1e6
S=4096.; R=S/2
inside=(abs(hx)<R)&(abs(hz)<R)
def trace(i, stop):
    p=[i]
    while True:
        a,b=divmod(p[-1],NH); best=None
        for da,db in nb:
            c,d=a+da,b+db
            if 0<=c<NH and 0<=d<NH and parent[c*NH+d]==p[-1] and (best is None or acc[c*NH+d]>acc[best]): best=c*NH+d
        if best is None or acc[best]/1e6<stop: return p
        p.append(best)
ring=(abs(hx)<R+300)&(abs(hz)<R+300)
j=int(np.argmax(np.where(ring,A,0))); print('sorek basin km2',A.flat[j])
main=trace(j,1.)
used=set(main); tribs=[]
cand=[int(k) for k in np.argsort(-acc) if A.flat[k]>.22 and ring.flat[k]]
for k in cand:
    if k in used or parent[k] not in used: continue
    t=trace(k,.10); used.update(t)
    if len(t)>9 and len(tribs)<34: tribs.append([int(parent[k])]+t)
def poly(p, sm, step=4.):
    x=hx.flat[p]; z=hz.flat[p]; keep=(abs(x)<R+280)&(abs(z)<R+280)
    x,z=x[keep],z[keep]
    if len(x)<4: return None
    x=nd.gaussian_filter1d(x,sm,mode='nearest'); z=nd.gaussian_filter1d(z,sm,mode='nearest')
    s=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(z)))]; t=np.arange(0,s[-1],step)
    x=np.interp(t,s,x); z=np.interp(t,s,z)
    mx=nd.gaussian_filter1d(np.random.default_rng(len(t)).standard_normal(len(t)),7)*14; tx=np.gradient(x); tz=np.gradient(z); l=np.hypot(tx,tz)+1e-6
    return x-tz/l*mx, z+tx/l*mx
# ---------- near field 4.096 km @ 2 m
N=2048; X,Z=grid(N,S); B=dem(X,Z).astype(np.float32)
B+=fbm(N,40,5,1)*1.1
gz,gx=np.gradient(nd.gaussian_filter(B,8),2.); slope0=np.degrees(np.arctan(np.hypot(gx,gz)))
# natural rock steps: alternating hard limestone/dolomite and soft marl beds
n1=fbm(N,10,4,2); n2=fbm(N,36,4,3); n3=fbm(N,150,3,33)
def stair(h,step,ph):
    t=h/step+ph; fl=np.floor(t); f=t-fl
    g=np.where(f<.72, f*.38, .72*.38+(1-.72*.38)*np.clip((f-.72)/.28,0,1)**1.0)
    return (fl+g-ph)*step
band=np.clip((slope0-7)/7,0,1)*np.clip((44-slope0)/12,0,1)
lith=np.clip(.62+.4*fbm(N,7,3,4),0,1)
L=band*lith*np.clip(.42+.75*n2,0,1)                # broken, intermittent outcrops - never continuous like farm terraces
T1=stair(B,6.2,n1*.20+n3*.05); T2=stair(B,2.9,n1*.16+n2*.12+n3*.07)
Hn=B+(T1-B)*L*.75; Hn=Hn+(stair(Hn,2.9,n1*.16+n2*.12+n3*.07)-Hn)*L*.62
ledge=np.clip(np.hypot(*np.gradient(Hn,2.))-np.tan(np.radians(slope0)),0,3)
Hn+=n3*.12
# channels
def carve(P,w,depth,bank):
    global Hn
    x,z=P; iz=((z+R)/2-.5); ix=((x+R)/2-.5)
    h=nd.map_coordinates(nd.gaussian_filter(Hn,3),[iz,ix],order=1,mode='nearest')
    if h[0]>h[-1]: x,z,h=x[::-1],z[::-1],h[::-1]          # now runs upstream
    h=np.minimum.accumulate(h[::-1])[::-1]                    # bed never rises downstream
    h=nd.gaussian_filter1d(h,4)
    m=np.ones((N,N),bool); lab=np.zeros((N,N),np.float32)
    ii=np.clip(iz.round().astype(int),-1,N); jj=np.clip(ix.round().astype(int),-1,N)
    iz=((z+R)/2-.5); ix=((x+R)/2-.5); ii=iz.round().astype(int); jj=ix.round().astype(int)
    ok=(ii>=0)&(ii<N)&(jj>=0)&(jj<N); m[ii[ok],jj[ok]]=False; lab[ii[ok],jj[ok]]=h[ok]
    d,idx=nd.distance_transform_edt(m,return_indices=True); d=d*2.
    bed=nd.gaussian_filter(lab[idx[0],idx[1]],2.)
    k=np.clip((d-w)/bank,0,1); k=k*k*(3-2*k)
    target=np.minimum(Hn, bed-depth+ np.clip(d-w*.4,0,None)*.10)
    Hn=np.where(d<w+bank, target+(Hn-target)*k, Hn)
    return x,z,h-depth,d
P=poly(main,2.2); mx,mz,my,dmain=carve(P,4.2,1.9,16)
paths=[dict(k='sorek',w=4.2,p=np.stack([mx,mz,my],1))]; dtr=np.full((N,N),1e4,np.float32)
for t in tribs:
    q=poly(t,1.6)
    if q is None or (np.maximum(abs(q[0]),abs(q[1]))<R).sum()<25: continue
    x,z,y,d=carve(q,1.1,.9,8); dtr=np.minimum(dtr,d); paths.append(dict(k='trib',w=1.1,p=np.stack([x,z,y],1)))
print('tribs',len(paths)-1)
Hn=nd.gaussian_filter(Hn,.45)
# springs: seepage where a tributary crosses the Moza marl level, as at Ein Sataf
springs=[]
def addspring(name,x,z,r):
    global Hn
    i,j=int((z+R)/2),int((x+R)/2); w=26; sl=np.s_[i-w:i+w,j-w:j+w]
    dd=np.hypot(X[sl]-x,Z[sl]-z); y=float(np.sort(Hn[sl][dd<r+1.5])[ (dd<r+1.5).sum()//3 ])
    ang=np.arctan2(Z[sl]-z,X[sl]-x); rr=r*(1+.18*np.sin(3*ang+x)+.1*np.sin(5*ang+z))
    bowl=y-.75*np.clip(1-(dd/rr)**2,0,1); k=np.clip((dd-rr)/9,0,1); k=k*k*(3-2*k)
    base=np.where(dd<rr,bowl,(y+.12)*(1-k)+Hn[sl]*k)
    Hn[sl]=base; springs.append(dict(name=name,x=round(float(x),1),z=round(float(z),1),y=round(y-.1-Y0,2),r=r))
def ll(la,lo): return (lo-LON0)*MLO,-(la-LAT0)*MLA
sx,sz=ll(31.7697,35.1262); addspring('עין סטף',sx,sz,5.)
taken=[(sx,sz)]
names=['']*5                                    # no people - no names
for pth in sorted(paths[1:],key=lambda q:-len(q['p'])):
    p=pth['p']; q=p[int(len(p)*.38)]
    if max(abs(q[0]),abs(q[1]))>1750 or min(np.hypot(q[0]-a,q[1]-b) for a,b in taken)<800 or not names: continue
    taken.append((q[0],q[1])); addspring(names.pop(0),float(q[0]),float(q[1]),float(rng.uniform(3.2,4.6)))
dsp=np.min([np.hypot(X-s['x'],Z-s['z']) for s in springs],0)
Hn=Hn.astype(np.float32)
# ---------- ecology
gz,gx=np.gradient(nd.gaussian_filter(Hn,5),2.); slope=np.degrees(np.arctan(np.hypot(gx,gz)))
north=gz/np.hypot(np.hypot(gx,gz),.08)          # +1 = faces north (z grows south, ground rises southward)
west=gx/np.hypot(np.hypot(gx,gz),.08)
twi=nd.zoom(np.log(A[int(NH/2-R/25):int(NH/2+R/25)+1,int(NH/2-R/25):int(NH/2+R/25)+1]*1e6),N/ (int(NH/2+R/25)+1-int(NH/2-R/25)),order=1)[:N,:N]
wet=np.clip((twi-8)/6,0,1)*.5+np.exp(-dmain/22)*.7+np.exp(-dtr/12)*.45+np.exp(-dsp/14)
wet=np.clip(nd.gaussian_filter(wet,2),0,1)
rock=np.clip(ledge*1.0+np.clip((slope-26)/16,0,1)*.55+np.clip(n2*.28-.12,0,.5)+.05,0,1)*(1-np.clip(wet*1.2-.5,0,.8))
rock=nd.gaussian_filter(rock,.7)
glade=fbm(N,14,3,5)                              # clearings: lightning fires and wild grazers
moist=.42+.36*north+.10*west+.35*wet+.12*np.clip((Hn-600)/150,-1,1)
dens=np.clip((moist+.24*glade-.16)*1.25,0,1)
dens*=np.clip(1-(slope-34)/14,.15,1)*np.clip((dmain-5)/5,0,1)*np.clip((dtr-1.5)/2,0,1)*np.clip((dsp-6)/5,0,1)
dens=nd.gaussian_filter(dens,3).astype(np.float32)
sp_x,sp_z=float(sx),float(sz)
tab=[] # x z species scale rot
SPEC=['oak','terebinth','arbutus','carob','pine','olive','boissieri','hawthorn','willow',   # 0-8 trees
      'mastic','rhamnus','cistus','sage','burnet','broom','bramble','cercis']              # 9-15 shrubs, 16 Judas tree
def samp(M,x,z): return M[np.clip(((z+R)/2).astype(int),0,N-1),np.clip(((x+R)/2).astype(int),0,N-1)]
def jitter(cell,keep):
    n=int(S/cell); c=(np.arange(n)+.5)*cell-R; x,z=np.meshgrid(c,c); x=x.ravel()+rng.uniform(-.48,.48,n*n)*cell; z=z.ravel()+rng.uniform(-.48,.48,n*n)*cell
    k=rng.random(n*n)<keep(x,z); return x[k],z[k]
el=lambda x,z:samp(Hn,x,z)
x,z=jitter(7.0,lambda x,z:np.clip(samp(dens,x,z),0,1)**1.35*.94*(1-.5*samp(rock,x,z)))
no,we,ww,ee,rr=samp(north,x,z),samp(west,x,z),samp(wet,x,z),el(x,z),samp(rock,x,z)
W=np.stack([ .60+.1*no, .20+.05*no, .05+.12*np.clip(no,0,1)*(ee>560), .09*np.clip(-no+.5,0,1)*(ee<600)+.015, .035+.05*(glade[0,0]>9)+0*no,
  .03+.05*np.clip(-no,0,1), .03+.13*np.clip(no,0,1)+.25*np.clip(ww-.45,0,1)*(no>-.1), .05+.03*ww, .9*np.clip(ww-.72,0,1)*(samp(dmain,x,z)<26), .02+.05*np.clip(no,0,1)],1)
clump=samp(fbm(N,9,2,11),x,z); W[:,4]+=.55*np.clip(clump-1.25,0,1)         # rare natural Aleppo pine stands
W=np.clip(W,0,None); W/=W.sum(1,keepdims=True); s=(W.cumsum(1)<rng.random(len(x))[:,None]).sum(1).clip(0,9); s=np.where(s==9,16,s)
sc=np.clip(rng.lognormal(0,.26,len(x)),.5,1.65)*(.82+.25*np.clip(samp(moist,x,z),0,1))
tab.append((x,z,s,sc))
print('trees',len(x),np.bincount(s,minlength=17))
x,z=jitter(4.0,lambda x,z:np.clip(.50-.34*samp(dens,x,z)+.12*samp(glade,x,z)-.1*samp(wet,x,z),.04,.8)*(samp(dmain,x,z)>5)*(samp(dsp,x,z)>6)*.62)
no,ww,de=samp(north,x,z),samp(wet,x,z),samp(dens,x,z)
W=np.stack([.10+.15*np.clip(-no,0,1)*(el(x,z)<640),.10+.25*de,.24+.05*no,.13+.06*no,.36-.25*no-.25*de,.13+0*no,1.6*np.clip(ww-.62,0,1)*(samp(dmain,x,z)<20)],1)
W=np.clip(W,0,None); W/=W.sum(1,keepdims=True); s=(W.cumsum(1)<rng.random(len(x))[:,None]).sum(1).clip(0,6)+9
tab.append((x,z,s,np.clip(rng.lognormal(0,.25,len(x)),.55,1.6))); print('shrubs',len(x),np.bincount(s-9))
# rocks: along ledge risers + scattered karren blocks
x,z=jitter(3.2,lambda x,z:np.clip(samp(ledge,x,z)*.55-.10,0,.75)+.03*samp(rock,x,z)+.10*(samp(dmain,x,z)<9)); s=np.full(len(x),32)+rng.integers(0,5,len(x))
tab.append((x,z,s,np.clip(rng.lognormal(-.25,.42,len(x)),.3,2.2))); print('rocks',len(x))
x,z,s,sc=[np.concatenate([t[i] for t in tab]) for i in range(4)]
# rocks follow the contour line
gzr,gxr=np.gradient(nd.gaussian_filter(Hn,2.5),2.); rot=np.where(s>=32,np.arctan2(samp(gxr,x,z),samp(gzr,x,z))+rng.normal(0,.35,len(x)),rng.uniform(0,2*np.pi,len(x)))%(2*np.pi)
TS=128; tile=((z+R)//TS).astype(int).clip(0,31)*32+((x+R)//TS).astype(int).clip(0,31); o=np.lexsort((s,tile))
rec=np.zeros(len(x),dtype=[('x','<i2'),('z','<i2'),('s','u1'),('c','u1'),('r','u1'),('v','u1')])
rec['x']=(x*15.9).round(); rec['z']=(z*15.9).round(); rec['s']=s; rec['c']=(sc*100).clip(0,255); rec['r']=(rot/(2*np.pi)*255); rec['v']=rng.integers(0,255,len(x)); rec=rec[o]
pack(rec.tobytes(),'plants.bin'); counts=np.bincount(tile,minlength=1024).tolist()
# ---------- maps
def u16(h,lo,hi,f):                             # second-order delta + gzip
    q=(np.clip((h-lo)/(hi-lo),0,1)*65535).round().astype(np.int64); d=np.diff(np.diff(q,axis=1,prepend=0),axis=0,prepend=0).astype('<i4')&0xffff
    q=d.astype('<u2'); b=q.view('u1').reshape(-1,2); pack(np.r_[b[:,0],b[:,1]].tobytes(),f)
lo,hi=float(Hn.min()-1),float(Hn.max()+1); flo,fhi=float(far.min()-1),float(far.max()+1)
u16(Hn,lo,hi,'height.bin'); u16(far,flo,fhi,'far.bin')
h2=lambda a:np.asarray(Image.fromarray(a.astype(np.float32)).resize((1024,1024),Image.BOX))
cover=np.clip(nd.gaussian_filter(dens,1.5),0,1)
# canopy occlusion from the trees actually planted
occ=np.zeros((1024,1024),np.float32); tr=(s<9)|(s==16); np.add.at(occ,(((z[tr]+R)/4).astype(int).clip(0,1023),((x[tr]+R)/4).astype(int).clip(0,1023)),sc[tr]); occ=np.clip(nd.gaussian_filter(occ,.95)*2.6,0,1)
m=np.stack([occ,h2(wet),h2(rock),h2(np.clip(.5+.22*glade,0,1))],-1)
pack((m*255).astype('uint8').transpose(2,0,1).tobytes(),'masks.bin')
json.dump(dict(size=S,n=N,lo=lo-Y0,hi=hi-Y0,farSize=SF,farN=NF,flo=flo-Y0,fhi=fhi-Y0,y0=Y0,lat=LAT0,lon=LON0,tile=TS,counts=counts,species=SPEC,springs=springs,
  streams=[dict(k=q['k'],w=q['w'],p=np.round(np.c_[q['p'][:,:2],q['p'][:,2]-Y0],2)[::2].tolist()) for q in paths]),open(f'{out}/world.json','w'),ensure_ascii=False,separators=(',',':'))
print('height',lo,hi,'far',flo,fhi,'slope mean',slope.mean(),'springs',springs)
# preview
sh=np.clip(.55+.5*(-np.gradient(Hn,2.)[1]*-.5+np.gradient(Hn,2.)[0]*.6),0,1)[::2,::2]
rgb=np.stack([sh*(.75-.5*occ),sh*(.7-.28*occ),sh*(.55-.42*occ)],-1); wv=(dmain[::2,::2]<5); rgb[wv]=[.2,.4,.9]; rgb[dtr[::2,::2]<2]=[.4,.6,.9]; rgb[dsp[::2,::2]<8]=[1,0,0]
Image.fromarray((rgb*255).astype('uint8')).save(sys.argv[3])
