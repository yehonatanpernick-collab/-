# Seamless farmland tile from a large aerial photo + tree mask + building list read from the same photo.
# usage: farm.py in.png outdir
import numpy as np, sys, json
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
im=np.asarray(Image.open(sys.argv[1]).convert('RGB').crop((0,0,4350,4350))).astype(np.float32); D=sys.argv[2]; N=4096; O=4350-N
def seam(e):
    h,w=e.shape; c=e.astype(np.float64).copy()
    for y in range(1,h):
        p=np.pad(c[y-1],1,constant_values=1e18); c[y]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
    r=np.zeros(h,int); r[-1]=int(np.argmin(c[-1]))
    for y in range(h-2,-1,-1): a=max(0,r[y+1]-1); b=min(w,r[y+1]+2); r[y]=a+int(np.argmin(c[y,a:b]))
    return r
def wrapx(a): # blend the far strip over the near strip along a min-error path
    L=a[:,:O].copy(); R=a[:,N:N+O]; r=seam(((L-R)**2).sum(2)); m=np.clip((np.arange(O)[None]-r[:,None])/3.0+0.5,0,1)[...,None]; out=a[:,:N].copy(); out[:,:O]=R*(1-m)+L*m; return out
t=wrapx(im); t=wrapx(t.transpose(1,0,2)).transpose(1,0,2); t=t[:N,:N]
# wrapx keeps height; second pass trims the other axis
lum=t.mean(2); rr,g,b=t[...,0],t[...,1],t[...,2]; sat=t.max(2)-t.min(2)
tree=((lum<86)&(g>=rr-2)&(g>b-14)).astype(np.float32)
tm=tree.reshape(1024,4,1024,4).mean((1,3))
k=np.ones(3)/3; sm=np.apply_along_axis(lambda v:np.convolve(np.pad(v,1,mode='wrap'),k,'valid'),0,tm); sm=np.apply_along_axis(lambda v:np.convolve(np.pad(v,1,mode='wrap'),k,'valid'),1,sm)
tm=np.clip((sm-0.34)/0.3,0,1); Image.fromarray((tm*255).astype(np.uint8)).save(D+'/farm_trees.png')
roof=(lum>186)&(sat<30); roof=roof.astype(np.uint8)
lab=np.zeros((N,N),np.uint8); H=[]; ys,xs=np.nonzero(roof); seen=bytearray(N*N); rf=roof.tobytes()
for y0,x0 in zip(ys.tolist(),xs.tolist()):
    i0=y0*N+x0
    if seen[i0]: continue
    st=[i0]; seen[i0]=1; comp=[]
    while st:
        i=st.pop(); comp.append(i)
        if len(comp)>4000: pass
        x=i%N
        for j in (i-1 if x else -1,i+1 if x<N-1 else -1,i-N,i+N):
            if 0<=j<N*N and rf[j] and not seen[j]: seen[j]=1; st.append(j)
    n=len(comp)
    if n<22 or n>1500: continue
    c=np.array(comp); X=(c%N).astype(float); Y=(c//N).astype(float); mx,my=X.mean(),Y.mean(); dx,dy=X-mx,Y-my
    a=0.5*np.arctan2(2*(dx*dy).mean(),(dx*dx).mean()-(dy*dy).mean()); u=dx*np.cos(a)+dy*np.sin(a); v=-dx*np.sin(a)+dy*np.cos(a); L=u.max()-u.min()+1; Wd=v.max()-v.min()+1
    if n/(L*Wd)<0.60 or L/Wd>4.5 or Wd<3.6: continue
    col=t[my.astype(int),mx.astype(int)]
    H.append([round(mx/N,5),round(my/N,5),round(L/N,6),round(Wd/N,6),round(float(a),3)])
print('buildings',len(H),'tree cover',float(tm.mean()).__round__(3))
json.dump(H,open(D+'/farm_houses.json','w'),separators=(',',':'))
Image.fromarray(np.clip(t,0,255).astype(np.uint8)).save(D+'/farm.png')
pv=t.copy(); pv[...,0]=np.maximum(pv[...,0],0)
from PIL import ImageDraw
p=Image.fromarray(np.clip(t,0,255).astype(np.uint8)); d=ImageDraw.Draw(p)
for (x,y,L,Wd,a) in H:
    ca,sa=np.cos(a),np.sin(a); q=[(x*N+ca*i*L*N/2-sa*j*Wd*N/2,y*N+sa*i*L*N/2+ca*j*Wd*N/2) for i,j in((1,1),(1,-1),(-1,-1),(-1,1))]; d.polygon(q,outline=(255,0,0))
ov=np.asarray(p).astype(np.float32); big=np.kron(tm,np.ones((4,4)))[...,None]; ov=ov*(1-0.5*big)+np.array([0,90,255])*0.5*big
Image.fromarray(ov.astype(np.uint8)).crop((1400,1500,2500,2300)).save(D+'/farm_check.jpg',quality=85)
q=np.roll(np.roll(t,N//2,0),N//2,1)[N//2-400:N//2+400,N//2-550:N//2+550]; Image.fromarray(np.clip(q,0,255).astype(np.uint8)).save(D+'/farm_seam.jpg',quality=85)
