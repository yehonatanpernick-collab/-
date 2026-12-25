"""Builds the hero, the pedestrians and their motion from MakeHuman (CC0) + CMU mocap BVH.
usage: python3 body.py <mpfb2/src/mpfb/data> <bvh dir> <out dir>"""
import sys,json,gzip,numpy as np
D,BV,OUT=sys.argv[1:4]
V=[];F=[];CUBE={};g=''
for l in open(D+'/3dobjs/base.obj'):
    s=l.split()
    if not s: continue
    if s[0]=='v': V.append([float(x) for x in s[1:4]])
    elif s[0]=='g': g=s[1]
    elif s[0]=='f' and g.startswith('joint'): CUBE.setdefault(g,set()).update(int(x.split('/')[0])-1 for x in s[1:])
    elif s[0]=='f' and g=='body': F.append([int(x.split('/')[0])-1 for x in s[1:]])
V0=np.array(V); NB=max(max(f) for f in F)+1
def tgt(v,p,w):
    try: fh=gzip.open(f'{D}/targets/{p}.target.gz','rt')
    except FileNotFoundError: print('missing',p); return
    for l in fh:
        s=l.split()
        if len(s)==4 and s[0][0]!='#': v[int(s[0])]+=w*np.array([float(x) for x in s[1:]])
rig=json.load(open(D+'/rigs/standard/rig.mixamo.json'))['bones']
wj=json.load(open(D+'/rigs/standard/weights.mixamo.json'))['weights']
sh=lambda n:n.replace('mixamorig:','')
order=[]
def add(n):
    order.append(n)
    for c in rig:
        if rig[c]['parent']==n: add(c)
add([n for n in rig if not rig[n]['parent']][0])
names=[sh(n) for n in order]; par=[-1 if not rig[n]['parent'] else order.index(rig[n]['parent']) for n in order]
ix={n:i for i,n in enumerate(names)}
tris=[]
for f in F:
    for k in range(1,len(f)-1): tris.append([f[0],f[k],f[k+1]])
tris=np.array(tris)
nb=[set() for _ in range(NB)]
for f in F:
    for a,b in zip(f,f[1:]+f[:1]): nb[a].add(b);nb[b].add(a)
mx=max(len(s) for s in nb); NI=np.array([list(s)+[-1]*(mx-len(s)) if s else [i]+[-1]*(mx-1) for i,s in enumerate(nb)])
def smooth(v,amt,it):
    P=v.copy(); m=(NI>=0)[...,None]
    for _ in range(it):
        a=(P[NI]*m).sum(1)/m.sum(1); P+= (a-P)*amt[:,None]
    return P
def normals(v,t):
    n=np.zeros_like(v); c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    for k in range(3): np.add.at(n,t[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
W=np.zeros((NB,len(names)))
for n in order:
    for i,w in wj.get(n,[]):
        if i<NB: W[i,ix[sh(n)]]=w
def build(targets,height):
    v=V0.copy()
    for p,w in targets: tgt(v,p,w)
    def joint(b,e):
        j=rig[b][e]; return v[j['vertex_indices'] if 'vertex_indices' in j else list(CUBE[j['cube_name']])].mean(0)
    H=np.array([joint(n,'head') for n in order]); T=np.array([joint(n,'tail') for n in order])
    b=v[:NB]; lo=b[:,1].min(); s=height/(b[:,1].max()-lo)
    f=lambda p:(p-[0,lo,0])*s
    return f(b),f(H),f(T)
def chain(v,H,T,side,parts):
    pts=[H[ix[side+p]] for p in parts]+[T[ix[side+parts[-1]]]]
    best=np.full(len(v),1e9);t=np.zeros(len(v))
    for i in range(len(pts)-1):
        a,b=pts[i],pts[i+1];d=b-a;u=np.clip(((v-a)@d)/(d@d),0,1);q=np.linalg.norm(v-(a+u[:,None]*d),axis=1);m=q<best;best[m]=q[m];t[m]=i+u[m]
    return t
def limb(v,H,T):
    arm=np.zeros(len(v));leg=np.zeros(len(v))
    for s in('Left','Right'):
        wa=sum(W[:,ix[n]] for n in names if n.startswith(s) and ('Arm' in n or 'Hand' in n)); m=wa>.5
        arm=np.where(m,chain(v,H,T,s,['Arm','ForeArm','Hand']),arm)
        wl=sum(W[:,ix[s+n]] for n in('UpLeg','Leg','Foot','ToeBase')); m=wl>.5
        leg=np.where(m,chain(v,H,T,s,['UpLeg','Leg','Foot']),leg)
    return arm,leg
head=W[:,ix['Head']]; toes=W[:,ix['LeftToeBase']]+W[:,ix['RightToeBase']]+.6*(W[:,ix['LeftFoot']]+W[:,ix['RightFoot']])
def skin4(W):
    i=np.argsort(-W,axis=1)[:,:4]; w=np.take_along_axis(W,i,1); w/=np.maximum(w.sum(1,keepdims=True),1e-9); return i,w
def out(name,v,t,H,extra,Wx=W):
    n=normals(v,t); used=np.unique(t); mp=-np.ones(len(v),int); mp[used]=range(len(used)); t=mp[t]
    i,w=skin4(Wx[used]); 
    json.dump(dict(names=names,par=par,head=np.round(H,5).tolist(),pos=np.round(v[used],5).ravel().tolist(),nor=np.round(n[used],4).ravel().tolist(),ext=np.round(extra[used],4).ravel().tolist(),si=i.ravel().tolist(),sw=np.round(w,4).ravel().tolist(),idx=t.ravel().tolist()),open(f'{OUT}/{name}.json','w'))
    print(name,len(used),len(t))
# ---- hero
M='macrodetails/'
v,H,T=build([(M+'caucasian-male-young',1),(M+'universal-male-young-maxmuscle-averageweight',.72),(M+'universal-male-young-averagemuscle-averageweight',.28),(M+'proportions/male-young-maxmuscle-averageweight-idealproportions',.8)],1.82)
v=smooth(v,np.clip(head*1.1-.1,0,1)*.75,26)
v=smooth(v,np.clip(toes,0,1)*.6,16)
v=smooth(v,np.full(NB,.18),2)
arm,leg=limb(v,H,T); n=normals(v,tris); y=v[:,1]
infl=.003+.011*ss(1.30,1.36,arm)*(1-ss(1.93,1.99,arm))+.004*ss(1.55,1.58,arm)*(1-ss(1.80,1.83,arm))
infl+=.012*ss(1.40,1.45,leg)+.006*ss(.90,.97,leg)*(1-ss(1.10,1.17,leg))*np.clip(n[:,2]*2,0,1)
hy=H[ix['Hips'],1]; tor=(arm==0)&(leg<.12)
infl+=.010*np.where(tor,ss(hy+.01,hy+.02,y)*(1-ss(hy+.065,hy+.075,y)),0)
infl+=.009*head
v=v+n*infl[:,None]
sole=leg>1.9; v[:,1]=np.where(sole&(y<.03),np.minimum(v[:,1],-.004),v[:,1]); v[:,1]-=v[:,1].min(); 
# drop mouth/eye pockets: faces buried inside the head
c=v[tris].mean(1); hc=v[head>.9].mean(0); keep=~((head[tris].min(1)>.8)&(np.linalg.norm((c-hc)*[1.15,.8,.9],axis=1)<.062))
out('hero',v,tris[keep],H,np.stack([arm,leg,head],1))
HERO=(H,T)
# ---- pedestrians (region: 0 skin 1 top 2 trousers 3 shoes 4 hair)
def ped(name,tg,h,fem):
    v,H,T=build(tg,h); arm,leg=limb(v,H,T); n=normals(v,tris); y=v[:,1]; hy=H[ix['Hips'],1]; ny=H[ix['Neck'],1]
    hd=head>.5; hv=v[hd]; top=hv[:,1].max(); hz=hv[:,2].mean()
    hair=hd&((y>top-.055)|((v[:,2]<hz-.005)&(y>top-(.24 if fem else .17))))
    shirt=(arm>0)&(arm<1.92)|((arm==0)&(leg<.10)&~hd&(y>hy-.03)&(y<ny+.02))
    shoe=leg>1.93; tr=~shirt&~shoe&~hd&(arm==0)&(y<ny)
    r=np.zeros(NB);r[shirt]=1;r[tr]=2;r[shoe]=3;r[hair]=4
    amt=np.select([r==1,r==2,r==3,r==4],[.024,.016,.012,.022],0)
    v=smooth(v,np.select([r==1,r==2,r==3],[.5,.5,.5],.05),8); v=v+normals(v,tris)*amt[:,None]; v=smooth(v,np.full(NB,.2),2)
    out(name,v,tris,H,np.stack([r,r,r],1))
ped('pedm',[(M+'caucasian-male-young',.5),(M+'african-male-young',.5),(M+'universal-male-young-averagemuscle-averageweight',1)],1.78,False)
ped('pedf',[(M+'caucasian-female-young',.5),(M+'asian-female-young',.5),(M+'universal-female-young-averagemuscle-averageweight',1)],1.67,True)
# ---- motion
def qmul(a,b):
    w,x,y,z=np.moveaxis(a,-1,0);W_,X,Y,Z=np.moveaxis(b,-1,0)
    return np.stack([w*W_-x*X-y*Y-z*Z,w*X+x*W_+y*Z-z*Y,w*Y-x*Z+y*W_+z*X,w*Z+x*Y-y*X+z*W_],-1)
conj=lambda q:q*[1,-1,-1,-1]
def ax(a,d): q=np.zeros((len(d),4)); r=np.radians(d)/2; q[:,0]=np.cos(r); q[:,1+a]=np.sin(r); return q
def align(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);q=np.array([1+a@b,*np.cross(a,b)]);return q/np.linalg.norm(q)
def bvh(p):
    J=[];st=[];L=open(p).read().split('\n');i=0
    while 'MOTION' not in L[i]:
        s=L[i].split()
        if s and s[0] in('ROOT','JOINT'): J.append(dict(n=s[1],p=st[-1] if st else -1,ch=[]));st.append(len(J)-1)
        elif s and s[0]=='End': st.append(-9)
        elif s and s[0]=='OFFSET':
            if st[-1]>=0: J[st[-1]]['o']=np.array([float(x) for x in s[1:]])
            else: J[st[-2]]['e']=np.array([float(x) for x in s[1:]])
        elif s and s[0]=='CHANNELS': J[st[-1]]['ch']=s[2:]
        elif s and s[0]=='}': st.pop()
        i+=1
    X=np.array([[float(x) for x in l.split()] for l in L[i+3:] if l.strip()])[1:]
    c=0;root=None;G={}
    for k,j in enumerate(J):
        q=np.tile([1.,0,0,0],(len(X),1))
        for ch in j['ch']:
            if 'rotation' in ch: q=qmul(q,ax('XYZ'.index(ch[0]),X[:,c]))
            elif k==0:
                root=np.zeros((len(X),3)) if root is None else root; root[:,'XYZ'.index(ch[0])]=X[:,c]
            c+=1
        G[k]=q if j['p']<0 else qmul(G[j['p']],q)
    N={j['n']:k for k,j in enumerate(J)}
    kid=lambda k:next((j['o'] for j in J if j['p']==k and np.linalg.norm(j['o'])>.3),J[k].get('e'))
    return N,G,root,kid
MAP={'Hips':'Hips','Spine':'LowerBack','Spine1':'Spine','Spine2':'Spine1','Neck':'Neck','Head':'Head'}
for s in('Left','Right'):
    for b in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase'): MAP[s+b]=s+b
H,T=HERO
def clip(path,lo,hi):
    N,G,root,kid=bvh(path); fr=len(root); gl={}
    for b in names:
        if b in MAP and MAP[b] in N:
            k=N[MAP[b]]; A=np.array([1.,0,0,0])
            if b[:4] in('Left','Righ') and 'Hand' not in b and 'Toe' not in b and 'Shoulder' not in b:
                ch=[i for i in range(len(names)) if par[i]==ix[b]][0]; A=align(H[ch]-H[ix[b]],kid(k))
            if 'Hand' in b: A=glA[b.replace('Hand','ForeArm')]
            gl[b]=qmul(G[k],np.tile(A,(fr,1)))
            glA[b]=A
    q=np.zeros((fr,len(names),4));q[...,0]=1;GG=[None]*len(names)
    for i,b in enumerate(names):
        p=par[i]; GG[i]=gl.get(b, GG[p] if p>=0 else None)
        q[:,i]=GG[i] if p<0 else qmul(conj(GG[p]),GG[i])
    # heading -> +Z
    d=root[-1]-root[0]; h=np.arctan2(d[0],d[2]); R=ax(1,np.full(fr,-np.degrees(h))); q[:,0]=qmul(R,q[:,0])
    sp=np.linalg.norm(d[[0,2]])/fr*120; 
    # best loop
    best=(1e9,);mid=range(fr//6,fr//2,3); core=[i for i,b in enumerate(names) if b in MAP and 'Hand' not in b]
    for a in mid:
        for L in range(lo,hi,2):
            if a+L+4>=fr: break
            e=(1-np.abs((q[a,core]*q[a+L,core]).sum(-1))).sum()+(1-np.abs((q[a+4,core]*q[a+L+4,core]).sum(-1))).sum()
            if e<best[0]: best=(e,a,L)
    e,a,L=best; n=max(12,round(L/5)); O=[];Y=[]
    leglen=np.linalg.norm(kid(N['LeftUpLeg']))+np.linalg.norm(kid(N['LeftLeg'])); sc=(H[ix['LeftUpLeg'],1]-H[ix['LeftFoot'],1])/leglen
    for k in range(n):
        f=a+k*L/n; f0=int(f); w=max(0,(k/n-.8)/.2)*1.0; x=q[f0]; z=q[max(0,f0-L)] if f0-L>=0 else x
        z=np.where((x*z).sum(-1,keepdims=True)<0,-z,z); r=x*(1-w)+z*w; O.append(r/np.linalg.norm(r,axis=-1,keepdims=True)); Y.append((root[f0,1]-root[a:a+L,1].mean())*sc)
    print(path[-9:],'err %.4f len %d frames %d speed %.2f m/s'%(e,L,n,sp*sc))
    return dict(n=n,dur=L/120,speed=sp*sc,y=np.round(Y,4).tolist(),q=np.round(np.stack(O)[...,[1,2,3,0]],4).ravel().tolist())
glA={}
json.dump(dict(names=names,walk=clip(BV+'/02_01.bvh',90,170),run=clip(BV+'/09_01.bvh',60,110),jog=clip(BV+'/16_35.bvh',60,120)),open(OUT+'/motion.json','w'))
