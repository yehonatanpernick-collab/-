"""Ray-marched skies (single scattering + volumetric clouds). usage: python3 sky.py <out dir>
Image: x = azimuth, y = elevation with e = 90deg*(1-y)^1.6 . Values stored as (c/(1+c))^(1/2.2)."""
import sys,numpy as np
from numba import njit,prange
from scipy.ndimage import gaussian_filter
from PIL import Image
W,H=2048,768
rng=np.random.default_rng(7)
def val(n,f):
    g=rng.random((f,f,f)).astype(np.float32); from scipy.ndimage import zoom
    x=np.arange(n)*f/n; i=x.astype(int); t=x-i; t=t*t*(3-2*t); j=(i+1)%f
    def ax(a,k):
        s=[None]*3; s[k]=slice(None); tt=t[tuple(s)]
        return np.take(a,i,k)*(1-tt)+np.take(a,j,k)*tt
    return ax(ax(ax(g,0),1),2)
def worley(n,f):
    p=rng.random((f,f,f,3)); c=(np.arange(n)+.5)*f/n; X=np.stack(np.meshgrid(c,c,c,indexing='ij'),-1); I=X.astype(int); d=np.full((n,)*3,9.,np.float32)
    for a in(-1,0,1):
        for b in(-1,0,1):
            for e in(-1,0,1):
                J=I+[a,b,e]; q=J+p[tuple(np.moveaxis(J%f,-1,0))]; d=np.minimum(d,((X-q)**2).sum(-1))
    return 1-np.sqrt(d)
n=128
base=.5*val(n,4)+.25*val(n,8)+.15*val(n,16)+.1*val(n,32)
w=.6*worley(n,6)+.27*worley(n,12)+.13*worley(n,24)
base=(base-base.min())/np.ptp(base); w=np.clip((w-w.min())/np.ptp(w),0,1)
shape=np.clip(base*.62+w*.5-.12,0,1).astype(np.float32); det=(.6*worley(n,16)+.4*worley(n,30)).astype(np.float32); det=(det-det.min())/np.ptp(det)
@njit(fastmath=True)
def tri(a,x,y,z):
    n=a.shape[0]; x=x%1*n;y=y%1*n;z=z%1*n; i=int(x);j=int(y);k=int(z);u=x-i;v=y-j;w=z-k;i%=n;j%=n;k%=n;I=(i+1)%n;J=(j+1)%n;K=(k+1)%n
    return ((a[i,j,k]*(1-u)+a[I,j,k]*u)*(1-v)+(a[i,J,k]*(1-u)+a[I,J,k]*u)*v)*(1-w)+((a[i,j,K]*(1-u)+a[I,j,K]*u)*(1-v)+(a[i,J,K]*(1-u)+a[I,J,K]*u)*v)*w
B0,B1=1300.,2900.
@njit(fastmath=True)
def dens(s,d,x,y,z,cov):
    h=(y-B0)/(B1-B0)
    if h<0 or h>1: return 0.
    big=tri(s,x/21000,.31,z/21000)
    q=tri(s,x/5200,y/5200,z/5200)*.75+big*.45
    prof=min(1,h/.1)*(1-h)**.55
    r=q*prof-(1-cov)
    if r<=0: return 0.
    r-= (1-tri(d,x/1300,y/1300,z/1300))*.13
    return max(0.,r)*4.5 if r<.22 else 1.
@njit(parallel=True,fastmath=True)
def render(W,H,s,d,sun,sc,amb,amb2,cov,bR,bM,I,night):
    out=np.zeros((H,W,3),np.float32); R0=6371e3; Rt=R0+6e4
    for yy in prange(H):
        el=np.pi/2*(1-(yy+.5)/H)**1.6; sy=np.sin(el); cy=np.cos(el)
        for xx in range(W):
            az=(xx+.5)/W*2*np.pi; dx=cy*np.cos(az);dz=cy*np.sin(az);dy=sy
            mu=dx*sun[0]+dy*sun[1]+dz*sun[2]
            # atmosphere
            b=R0*dy; tmax=-b+np.sqrt(b*b+Rt*Rt-R0*R0); N=22; oR=0.;oM=0.; L0=0.;L1=0.;L2=0.; pt=0.
            pr=.0597*(1+mu*mu); g=.78; pm=.1194*(1-g*g)*(1+mu*mu)/((2+g*g)*(1+g*g-2*g*mu)**1.5)
            for i in range(N):
                t1=tmax*((i+1)/N)**2; st=t1-pt; t=(t1+pt)/2; pt=t1
                X=dx*t;Y=R0+dy*t;Z=dz*t; r=np.sqrt(X*X+Y*Y+Z*Z); h=r-R0; hr=np.exp(-h/8000)*st; hm=np.exp(-h/1200)*st; oR+=hr;oM+=hm
                bb=X*sun[0]+Y*sun[1]+Z*sun[2]; q=-bb+np.sqrt(max(0,bb*bb-r*r+Rt*Rt)); lR=0.;lM=0.
                for j in range(7):
                    u=q*(j+.5)/7; a=X+sun[0]*u;bq=Y+sun[1]*u;c=Z+sun[2]*u; hh=max(0.,np.sqrt(a*a+bq*bq+c*c)-R0); lR+=np.exp(-hh/8000)*q/7; lM+=np.exp(-hh/1200)*q/7
                for k in range(3):
                    T=np.exp(-(bR[k]*(oR+lR)+bM*1.1*(oM+lM))); v=T*(hr*bR[k]*pr+hm*bM*pm)
                    if k==0:L0+=v
                    elif k==1:L1+=v
                    else:L2+=v
            c0=L0*I;c1=L1*I;c2=L2*I
            # soft multiple scattering fill
            f=.045*(1-.5*dy); c0+=amb[0]*f;c1+=amb[1]*f;c2+=amb[2]*f
            if night>0:
                gl=np.exp(-dy*5.5)*night; c0+=gl*.62;c1+=gl*.42;c2+=gl*.34
            # cirrus
            if dy>.03:
                t=8000/dy; X=dx*t;Z=dz*t; q=tri(s,X/60000,.7,Z/26000)*.7+tri(s,X/15000,.2,Z/5200)*.3; ci=max(0.,q-.5)*1.1*min(1,(dy-.03)*7)
                ph=.35+.9*max(0,mu)**6; c0+=(sc[0]*ph*.5-c0)*ci;c1+=(sc[1]*ph*.5-c1)*ci;c2+=(sc[2]*ph*.5-c2)*ci
            # cumulus
            if dy>.012:
                Rr=R0; ta=-R0*dy+np.sqrt((R0*dy)**2+2*R0*B0+B0*B0); tb=-R0*dy+np.sqrt((R0*dy)**2+2*R0*B1+B1*B1); tb=min(tb,ta+14000)
                NS=90; st=(tb-ta)/NS; T=1.; e0=0.;e1=0.;e2=0.; td=0.;tw=0.
                p1=.7*(1-.55)/(1+.3-1.1*mu)**1.5*.30; p1=.3+.55*max(0,mu)**8*2.2+.25*max(0,mu)**2
                j0=((xx*0.754877+yy*0.569840)%1.)
                for i in range(NS):
                    t=ta+(i+j0)*st; X=dx*t;Z=dz*t;Y=np.sqrt((R0+dy*t)**2+(cy*t)**2)-R0
                    D=dens(s,d,X+3000,Y,Z+900,cov)
                    if D<=0: continue
                    o=0.; u=40.
                    for j in range(6):
                        o+=dens(s,d,X+3000+sun[0]*u,Y+sun[1]*u,Z+900+sun[2]*u,cov)*u*.8; u*=1.75
                    li=(np.exp(-o*.011)+.35*np.exp(-o*.003))*p1*(1-.5*np.exp(-D*8)); hgt=(Y-B0)/(B1-B0)
                    a=1-np.exp(-D*st*.018); w=T*a; amt=.35+.65*hgt
                    e0+=w*(sc[0]*li+amb2[0]*amt);e1+=w*(sc[1]*li+amb2[1]*amt);e2+=w*(sc[2]*li+amb2[2]*amt); td+=w*t;tw+=w; T*=1-a
                    if T<.01: break
                if tw>0:
                    fa=np.exp(-((td/tw)/15000)**1.4); A=(1-T)*fa; c0=c0*(1-A)+e0*fa;c1=c1*(1-A)+e1*fa;c2=c2*(1-A)+e2*fa
            out[yy,xx,0]=c0;out[yy,xx,1]=c1;out[yy,xx,2]=c2
    return out
bR=np.array([5.8e-6,13.5e-6,33.1e-6])
def go(name,az,el,sc,amb,amb2,cov,bM,I,night=0):
    a,e=np.radians([az,el]); sun=np.array([np.cos(e)*np.cos(a),np.sin(e),np.cos(e)*np.sin(a)])
    o=render(W,H,shape,det,sun,np.array(sc),np.array(amb),np.array(amb2),cov,bR,bM,I,night)
    if night:
        k=rng.random((H,W)); el_=(1-(np.arange(H)+.5)/H)[:,None]**1.6; s=((k>.99935)*rng.random((H,W))**4*1.6*np.clip(el_*3-.3,0,1)).astype(np.float32); dark=np.clip(1-o.mean(-1)*5,0,1); o+=(gaussian_filter(s,.55)*2.2*dark)[...,None]
    o=np.concatenate([o[:,-8:],o,o[:,:8]],1); o=gaussian_filter(o,(.6,.6,0))[:,8:-8]
    if name=='gold':
        e_=(1-(np.arange(H)+.5)/H)[:,None,None]**1.6; k=np.exp(-e_*5); o=o*(1-k+k*np.array([1.22,.90,.80]))*np.array([1.05,.97,1.06])
    p=(o/(1+o))**(1/2.2); p=p*255+rng.random(p.shape)-.5
    Image.fromarray(np.clip(p,0,255).astype(np.uint8)).save(f'{sys.argv[1]}/sky_{name}.jpg',quality=90); print(name,o[int(H*.4):].mean((0,1)),o[:200].mean((0,1)))
go('gold',222,13,[5.2,2.9,1.45],[.55,.75,1.2],[.36,.42,.60],.60,6e-6,17)
go('day',222,46,[4.6,4.4,4.1],[.5,.9,1.7],[.42,.55,.78],.61,2.5e-6,15)
go('night',222,38,[.16,.19,.27],[.05,.09,.22],[.05,.045,.05],.58,3e-6,.12,.16)
