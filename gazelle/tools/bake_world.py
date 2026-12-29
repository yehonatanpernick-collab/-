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
n4=fbm(N,62,4,44); gap=np.clip((n4+.5*n2-.10)*2.6,0,1); gap=gap*gap*(3-2*gap)
L=band*lith*np.clip(.42+.75*n2,0,1)*gap            # short broken outcrops at wandering heights: continuous level benches would be farm terraces, which are man-made
W1=n1*1.5+n2*.85+n4*.55+n3*.16; T1=stair(B,6.2,W1)
Hn=B+(T1-B)*L*.75; Hn=Hn+(stair(Hn,2.9,W1*1.7+n4*.4)-Hn)*L*.55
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
sx,sz=ll(31.7697,35.1262)
# Ein Sataf breaks out on the slope: trace its own natural run down to the Sorek (no tunnel, no pools)
def downhill(x,z):
    i=int((z+SH/2)/(SH/NH))*NH+int((x+SH/2)/(SH/NH)); p=[i]
    while p[-1] not in used and parent[p[-1]]>=0: p.append(int(parent[p[-1]]))
    return p
q=poly(downhill(sx,sz)[::-1],1.1); q=(np.r_[q[0],sx],np.r_[q[1],sz]); x,z,y,d=carve(q,.6,.4,4)
if np.hypot(x[0]-sx,z[0]-sz)<np.hypot(x[-1]-sx,z[-1]-sz): x,z,y=x[::-1],z[::-1],y[::-1]
dtr=np.minimum(dtr,d); paths.append(dict(k='trib',w=.6,p=np.stack([x,z,y],1)))
flows=[]                                        # (path index, point index, discharge 0-1, run in metres before it sinks into the gravel)
addspring('עין סטף',sx,sz,2.8); taken=[(sx,sz)]; flows.append((len(paths)-1,len(x)-1,1.,950.))
rs=np.random.default_rng(21)                     # the rest never had anyone to name them
for frac,gap,cap in ((.40,700,6),(.62,520,9)):   # perched springs come out where the marl beds cross the valleys, at two levels
    for pi,pth in sorted(enumerate(paths[1:-1],1),key=lambda q:-len(q[1]['p'])):
        p=pth['p']; n0=int(len(p)*frac); q=p[n0]
        if len(springs)>=cap or max(abs(q[0]),abs(q[1]))>1800 or min(np.hypot(q[0]-a,q[1]-b) for a,b in taken)<gap: continue
        taken.append((q[0],q[1])); addspring('',float(q[0]),float(q[1]),float(rs.uniform(1.5,2.5))); flows.append((pi,n0,float(rs.uniform(.35,.85)),float(rs.uniform(320,760))))
# perennial base flow along every channel: each spring feeds a brook that dwindles downstream; what is left joins the Sorek
for q in paths: q['b']=np.zeros(len(q['p']))
mp=paths[0]['p']
for pi,n0,q0,run in flows:
    p=paths[pi]['p'][:n0+1][::-1]; dd=np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,:2],axis=0).T))]; v=q0*np.clip(1-dd/run,0,1)**.6
    paths[pi]['b'][:n0+1]=np.maximum(paths[pi]['b'][:n0+1],v[::-1])
for q in paths[1:]:
    v=q['b'][0]
    if v>.05:
        e=q['p'][0]; j=int(np.argmin(np.hypot(mp[:,0]-e[0],mp[:,1]-e[1]))); dd=np.arange(j+1)[::-1]*4.; paths[0]['b'][:j+1]+=v*np.exp(-dd/360)
# the Sorek itself: strong springs upstream of the map (Moza, Lifta) fed it, and it is recorded as having run all year before the springs were pumped;
# a thread of water is left in the dry season, sinking into the gravel here and there and coming up again
th=nd.gaussian_filter1d(np.random.default_rng(9).standard_normal(len(mp)),11)*6; paths[0]['b']=np.clip(np.maximum(paths[0]['b'],.27*np.clip(1.15+th*.9,0,1)),0,1)
print('springs',[(round(q0,2),round(run)) for _,_,q0,run in flows],'brook km',sum((q['b']>.03).sum() for q in paths[1:])*.004,'sorek with base flow',(paths[0]['b']>.1).mean())
# deep scour pools of the Sorek hold water through the summer
pool=np.clip(nd.gaussian_filter1d(np.random.default_rng(5).standard_normal(len(mp)),4)*4.2-.75,0,1)
iz=((mp[:,1]+R)/2-.5); ix=((mp[:,0]+R)/2-.5); pz=np.zeros((N,N),np.float32); ok=(iz>=0)&(iz<N-1)&(ix>=0)&(ix<N-1); np.maximum.at(pz,(iz[ok].round().astype(int),ix[ok].round().astype(int)),pool[ok]); pz=nd.gaussian_filter(nd.grey_dilation(pz,5),1.1); Hn-=pz*.62
dper=np.full((N,N),1e4,np.float32); mk=np.ones((N,N),bool)
for q in paths:
    k=(q['b']>.12)&(np.maximum(abs(q['p'][:,0]),abs(q['p'][:,1]))<R-3); mk[((q['p'][k,1]+R)/2).astype(int),((q['p'][k,0]+R)/2).astype(int)]=False
dper=nd.distance_transform_edt(mk)*2.
dsp=np.min([np.hypot(X-s['x'],Z-s['z']) for s in springs],0)
Hn=Hn.astype(np.float32)
# ---------- ecology
gz,gx=np.gradient(nd.gaussian_filter(Hn,5),2.); slope=np.degrees(np.arctan(np.hypot(gx,gz)))
north=gz/np.hypot(np.hypot(gx,gz),.08)          # +1 = faces north (z grows south, ground rises southward)
west=gx/np.hypot(np.hypot(gx,gz),.08)
twi=nd.zoom(np.log(A[int(NH/2-R/25):int(NH/2+R/25)+1,int(NH/2-R/25):int(NH/2+R/25)+1]*1e6),N/ (int(NH/2+R/25)+1-int(NH/2-R/25)),order=1)[:N,:N]
wet=np.clip((twi-8)/6,0,1)*.36+np.exp(-dmain/22)*.7+np.exp(-dtr/12)*.20+np.exp(-dsp/14)*.9+np.exp(-dper/8)*.42
wet=np.clip(nd.gaussian_filter(wet,2),0,1)
rock=np.clip(ledge*1.0+np.clip((slope-26)/16,0,1)*.55+np.clip(n2*.28-.12,0,.5)+.05,0,1)*(1-np.clip(wet*1.2-.5,0,.8))
rock=nd.gaussian_filter(rock,.7)
glade=fbm(N,14,3,5)                              # clearings: lightning fires and wild grazers
moist=.42+.36*north+.10*west+.35*wet+.12*np.clip((Hn-600)/150,-1,1)
patch=fbm(N,58,4,46)                             # never cut nor grazed by flocks: closed maquis in groves, with glades between them
dens=np.clip((moist+.30*glade-.13)*1.45+.46*patch,0,1)
dens*=np.clip(1-(slope-34)/14,.15,1)*np.clip((dmain-5)/5,0,1)*np.clip((dtr-1.5)/2,0,1)*np.clip((dsp-6)/5,0,1)
dens=nd.gaussian_filter(dens,3).astype(np.float32)
rip=np.exp(-((dper-6)/6)**2); dens=np.maximum(dens,.80*rip)*np.clip((dper-1.6)/2,0,1)*np.clip((dsp-3.5)/3,0,1)     # gallery woodland along living water
sp_x,sp_z=float(sx),float(sz)
tab=[] # x z species scale rot
SPEC=['oak','terebinth','arbutus','carob','pine','olive','boissieri','hawthorn','willow','mastic','rhamnus','cistus','sage','burnet','broom','bramble','cercis',
  'cypress','tabor','atlantica','styrax','pear','almond','alaternus','phillyrea','laurel','ziziphus','fig','plane','celtis','viburnum','myrtle','vitex','oleander','spartium','rhus','rosa','smilax']   # order of js/species.js
ID={n:i for i,n in enumerate(SPEC)}; ROCK=64
def samp(M,x,z): return M[np.clip(((z+R)/2).astype(int),0,N-1),np.clip(((x+R)/2).astype(int),0,N-1)]
def jitter(cell,keep):
    n=int(S/cell); c=(np.arange(n)+.5)*cell-R; x,z=np.meshgrid(c,c); x=x.ravel()+rng.uniform(-.48,.48,n*n)*cell; z=z.ravel()+rng.uniform(-.48,.48,n*n)*cell
    k=rng.random(n*n)<keep(x,z); return x[k],z[k]
el=lambda x,z:samp(Hn,x,z)
x,z=jitter(5.8,lambda x,z:np.clip(samp(dens,x,z),0,1)**1.25*.94*(1-.5*samp(rock,x,z)))
no,we,ww,ee,rr,dn=samp(north,x,z),samp(west,x,z),samp(wet,x,z),el(x,z),samp(rock,x,z),samp(dens,x,z); C=lambda a:np.clip(a,0,1); so=C(-no)
dp,dm,ds=samp(dper,x,z),samp(dmain,x,z),samp(dsp,x,z); nz=lambda f,k:samp(fbm(N,f,2,k),x,z); marl=C(nz(8,12)*.8+.35); dry=C(1.4-ww*1.6); bank=C(1.6-np.minimum(dp,dm*.55)/9)
TW=dict(oak=(.62+.12*no)*dry+.12, terebinth=(.17+.05*no)*dry+.03, arbutus=(.02+.16*C(no+.2)*marl*(ee>540))*dry, carob=.012+.12*C(so+.35)*C((640-ee)/90),
  pine=.004+.034*marl+.55*C(nz(9,11)-1.45)*marl*dry, olive=.012+.045*so*dry, boissieri=.008+.19*C(no)*C((ee-590)/110)+.04*C(no)*C(ww-.3), hawthorn=.05+.04*ww, willow=1.1*bank*(dp<16)+.9*C(ww-.72)*(dm<22),
  cercis=.015+.05*C(no), cypress=.0015+.10*C((rr-.42)*3)*C((ee-520)/60)*C(nz(7,14)+.2), tabor=.09*C((545-ee)/60)*C(1-rr*2), atlantica=.004+.022*C((ww-.25)*3)*C(1-rr*2), styrax=.035+.06*C(no),
  pear=.022+.02*C(1-dn), almond=.012+.055*so*C(1.2-dn), alaternus=.03+.05*rr, phillyrea=.018+.02*C(no), laurel=.10*C((no-.45)*2)*C((ww-.42)*3)*C(nz(9,15)+.3), ziziphus=.05*C((520-ee)/50)*so,
  fig=.9*np.exp(-ds/12)+.16*bank*(dp<14)+.03*C(rr-.6)*C(ww*2), plane=.55*bank*(dp<13)*C(nz(16,16)+.55), celtis=.05*C((ww-.4)*2)*C(no+.4),
  rhus=.004+.16*C(nz(26,18)-.55)*C(1.25-dn)*dry+.03*C(rr-.4))
TK=list(TW); W=np.stack([np.broadcast_to(TW[k],x.shape) for k in TK],1)
W=np.clip(W,0,None); W/=W.sum(1,keepdims=True); s=np.array([ID[k] for k in TK])[(W.cumsum(1)<rng.random(len(x))[:,None]).sum(1).clip(0,len(TK)-1)]
sc=np.clip(rng.lognormal(0,.26,len(x)),.5,1.65)*(.82+.25*np.clip(samp(moist,x,z),0,1))
tab.append((x,z,s,sc))
print('trees',len(x),{SPEC[i]:int(n) for i,n in enumerate(np.bincount(s,minlength=40)) if n})
scrub=fbm(N,110,4,47)                           # batha grows in patches
x,z=jitter(3.6,lambda x,z:np.clip(.62-.30*samp(dens,x,z)+.12*samp(glade,x,z)-.1*samp(wet,x,z)+.42*samp(scrub,x,z),.05,.92)*(samp(dmain,x,z)>5)*(samp(dsp,x,z)>3.5)*(samp(dper,x,z)>2.2)*.80+.45*np.exp(-((samp(dper,x,z)-5)/4)**2)*(samp(dper,x,z)>2.2))
no,ww,de,ee=samp(north,x,z),samp(wet,x,z),samp(dens,x,z),el(x,z); so=C(-no); dp,dm=samp(dper,x,z),samp(dmain,x,z); marl=C(nz(8,12)*.8+.35); dry=C(1.5-ww*1.6)
SW=dict(mastic=.10+.15*so*(ee<640), rhamnus=.10+.25*de, cistus=(.24+.05*no)*dry, sage=(.13+.06*no)*dry, burnet=(.36-.25*no-.25*de)*dry, broom=.13*dry, bramble=1.5*C(ww-.62)*((dm<20)|(dp<12)),
  viburnum=.05*C((no-.3)*2)*C(de*1.5)*C(nz(9,15)+.2), myrtle=.40*C(1.4-dp/7)*C(nz(20,17)), vitex=.75*C(1.3-dm/14)+.45*C(1.3-dp/7)*(ee<640), oleander=.28*C(1.3-np.minimum(dp,dm)/9)*C(nz(14,18)-.1)*(ee<600), spartium=.05*marl*dry*C(1.2-de),
  rosa=.004+.10*C((ww-.35)*2)*C(1.3-de)*C(nz(30,19)), smilax=.16*C(de*1.4-.45)*C(nz(34,20)+.25))
SK=list(SW); W=np.stack([np.broadcast_to(SW[k],x.shape) for k in SK],1)
W=np.clip(W,0,None); W/=W.sum(1,keepdims=True); s=np.array([ID[k] for k in SK])[(W.cumsum(1)<rng.random(len(x))[:,None]).sum(1).clip(0,len(SK)-1)]
tab.append((x,z,s,np.clip(rng.lognormal(0,.25,len(x)),.55,1.6))); print('shrubs',len(x),{SPEC[i]:int(n) for i,n in enumerate(np.bincount(s,minlength=40)) if n})
# rocks: along ledge risers + scattered karren blocks
x,z=jitter(3.2,lambda x,z:np.clip(samp(ledge,x,z)*.55-.10,0,.75)+.03*samp(rock,x,z)+.10*(samp(dmain,x,z)<9)); s=np.full(len(x),ROCK)+rng.integers(0,5,len(x))
tab.append((x,z,s,np.clip(rng.lognormal(-.25,.42,len(x)),.3,2.2))); print('rocks',len(x))
x,z,s,sc=[np.concatenate([t[i] for t in tab]) for i in range(4)]
# rocks follow the contour line
gzr,gxr=np.gradient(nd.gaussian_filter(Hn,2.5),2.); rot=np.where(s>=ROCK,np.arctan2(samp(gxr,x,z),samp(gzr,x,z))+rng.normal(0,.35,len(x)),rng.uniform(0,2*np.pi,len(x)))%(2*np.pi)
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
occ=np.zeros((1024,1024),np.float32); TR=np.array([ID[k] for k in TK]); tr=np.isin(s,TR); np.add.at(occ,(((z[tr]+R)/4).astype(int).clip(0,1023),((x[tr]+R)/4).astype(int).clip(0,1023)),sc[tr]); occ=np.clip(nd.gaussian_filter(occ,.95)*2.6,0,1)
m=np.stack([occ,h2(wet),h2(rock),h2(np.clip(.5+.22*glade,0,1))],-1)
pack((m*255).astype('uint8').transpose(2,0,1).tobytes(),'masks.bin')
json.dump(dict(size=S,n=N,lo=lo-Y0,hi=hi-Y0,farSize=SF,farN=NF,flo=flo-Y0,fhi=fhi-Y0,y0=Y0,lat=LAT0,lon=LON0,tile=TS,counts=counts,species=SPEC,springs=springs,
  streams=[dict(k=q['k'],w=q['w'],p=np.round(np.c_[q['p'][:,:2],q['p'][:,2]-Y0,q['b']],2)[::2].tolist()) for q in paths]),open(f'{out}/world.json','w'),ensure_ascii=False,separators=(',',':'))
print('height',lo,hi,'far',flo,fhi,'slope mean',slope.mean(),'springs',springs)
# preview
sh=np.clip(.55+.5*(-np.gradient(Hn,2.)[1]*-.5+np.gradient(Hn,2.)[0]*.6),0,1)[::2,::2]
rgb=np.stack([sh*(.75-.5*occ),sh*(.7-.28*occ),sh*(.55-.42*occ)],-1); wv=(dmain[::2,::2]<5); rgb[wv]=[.2,.4,.9]; rgb[dtr[::2,::2]<2]=[.4,.6,.9]; rgb[dsp[::2,::2]<8]=[1,0,0]
Image.fromarray((rgb*255).astype('uint8')).save(sys.argv[3])
