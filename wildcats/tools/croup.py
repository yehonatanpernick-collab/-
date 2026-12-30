# Rounds the rump of the cats in assets/<species>_body.json: the line of the back runs in one curve over the croup into the tail,
# instead of a flat back, a corner and a slope. Run it once, on the bodies as they came from the modelling step:
#   python3 croup.py <folder with the old *_body.json> <folder for the new ones> [species ...]
# FULL: fullness added behind the corner, FALL: how far the curve reaches down, AT: place of the corner where it cannot be measured
import json,base64,sys,numpy as np
NJ,NW=49,22
def body(k,d):
    b=base64.b64decode(json.load(open(f'{d}/{k}_body.json'))['bin']);h=6+NJ*3+NW*3;f=np.frombuffer(b,'<f4',h);n=(len(b)-h*4)//12;q=np.frombuffer(b,'<u2',n*3,h*4).reshape(-1,3).astype('f8');return f,f[:3]+q/65535*f[3:6],np.frombuffer(b,'i1',n*3,h*4+n*6).reshape(-1,3),np.frombuffer(b,'i1',n*3,h*4+n*9).reshape(-1,3)
FULL={'puma':.04,'lynx':.045};FALL={'puma':.24,'sand':.24};AT={'puma':1.93,'sand':1.52}
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def top(P,xs,ok):
    m=ok&(np.abs(P[:,2])<.075);return np.array([P[m&(np.abs(P[:,0]-x)<.03),1].max() if (m&(np.abs(P[:,0]-x)<.03)).any() else np.nan for x in xs])
def run(k,IN,OUT):
    f,P,N,G=body(k,IN);J=f[6:6+NJ*3].reshape(-1,3);f=f.copy()
    x0,x1=P[:,0].min(),P[:,0].max();xs=np.arange(x0,x1,.01);yb=np.median([P[np.abs(P[:,0]-x)<.03,1].max() for x in np.arange(1.0,1.4,.05)])
    T=top(P,xs,P[:,1]>.5*yb);g=np.isfinite(T);T=np.interp(xs,xs[g],T[g]);ker=lambda s:(lambda k:k/k.sum())(np.exp(-.5*(np.arange(-60,61)*.01/s)**2));pad=lambda y,s:np.convolve(np.pad(y,60,'edge'),ker(s),'valid')
    T=pad(T,.018);sl=np.gradient(T,.01);mean=lambda u,v:np.interp((u+v)/2,xs,np.convolve(sl,np.ones(int(round((v-u)/.01)))/int(round((v-u)/.01)),'same'))
    # the corner: where a flat back turns into a slope
    c=[(mean(x+.04,x+.22)-mean(x-.24,x-.04),x) for x in np.arange(1.35,x0+.75*(x1-x0),.01)];bend,xc=min(c);xc=AT.get(k,xc);yc=np.interp(xc,xs,T);after=xs>xc;xe=xs[after][np.argmax(T[after]<yc-FALL.get(k,.26))]
    S=pad(T,.10)+FULL.get(k,.05)*np.exp(-((xs-xc-.17)/.16)**2);w=sm(xc-.42,xc-.2,xs)*(1-sm(xe-.10,xe+.04,xs));Lp=T;D=(S-T)*w
    mid=.62*yb;d=lambda x,yv:np.interp(x,xs,D)*sm(0,1,(yv-mid)/np.maximum(np.interp(x,xs,Lp)-mid,.05))
    x,yv=P[:,0],P[:,1];ok=(yv>mid)&(x>xc-.45)&(x<xe+.08);dy=np.where(ok,d(x,yv),0);h=.004;gx=np.where(ok,(d(x+h,yv)-d(x-h,yv))/(2*h),0);gy=np.where(ok,(d(x,yv+h)-d(x,yv-h))/(2*h),0)
    Q=P.copy();Q[:,1]+=dy;n=N/127.;n2=n.copy();n2[:,1]=n[:,1]/(1+gy);n2[:,0]=n[:,0]-gx*n2[:,1];n2/=np.linalg.norm(n2,axis=1,keepdims=True)+1e-9;g=G/127.;l=np.linalg.norm(g,axis=1,keepdims=True);g2=g.copy();g2[:,1]=g[:,1]*(1+gy)+gx*g[:,0];g2*=l/(np.linalg.norm(g2,axis=1,keepdims=True)+1e-9)
    n2=np.where(ok[:,None],n2,n);g2=np.where(ok[:,None],g2,g)
    lo,sz=Q.min(0),Q.max(0)-Q.min(0);f[:3]=lo;f[3:6]=sz;q=np.round((Q-lo)/sz*65535).clip(0,65535).astype('<u2')
    bts=f.astype('<f4').tobytes()+q.tobytes()+np.round(n2*127).clip(-127,127).astype('i1').tobytes()+np.round(g2*127).clip(-127,127).astype('i1').tobytes();s=json.load(open(f'{IN}/{k}_body.json'));s['bin']=base64.b64encode(bts).decode();open(f'{OUT}/{k}_body.json','w').write(json.dumps(s,separators=(',',':')))
    return xc,xe,np.abs(dy).max()
if __name__=='__main__':
    for k in sys.argv[3:] or ['snow','lynx','puma','caracal','sand','leopard','cheetah','jaguar','ocelot','clouded']: print(k,'corner %.2f end %.2f moved %.3f'%run(k,sys.argv[1],sys.argv[2]))
