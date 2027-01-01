# Turns aerial photo crops into seamless, statistically even ground tiles (toroidal image quilting, min-error seams).
# usage: quilt.py out.png size seed src.png:x0,y0,x1,y1 [src2...]
import numpy as np, sys
from PIL import Image
out,size,seed=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); rng=np.random.default_rng(seed)
def box(a,r):
    for ax in (0,1):
        p=np.pad(a,[(r+1,r) if k==ax else (0,0) for k in range(a.ndim)],mode='reflect'); c=np.cumsum(p,ax,dtype=np.float64)
        n=a.shape[ax]; i=np.arange(n); hi=np.take(c,i+2*r+1,ax); lo=np.take(c,i,ax); a=((hi-lo)/(2*r+1)).astype(np.float32)
    return a
srcs=[]
for s in sys.argv[4:]:
    f,c=s.rsplit(':',1); x0,y0,x1,y1=map(int,c.split(',')); im=np.asarray(Image.open(f).convert('RGB').crop((x0,y0,x1,y1))).astype(np.float32)
    lum=im.mean(2,keepdims=True); low=box(box(lum,42),42); im=im*np.clip(lum.mean()/np.maximum(low,8),0.55,1.9); lc=box(box(im,70),70); im=im-0.6*(lc-im.mean((0,1)))  # even out large-scale light and hue
    srcs.append(np.clip(im,0,255))
m=np.mean([s.mean((0,1)) for s in srcs],0); srcs=[s-s.mean((0,1))+m for s in srcs]
B=176; O=48; K=size//(B-O); S=size//K; B=S+O
T=np.zeros((size,size,3),np.float32); W=np.zeros((size,size),np.float32)
gl=[np.percentile(s.mean(2),[3,97]) for s in srcs]; sd=np.mean([s.mean(2).std() for s in srcs])
def seam(e): # e: h x w cost, path from top to bottom; returns column index per row
    h,w=e.shape; c=e.copy()
    for y in range(1,h):
        p=np.pad(c[y-1],1,constant_values=1e18); c[y]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
    r=np.zeros(h,int); r[-1]=int(np.argmin(c[-1]))
    for y in range(h-2,-1,-1):
        a=max(0,r[y+1]-1); b=min(w,r[y+1]+2); r[y]=a+int(np.argmin(c[y,a:b]))
    return r
used=[]
for j in range(K):
    for i in range(K):
        ys=(np.arange(B)+j*S)%size; xs=(np.arange(B)+i*S)%size; cur=T[np.ix_(ys,xs)]; wt=W[np.ix_(ys,xs)]
        best=None
        for t in range(260):
            k=int(rng.integers(len(srcs))); s=srcs[k]; y=int(rng.integers(0,s.shape[0]-B)); x=int(rng.integers(0,s.shape[1]-B)); p=s[y:y+B,x:x+B]
            q=p[::4,::4]; d=((q-cur[::4,::4])**2).sum(2)*wt[::4,::4]; c=d.sum()/max(1,wt[::4,::4].sum())
            l=q.mean(2); c+=6*(l.mean()-m.mean())**2+2.5*(l.std()-sd)**2; c+=sum(900*np.exp(-((y-a)**2+(x-b)**2)/3600.) for (kk,a,b) in used if kk==k)
            if best is None or c<best[0]: best=(c,k,y,x)
        _,k,y,x=best; used.append((k,y,x)); p=srcs[k][y:y+B,x:x+B]; e=((p-cur)**2).sum(2); M=np.ones((B,B),np.float32)
        def side(ax,flip):
            E=e if ax==0 else e.T; w=wt if ax==0 else wt.T
            if flip: E=E[:,::-1]; w=w[:,::-1]
            if w[O//2:-O//2,:O].mean()<0.98: return np.ones((B,B),np.float32)
            r=seam(E[:,:O].astype(np.float64)); m2=np.clip((np.arange(B)[None,:]-r[:,None])/3.0+0.5,0,1).astype(np.float32)
            if flip: m2=m2[:,::-1]
            return m2 if ax==0 else m2.T
        M=side(0,False)*side(0,True)*side(1,False)*side(1,True); M=np.where(wt>0,M,1.0)[...,None]
        T[np.ix_(ys,xs)]=cur*(1-M)+p*M; W[np.ix_(ys,xs)]=1
Image.fromarray(np.clip(T,0,255).astype(np.uint8)).save(out); print(out,T.mean((0,1)).round(1),T.std((0,1)).round(1))
