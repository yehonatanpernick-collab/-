# two seamless maps of real high clouds, from photographs of whole skies (ambientCG, CC0)
import numpy as np, sys
from PIL import Image
D='/tmp/claude-0/s/279454832332/scratchpad/sky/k8/'; N=2560; OUT=1536
def box(z,n):
    n=int(n)|1; p=n//2
    for ax in (0,1):
        q=np.pad(z,[(p+1,p) if i==ax else (0,0) for i in (0,1)],mode='edge'); c=np.cumsum(q,axis=ax,dtype=np.float64); z=(np.take(c,range(n,c.shape[ax]),axis=ax)-np.take(c,range(0,c.shape[ax]-n),axis=ax))/n
    return z.astype(np.float32)
def blur(z,s):
    for _ in range(3): z=box(z,max(1,s*1.9))
    return z
def guided(z,r,e): # smooths grain, keeps edges
    m=box(z,2*r+1); v=np.maximum(box(z*z,2*r+1)-m*m,0); a=v/(v+e); b=m*(1-a); return box(a,2*r+1)*z+box(b,2*r+1)
def grid(z,n,pc):
    m=z.shape[0]//n; q=z[:m*n,:m*n].reshape(m,n,m,n).transpose(0,2,1,3).reshape(m,m,-1); q=np.percentile(q,pc,axis=2).astype(np.float32); return np.asarray(Image.fromarray(q).resize((z.shape[1],z.shape[0]),Image.BICUBIC))
def ss(x): x=np.clip(x,0,1); return x*x*(3-2*x)
yy,xx=np.mgrid[0:N,0:N].astype(np.float32)
load=lambda k: np.load(D+f'q{k}.npz')['rb'].astype(np.float32)
def tile(s,T):
    o=s.shape[0]-T; w=ss((np.arange(o)+.5)/o); a=s[:T,:].copy(); a[:o,:]=s[:o,:]*w[:,None]+s[T:,:]*(1-w[:,None]); b=a[:,:T].copy(); b[:,:o]=a[:,:o]*w[None,:]+a[:,T:]*(1-w[None,:]); return b
def save(C,n): im=Image.fromarray(C.astype(np.float32)).resize((OUT,OUT),Image.LANCZOS); u=(np.clip(np.asarray(im),0,1)*255+.5).astype('u1'); Image.fromarray(u).save(D+n+'.png'); return u
rb=guided(load('015'),2,2e-4); d=np.hypot(xx-1583,yy-1290); base=blur(grid(rb,160,3),110); a=np.clip((rb-base)/(.80-base),0,1)
w=ss((250-d)/150.); a=a*(1-w)+w*(.5*np.roll(a,360,axis=1)+.5*np.roll(a,460,axis=0)); a=np.clip(a-.03,0,1)/.97
C=tile(a[:2048,:2048],1664); u=save(C**.8,'ice'); print('ice',np.percentile(u,[5,25,50,75,95,99]))
rb=guided(load('062'),3,5e-4); lo=blur(grid(rb,128,4),90); hi=blur(grid(rb,128,97),90); a=np.clip((rb-lo)/np.maximum(hi-lo,.07),0,1); C=tile(a[700:2520,0:1820],1500); C=np.clip((C-.06)/.94,0,1); u=save(C,'flk'); print('flk',np.percentile(u,[5,25,50,75,95]))
