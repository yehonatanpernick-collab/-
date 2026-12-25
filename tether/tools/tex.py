"""Tileable material layers. usage: python3 tex.py <out dir>. albedo.jpg / detail.jpg: N layers of S x S stacked; detail = normal.xy, roughness."""
import sys,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as gf
S=512; rng=np.random.default_rng(3); G=lambda a,s:gf(a,s,mode='wrap')
def fb(b=1.,o=8,lo=1):
    fx=np.fft.fftfreq(S)[:,None]*S; fy=np.fft.fftfreq(S)[None]*S; f=np.hypot(fx,fy); a=np.where((f>=lo),1/np.maximum(f,1)**(1+b),0)
    r=np.fft.ifft2(np.fft.fft2(rng.standard_normal((S,S)))*a).real; return (r-r.mean())/r.std()
def nm(h,k): dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(dx*dx+dy*dy+1); return -dx/l,dy/l
Y,X=np.mgrid[0:S,0:S]; AL=[];DT=[]
def lay(c,h,k,r):
    x,y=nm(h,k); AL.append(np.clip(c,0,1)); DT.append(np.clip(np.stack([x*.5+.5,y*.5+.5,np.broadcast_to(r,(S,S))],-1),0,1))
def bricks(cols,rows,m):
    r=Y*rows//S; off=(r%2)*.5; u=(X*cols/S+off)%cols; c=u.astype(int); fx=u%1;fy=(Y*rows/S)%1
    ex=np.minimum(fx,1-fx)*S/cols;ey=np.minimum(fy,1-fy)*S/rows; e=np.minimum(ex,ey)+fb(.5)*.5; return np.clip((e-m)/2.2,0,1),rng.random((rows,cols,3))[r,c]
g=lambda v:np.asarray(v)[None,None]
# 0 brick (8 across 1.8m, 24 courses)
e,q=bricks(8,24,1.0); t=.72+.42*q[...,:1]; n=fb(.6)[...,None]
c=g([.62,.62,.62])*t+n*.035; c=c*(1-(q[...,1:2]>.9)*.35); mort=g([.74,.72,.69])+n*.05
lay(c*e[...,None]+mort*(1-e[...,None]),G(e,.7)*1.+fb(.3)*.05,1.3,.86-.1*q[...,2]*e)
# 1 ashlar limestone
e,q=bricks(4,8,.6); n=fb(.9); s=fb(1.4,lo=2); st=G(np.clip(fb(.2),0,3),(26,1.2))
c=g([.8,.8,.8])*(1+.10*(q[...,:1]-.5))+(n*.022+s*.02-st*.03)[...,None]; lay(c*(.62+.38*e[...,None]),e*1.2+n*.06,1.0,.8)
# 2 concrete
n=fb(1.);p=np.clip(fb(.05)-2.4,0,1); s=fb(1.6,lo=1); c=g([.70,.70,.69])+(n*.03+s*.035-G(p,.8)*.35)[...,None]; lay(c,n*.12-G(p,.8)*1.5,.9,.82)
# 3 asphalt
a=fb(-.25);b=fb(1.3); cr=np.abs(fb(1.1,lo=3)); ck=np.clip(1-cr/.012,0,1)*(fb(1.5)>.5); sp=np.clip(a-1.1,0,2)
c=g([.36,.36,.37])+(a*.045+b*.028+sp*.10-G(ck,.8)*.2)[...,None]; lay(c,G(a,.7)*.45-G(ck,.8)*1.2,1.2,.86+b*.03)
# 4 roof gravel / tar
a=G(rng.standard_normal((S,S)),1.3);a/=a.std(); b=fb(1.5); c=g([.50,.49,.47])*(1+.20*a+.16*b)[...,None]; lay(c,a*.6,1.2,.93)
# 5 sidewalk: 1.5 m slabs, 2x2
n=fb(.8);b=fb(1.4,lo=1); fx=(X*2/S)%1;fy=(Y*2/S)%1; e=np.clip((np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))*S/2-.8)/1.6,0,1); q=rng.random((2,2))[Y*2//S,X*2//S]
gum=np.zeros((S,S)); 
for _ in range(26): x,y=rng.random(2)*S; gum=np.maximum(gum,np.clip(3.2-np.hypot((X-x),(Y-y)),0,1))
c=g([.66,.655,.64])*(1+.09*(q-.5)+n*.04+b*.05-gum*.35)[...,None]*(.45+.55*e[...,None]); lay(c,e*1.2+n*.07,1.,.84)
# 6 grass
a=G(rng.standard_normal((S,S)),(1.7,.55));a/=a.std();b=fb(1.3); c=np.stack([.30+.055*a+.045*b,.41+.075*a+.03*b,.17+.03*a],-1); lay(c,a*.7,1.3,.95)
# 7 metal panels / dark cladding
fx=(X*2/S)%1;fy=(Y*2/S)%1; e=np.clip((np.minimum(np.minimum(fx,1-fx),np.minimum(fy,1-fy))*S/2-.7)/1.2,0,1); n=G(rng.standard_normal((S,S)),(.4,14));n/=n.std(); c=g([.72,.72,.73])*(1+.018*n+.02*fb(1.5))[...,None]*(.4+.6*e[...,None]); lay(c,e*.8,.8,.38+.04*fb(1.2))
sv=lambda A,n,q:Image.fromarray((np.vstack(A)*255).astype(np.uint8)).save(f'{sys.argv[1]}/{n}.jpg',quality=q,subsampling=0)
sv(AL,'albedo',84); sv(DT,'detail',86)
