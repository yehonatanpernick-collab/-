// Rakia world generator. Builds a fictional 65.5 km archipelago: target relief -> stream-power erosion
// (multi-resolution, implicit) -> special landforms -> droplet erosion -> airports/lakes -> derived maps.
// Build: g++ -O3 -march=native -std=c++17 -pthread worldgen.cpp -o worldgen ;  ./worldgen outdir
#include <vector>
#include <queue>
#include <thread>
#include <functional>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <chrono>
#include <random>
#include "noise.h"
using namespace std;
static const double WORLD=65536.0; // metres
typedef vector<float> F;
static int NT=4;
static double T0; static double now(){ return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count(); }
static void logm(const char*m){ printf("[%6.1fs] %s\n",now()-T0,m); fflush(stdout); }
static void par(int n,function<void(int,int)> f){ vector<thread> t; int k=NT; for(int i=0;i<k;i++) t.emplace_back([=]{ f((long)n*i/k,(long)n*(i+1)/k); }); for(auto&x:t)x.join(); }
static inline double km(int i,int n){ return ((i+0.5)/n-0.5)*WORLD/1000.0; }

// ---------- layout (km, x east, z south) ----------
struct P2{double x,z;};
static double segDist(double x,double z,P2 a,P2 b,double&t){ double dx=b.x-a.x,dz=b.z-a.z; t=clampd(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1); double ex=x-(a.x+dx*t),ez=z-(a.z+dz*t); return sqrt(ex*ex+ez*ez); }
static double polyDist(double x,double z,const vector<P2>&p,double&along){ double best=1e9; along=0; double acc=0,tot=0; for(size_t i=0;i+1<p.size();i++) tot+=hypot(p[i+1].x-p[i].x,p[i+1].z-p[i].z); for(size_t i=0;i+1<p.size();i++){ double t; double L=hypot(p[i+1].x-p[i].x,p[i+1].z-p[i].z); double d=segDist(x,z,p[i],p[i+1],t); if(d<best){best=d;along=(acc+t*L)/tot;} acc+=L; } return best; }
static vector<P2> catmull(const vector<P2>&p,int sub){ vector<P2> o; int n=p.size(); for(int i=0;i<n-1;i++){ P2 a=p[max(0,i-1)],b=p[i],c=p[i+1],d=p[min(n-1,i+2)]; for(int k=0;k<sub;k++){ double t=(double)k/sub,t2=t*t,t3=t2*t; auto f=[&](double A,double B,double C,double D){ return 0.5*((2*B)+(-A+C)*t+(2*A-5*B+4*C-D)*t2+(-A+3*B-3*C+D)*t3); }; o.push_back({f(a.x,b.x,c.x,d.x),f(a.z,b.z,c.z,d.z)}); } } o.push_back(p.back()); return o; }
static vector<P2> RIDGE=catmull({{-14.5,-10.2},{-10,-13.4},{-5.5,-12.2},{-1.5,-14.6},{3.5,-13.2},{7.2,-15.6},{11,-13.6},{15,-15.8},{19,-12.6},{23,-12.4},{25.5,-8.4}},6);
static vector<P2> RIDGE2=catmull({{7.2,-15.6},{8.0,-11.5},{10.8,-8.6},{13.0,-6.4},{16.4,-5.6}},6);
static vector<P2> RIDGE3=catmull({{-5.5,-12.2},{-4.2,-9.6},{-6.4,-7.6}},6);
static vector<P2> FJORD=catmull({{-4.4,-26},{-3.2,-22.6},{-4.1,-19.8},{-1.9,-17.8},{-2.6,-15.8},{-0.2,-14.2}},8);
static vector<P2> FJORD2=catmull({{13.5,-27},{12.4,-23.4},{13.4,-20.6},{11.9,-18.4}},8);
static vector<P2> CANYON=catmull({{20.5,-4.5},{18.6,-1.2},{20.2,1.6},{17.2,3.4},{18.4,6.2},{14.6,7.6},{15.8,10.4},{12.2,11.6},{13.4,14.4},{10.6,16.2},{10.9,18.6},{9.2,21.5},{8.6,24}},8);
static vector<P2> CANYON2=catmull({{25.5,3.0},{23.2,4.6},{21.6,4.0},{18.4,6.2}},8);
static const P2 VOLC={-16.5,23.6};
static const P2 HORN={7.2,-15.4};
static double ell(double x,double z,double cx,double cz,double rx,double rz,double rot){ double c=cos(rot),s=sin(rot),dx=x-cx,dz=z-cz; double u=(dx*c+dz*s)/rx,v=(-dx*s+dz*c)/rz; double r=sqrt(u*u+v*v); return (1-r)*min(rx,rz); }
struct Site{ double T,c; double desert,alp,plain,volc,city; };
static double coastField(double x,double z){
  double wx=x+3.4*fbm(x*0.085,z*0.085,3,11)+1.5*fbm(x*0.26,z*0.26,3,23)+0.45*fbm(x*0.9,z*0.9,3,24), wz=z+3.4*fbm(x*0.085+40,z*0.085,3,12)+1.5*fbm(x*0.26+9,z*0.26,3,29)+0.45*fbm(x*0.9+5,z*0.9,3,30);
  double a=ell(wx,wz, 7,-12.0,23.0,9.6,0.05);
  double b=ell(wx,wz,-7.5, 3.0,16.0,12.0,-0.12);
  double c=ell(wx,wz,16.5, 6.5,10.5,12.5,0.18);
  double d=ell(wx,wz,-17.5,-5.0,8.6,7.0,0.55);
  double m=smax(smax(a,b,3.0),smax(c,d,1.5),2.5);
  m=max(m,ell(wx,wz,-3.0,17.0,3.2,4.0,0.3));              // southern cape
  m=min(m,-ell(wx,wz,-25.2,6.0,6.8,4.0,-0.5)+0.2);        // city bay
  m=smin(m,-ell(wx,wz,3.0,19.5,5.6,5.6,0.25),0.8);        // southern gulf
  m=smin(m,-ell(wx,wz,-12.0,18.6,4.2,3.4,-0.3),0.6);      // crescent bay
  m=smin(m,-ell(wx,wz,28.5,-3.0,5.0,2.2,0.2),0.6);        // eastern inlet
  m=max(m,ell(x+0.7*fbm(x*.4,z*.4,3,31),z+0.7*fbm(x*.4,z*.4+4,3,32),-20.3,11.4,5.0,2.9,0.2)); // airport peninsula
  double al; double f=polyDist(x+0.55*fbm(x*.5,z*.5,3,33),z+0.3*fbm(x*.5+3,z*.5,3,34),FJORD,al); m=min(m,(f-mixd(0.75,0.34,al))*1.0);
  f=polyDist(x+0.5*fbm(x*.5+8,z*.5,3,35),z,FJORD2,al); m=min(m,(f-mixd(0.7,0.28,al))*1.0);
  return m;
}
static Site site(double x,double z){
  Site s; s.c=coastField(x,z); double al;
  double wx=x+0.9*fbm(x*0.2,z*0.2,4,51), wz=z+0.9*fbm(x*0.2+7,z*0.2+3,4,52);
  double d1=polyDist(wx,wz,RIDGE,al); double al2; double d2=polyDist(wx,wz,RIDGE2,al2);
  double vary=0.93+0.16*pn(al*13.0,0.5,61)+0.22*fbm(x*0.35,z*0.35,4,62); double al3; double d3=polyDist(wx,wz,RIDGE3,al3);
  double core=exp(-pow(d1/4.0,2.0))*3750*vary; core=max(core,exp(-pow(d3/2.6,2.0))*mixd(3000,1400,al3)*vary); double core2=exp(-pow(d2/3.0,2.0))*mixd(2600,1500,al2)*(0.85+0.25*pn(al2*7,3.3,63));
  double foot=1650*exp(-pow(d1/8.6,2.0))*(0.72+0.85*fbm(x*0.24,z*0.24,5,64)+0.35*(ridged(x*0.16+2,z*0.16,3,65)-0.4));
  double alps=smax(smax(core,core2,350),foot,300);
  s.alp=sstep(350,1100,alps);
  // rolling hills and plains
  double hills=150+260*max(0.0,fbm(x*0.14+3,z*0.14,5,71)+0.25)+60*fbm(x*0.5,z*0.5,4,72);
  double plain=clampd(1.25*ell(x+1.2*fbm(x*.15,z*.15,3,73),z,-6.5,7.5,10.5,7.0,-0.1)/7.0+0.15,0,1); plain=sstep(0.05,0.55,plain);
  double plainH=52+40*fbm(x*0.22,z*0.22,4,74)+14*fbm(x*0.9,z*0.9,3,75)+55*sstep(5,-3,z);
  double T=mixd(hills,plainH,plain);
  s.plain=plain;
  T=smax(T,alps,120);
  // desert plateau in the south-east
  double ds=ell(x+3.6*fbm(x*.13,z*.13,3,81)+1.3*fbm(x*.5,z*.5,3,88),z+3.6*fbm(x*.13+5,z*.13,3,82)+1.3*fbm(x*.5+2,z*.5,3,89),18.2,7.4,10.6,12.0,0.12);
  s.desert=sstep(-1.6,1.6,ds);
  double plateau=930+230*fbm(x*0.15,z*0.15,4,83)+190*sstep(0,7,ds)+150*(ridged(x*0.33,z*0.33,3,83)-0.45); double scarp=sstep(0.2,2.6,ds+0.9*fbm(x*.6,z*.6,4,90)); plateau=mixd(330+120*fbm(x*.4,z*.4,3,91),plateau,scarp);
  double mz=sstep(3.0,-2.0,ds-4.2+0.0*x); // outer desert is lower with mesas
  double mesaN=fbm(x*0.42+11,z*0.42,3,84)+0.35*fbm(x*1.4,z*1.4,3,85);
  double mesa=290+440*sstep(0.13,0.20,mesaN)+120*sstep(0.30,0.36,mesaN)+55*fbm(x*.8,z*.8,4,86);
  double south=sstep(8.6,11.2,z+2.6*fbm(x*.3,z*.3,3,87))*sstep(9.0,12.0,x+1.5*fbm(x*.4,z*.4,3,92));
  double des=mixd(plateau,mesa,clampd(south,0,1));
  T=mixd(T,des,s.desert*(1-0.85*sstep(900,1900,alps)));
  (void)mz;
  // volcano
  double rv=hypot(x-VOLC.x,z-VOLC.z); double rvw=rv+0.35*fbm(x*.5,z*.5,4,91); double cone=pow(max(0.0,1-rvw/5.6),1.75)*2050; s.volc=sstep(6.3,5.0,rvw);
  double cv=5.4-rvw;
  // coast ramps: gentle in the west/south, cliffs along the alps and the desert
  double w=mixd(4.2,0.9,max(0.8*s.alp,s.desert)); double ramp=sstep(-0.05,w,s.c); double TT=T*mixd(ramp,pow(ramp,0.6),s.desert);
  TT=max(TT,26*sstep(0.0,0.7,s.c));
  if(cv>s.c){ s.c=cv; if(cv>0)TT=max(18.0*sstep(0,0.5,cv),cone); }
  s.T=s.c>0?TT:0;
  // canyon cut
  double ac; double cw=x+0.28*fbm(x*.9,z*.9,4,95), cz=z+0.28*fbm(x*.9+4,z*.9,4,96);
  double dc=polyDist(cw,cz,CANYON,ac); double ac2; double dc2=polyDist(cw,cz,CANYON2,ac2);
  auto prof=[&](double d,double bed,double wid){ d=d/wid; double y=bed+ (d<0.10?0: 210*sstep(0.10,0.24,d)+150*sstep(0.30,0.62,d)+230*sstep(0.55,0.80,d)+420*sstep(0.8,1.5,d)+6000*sstep(1.35,4.5,d)); return y; };
  double bed=mixd(560,-25,pow(ac,1.15)); double cutT=prof(dc,bed,1.18); double cutT2=prof(dc2,mixd(760,320,ac2),0.85);
  if(s.c>-0.5&&x>6) s.T=min(s.T,max(min(cutT,cutT2),-30.0));
  s.city=sstep(6.0,3.5,hypot(x+18.8,(z-1.2)*1.05));
  return s;
}

// ---------- stream power erosion ----------
struct Ero{ int n; double dx; vector<int> order,rec; vector<float> area; vector<uint8_t> vis; vector<float> fill; };
static const int OX[8]={1,1,0,-1,-1,-1,0,1},OY[8]={0,1,1,1,0,-1,-1,-1};
static void route(Ero&E,const F&h,const vector<uint8_t>&sea,const F*rain){
  int n=E.n,N=n*n; E.order.clear(); E.order.reserve(N); E.rec.assign(N,-1); E.area.assign(N,0); E.vis.assign(N,0); E.fill=h;
  typedef pair<float,int> PI; priority_queue<PI,vector<PI>,greater<PI>> q;
  for(int i=0;i<N;i++) if(sea[i]){ E.vis[i]=1; int x=i%n,y=i/n; bool edge=false; for(int k=0;k<8;k++){ int a=x+OX[k],b=y+OY[k]; if(a>=0&&b>=0&&a<n&&b<n&&!sea[b*n+a]){edge=true;break;} } if(edge)q.push({h[i],i}); }
  while(!q.empty()){ PI p=q.top(); q.pop(); int i=p.second; int x=i%n,y=i/n; if(!sea[i])E.order.push_back(i);
    for(int k=0;k<8;k++){ int a=x+OX[k],b=y+OY[k]; if(a<0||b<0||a>=n||b>=n)continue; int j=b*n+a; if(E.vis[j])continue; E.vis[j]=1; E.fill[j]=max(h[j],nextafterf(p.first,1e9f)+1e-4f); E.rec[j]=i; q.push({E.fill[j],j}); } }
  // steepest receiver among lower filled neighbours
  par((int)E.order.size(),[&](int s,int e){ for(int o=s;o<e;o++){ int i=E.order[o],x=i%n,y=i/n; float best=0; int br=E.rec[i]; for(int k=0;k<8;k++){ int a=x+OX[k],b=y+OY[k]; if(a<0||b<0||a>=n||b>=n)continue; int j=b*n+a; float sl=(E.fill[i]-E.fill[j])*((k&1)?0.70710678f:1.f)*(0.62f+0.76f*(float)h01(i,k,909)); if(sl>best){best=sl;br=j;} } E.rec[i]=br; } });
  double cell=E.dx*E.dx; for(size_t o=0;o<E.order.size();o++){ int i=E.order[o]; E.area[i]+= (float)(cell*(rain?(*rain)[i]:1.0)); }
  for(int o=(int)E.order.size()-1;o>=0;o--){ int i=E.order[o],r=E.rec[i]; if(r>=0)E.area[r]+=E.area[i]; }
}
static void spl(Ero&E,F&h,const F&T,const F&K,const vector<uint8_t>&sea,double r,const F*rain){
  route(E,h,sea,rain); int n=E.n;
  for(size_t o=0;o<E.order.size();o++){ int i=E.order[o],q=E.rec[i]; double rr=T[i]>h[i]?r:max(r,0.22); if(q<0){ continue; } int dx=abs(i%n-q%n),dy=abs(i/n-q/n); double dist=E.dx*((dx+dy==2)?1.41421356:1.0);
    double Fk=K[i]*sqrt((double)E.area[i])/dist; double hr=h[q]; if(hr>h[i]) { h[i]=(float)((h[i]+rr*T[i])/(1+rr)); if(h[i]<hr)h[i]=(float)(hr+1e-3); continue; }
    h[i]=(float)((h[i]+rr*T[i]+Fk*hr)/(1+Fk+rr)); }
}
static void talus(F&h,int n,double dx,const function<float(int)>&lim,const vector<uint8_t>&sea,int it){
  F d(n*n); for(int q=0;q<it;q++){ par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ int i=y*n+x; d[i]=0; if(sea[i])continue; float L=lim(i); float acc=0; for(int k=0;k<8;k++){ int a=x+OX[k],b=y+OY[k]; if(a<0||b<0||a>=n||b>=n)continue; int j=b*n+a; float dist=(float)dx*((k&1)?1.41421356f:1.f); float df=h[i]-h[j]; float m=L*dist; if(df>m)acc-=(df-m); m=lim(j)*dist; if(-df>m)acc+=(-df-m); } d[i]=acc*0.11f; } }); par(n*n,[&](int s,int e){ for(int i=s;i<e;i++)h[i]+=d[i]; }); } }
static void blur(F&h,int n,int rad,int pass,const vector<uint8_t>*mask=nullptr){ F t(n*n); for(int p=0;p<pass;p++){ par(n,[&](int s,int e){ for(int y=s;y<e;y++){ double ac=0; for(int k=-rad;k<=rad;k++)ac+=h[y*n+min(max(k,0),n-1)]; for(int x=0;x<n;x++){ t[y*n+x]=(float)(ac/(2*rad+1)); ac+=h[y*n+min(x+rad+1,n-1)]-h[y*n+max(x-rad,0)]; } } }); par(n,[&](int s,int e){ for(int x=s;x<e;x++){ double ac=0; for(int k=-rad;k<=rad;k++)ac+=t[min(max(k,0),n-1)*n+x]; for(int y=0;y<n;y++){ float v=(float)(ac/(2*rad+1)); if(!mask||(*mask)[y*n+x])h[y*n+x]=v; ac+=t[min(y+rad+1,n-1)*n+x]-t[max(y-rad,0)*n+x]; } } }); } }
static F up2(const F&a,int n){ // cubic upsample x2 (texel-centred)
  int m=n*2; F b((size_t)m*m); auto g=[&](int x,int y){ x=min(max(x,0),n-1); y=min(max(y,0),n-1); return a[(size_t)y*n+x]; };
  auto w=[&](float t,float*o){ o[0]=((-0.5f*t+1.f)*t-0.5f)*t; o[1]=(1.5f*t-2.5f)*t*t+1.f; o[2]=((-1.5f*t+2.f)*t+0.5f)*t; o[3]=(0.5f*t-0.5f)*t*t; };
  par(m,[&](int s,int e){ for(int y=s;y<e;y++){ float fy=(y+0.5f)*0.5f-0.5f; int iy=(int)floorf(fy); float wy[4]; w(fy-iy,wy); for(int x=0;x<m;x++){ float fx=(x+0.5f)*0.5f-0.5f; int ix=(int)floorf(fx); float wx[4]; w(fx-ix,wx); float v=0; for(int j=0;j<4;j++){ float r=0; for(int i=0;i<4;i++)r+=wx[i]*g(ix+i-1,iy+j-1); v+=r*wy[j]; } b[(size_t)y*m+x]=v; } } }); return b; }
static void droplets(F&h,int n,long count,const F&hard,uint32_t seed,const vector<uint8_t>&lock){
  const int R=2; par(NT,[&](int s,int e){ for(int th=s;th<e;th++){ mt19937 rng(seed+th*977); uniform_real_distribution<float> U(0,1);
    vector<array<int,2>> off; vector<float> wt; float ws=0; for(int y=-R;y<=R;y++)for(int x=-R;x<=R;x++){ float d=sqrtf(x*x+y*y); if(d<=R){ off.push_back({x,y}); float w=1-d/(R+0.5f); wt.push_back(w); ws+=w; } } for(auto&w:wt)w/=ws;
    for(long c=0;c<count/NT;c++){ float px=U(rng)*(n-8)+4,py=U(rng)*(n-8)+4; float dx=0,dy=0,sp=1,wa=1,sed=0; if(h[(size_t)(int)py*n+(int)px]<-2)continue;
      for(int life=0;life<48;life++){ int ix=(int)px,iy=(int)py; float fx=px-ix,fy=py-iy; size_t i=(size_t)iy*n+ix; float a=h[i],b=h[i+1],cc=h[i+n],d=h[i+n+1]; float gx=(b-a)*(1-fy)+(d-cc)*fy, gy=(cc-a)*(1-fx)+(d-b)*fx; float hh=a*(1-fx)*(1-fy)+b*fx*(1-fy)+cc*(1-fx)*fy+d*fx*fy;
        dx=dx*0.08f-gx*0.92f; dy=dy*0.08f-gy*0.92f; float l=sqrtf(dx*dx+dy*dy); if(l<1e-5f)break; dx/=l; dy/=l; float nx=px+dx,ny=py+dy; if(nx<3||ny<3||nx>=n-4||ny>=n-4)break; int jx=(int)nx,jy=(int)ny; float gx2=nx-jx,gy2=ny-jy; size_t j=(size_t)jy*n+jx; float nh=h[j]*(1-gx2)*(1-gy2)+h[j+1]*gx2*(1-gy2)+h[j+n]*(1-gx2)*gy2+h[j+n+1]*gx2*gy2; float dh=nh-hh;
        float cap=max(-dh,0.15f)*sp*wa*0.9f; if(sed>cap||dh>0){ float dep=dh>0?min(dh,sed):(sed-cap)*0.25f; sed-=dep; if(!lock[i]){ h[i]+=dep*(1-fx)*(1-fy); h[i+1]+=dep*fx*(1-fy); h[i+n]+=dep*(1-fx)*fy; h[i+n+1]+=dep*fx*fy; } }
        else { float er=min((cap-sed)*0.22f*hard[i],-dh); for(size_t k=0;k<off.size();k++){ size_t q=i+(long)off[k][1]*n+off[k][0]; if(!lock[q])h[q]-=er*wt[k]; } sed+=er; }
        sp=sqrtf(max(0.01f,sp*sp-dh*0.12f)); sp=min(sp,7.f); wa*=0.975f; px=nx; py=ny; if(hh<-4)break; } } } }); }


// ---------- rivers: smoothed vector network from the D8 routing ----------
struct Seg{ float ax,az,bx,bz,ha,hb,A; };
static vector<Seg> rivers(const Ero&E,const F*pla2048,float Athr,int smoothIt,bool meander){
  int n=E.n; vector<int> id(n*n,-1); vector<int> cells; for(int i:E.order) if(E.area[i]>Athr){ id[i]=(int)cells.size(); cells.push_back(i); }
  int m=cells.size(); vector<float> px(m),pz(m),qx(m),qz(m); vector<int> dn(m,-1),up(m,-1); vector<float> upA(m,0); vector<double> along(m,0);
  for(int k=0;k<m;k++){ int i=cells[k]; px[k]=(float)((i%n+0.5)/n-0.5)*WORLD; pz[k]=(float)((i/n+0.5)/n-0.5)*WORLD; int r=E.rec[i]; if(r>=0&&id[r]>=0){ dn[k]=id[r]; if(E.area[i]>upA[id[r]]){ upA[id[r]]=E.area[i]; up[id[r]]=k; } } }
  auto smooth=[&](int it){ for(int t=0;t<it;t++){ for(int k=0;k<m;k++){ if(dn[k]>=0&&up[k]>=0){ qx[k]=0.5f*px[k]+0.25f*(px[dn[k]]+px[up[k]]); qz[k]=0.5f*pz[k]+0.25f*(pz[dn[k]]+pz[up[k]]); } else {qx[k]=px[k];qz[k]=pz[k];} } px.swap(qx); pz.swap(qz); } };
  smooth(smoothIt);
  if(meander&&pla2048){ for(int k=0;k<m;k++) if(dn[k]>=0) along[k]=along[dn[k]]+hypot(px[k]-px[dn[k]],pz[k]-pz[dn[k]]); for(int k=0;k<m;k++){ qx[k]=px[k];qz[k]=pz[k]; if(dn[k]<0||up[k]<0)continue; int a=k,b=k; for(int q=0;q<6;q++){ if(dn[a]>=0)a=dn[a]; if(up[b]>=0)b=up[b]; } float tx=px[a]-px[b],tz=pz[a]-pz[b]; float l=hypotf(tx,tz)+1e-3f; tx/=l; tz/=l; float p=(*pla2048)[cells[k]]; double s2=along[k]; float amp=p*(230.f*(float)pn(s2/820.0,3.1,401)+110.f*(float)pn(s2/360.0,7.7,402)); amp*=(float)sstep(0,900,s2); qx[k]=px[k]-tz*amp; qz[k]=pz[k]+tx*amp; } px.swap(qx); pz.swap(qz); smooth(3); }
  vector<Seg> out; for(int k=0;k<m;k++) if(dn[k]>=0) out.push_back({px[k],pz[k],px[dn[k]],pz[dn[k]],E.fill[cells[k]],E.fill[cells[dn[k]]],E.area[cells[k]]}); else { int r=E.rec[cells[k]]; if(r>=0) out.push_back({px[k],pz[k],(float)((r%n+0.5)/n-0.5)*(float)WORLD,(float)((r/n+0.5)/n-0.5)*(float)WORLD,E.fill[cells[k]],E.fill[r],E.area[cells[k]]}); }
  return out; }
static void rasterSeg(const Seg&s,int n,float R,const function<void(size_t,float,float)>&f){ float dx=(float)(WORLD/n); auto ix=[&](float v){ return (int)floorf((v/(float)WORLD+0.5f)*n); }; int x0=max(0,ix(min(s.ax,s.bx)-R)),x1=min(n-1,ix(max(s.ax,s.bx)+R)),y0=max(0,ix(min(s.az,s.bz)-R)),y1=min(n-1,ix(max(s.az,s.bz)+R)); float ux=s.bx-s.ax,uz=s.bz-s.az; float l2=ux*ux+uz*uz+1e-6f; for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ float X=(x+0.5f)*dx-(float)WORLD/2,Z=(y+0.5f)*dx-(float)WORLD/2; float t=((X-s.ax)*ux+(Z-s.az)*uz)/l2; t=t<0?0:(t>1?1:t); float ex=X-s.ax-ux*t,ez=Z-s.az-uz*t; float d=sqrtf(ex*ex+ez*ez); if(d<=R)f((size_t)y*n+x,d,t); } }

// ---------- airports / flat zones ----------
struct Flat{ const char*name; double x,z,hdg,len,wid,elev,fall; double slope; }; // metres, hdg deg clockwise from north (runway axis)
static vector<Flat> FL={
  {"nova",    -20300, 11300, 78, 5200, 2100, 9,   900, 0},
  {"desert",   13500,  1900, 8, 3300, 700, -1,  620, 0},
  {"alpine",   12700, -10900, 128, 1250, 190, -1, 420, 0.045},
  {"coral",     9350, 25350, 118, 1500, 150, 3.4, 130, 0},
  {"valley",   -4300,  7900, 62, 1500, 320, -1,  420, 0},
  {"fjord",      760,-13480, 127, 820, 110, -1,  240, 0.085},
};
static void save(const string&f,const void*d,size_t b){ FILE*o=fopen(f.c_str(),"wb"); fwrite(d,1,b,o); fclose(o); }
int main(int argc,char**argv){
  T0=now(); string out=argc>1?argv[1]:"."; bool quick=argc>2&&string(argv[2])=="quick"; NT=max(1u,thread::hardware_concurrency());
  int n=512; double dx=WORLD/n; F h,T,K,rain; vector<uint8_t> sea;
  auto fields=[&](int m){ T.assign((size_t)m*m,0); K.assign((size_t)m*m,0); rain.assign((size_t)m*m,1); sea.assign((size_t)m*m,0); par(m,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<m;x++){ double X=km(x,m),Z=km(y,m); Site q=site(X,Z); size_t i=(size_t)y*m+x; double dd=WORLD/m; double det=q.alp*(260*fbm(X*0.8,Z*0.8,4,101))+ (1-q.alp)*(1-q.plain)*(1-q.desert)*60*fbm(X*0.9,Z*0.9,4,102)+q.desert*46*fbm(X*1.2,Z*1.2,4,103)+q.volc*90*fbm(X*1.1,Z*1.1,4,108); if(dd<100)det+=(q.alp*60+6*(1-q.plain)*(1-q.desert))*fbm(X*3.1,Z*3.1,3,104); if(dd<50)det+=(q.alp*26+2*(1-q.plain))*fbm(X*7.1,Z*7.1,3,105); sea[i]=q.c<=0; T[i]=sea[i]?0:(float)max(2.0,q.T+det*sstep(0,1.2,q.c)*(q.T>30?1:0.1)); double k=0.034*(1+0.5*fbm(X*.3,Z*.3,3,106)); k=mixd(k,0.046,q.alp); k=mixd(k,0.021*(1+0.6*fbm(X*.7,Z*.7,3,107)),q.desert); k=mixd(k,0.014,q.plain); k=mixd(k,0.020,q.volc); K[i]=(float)k; rain[i]=(float)mixd(1.0,0.35,q.desert); } }); };
  fields(n); h.assign((size_t)n*n,0); for(size_t i=0;i<h.size();i++)h[i]=sea[i]?0:T[i]*0.55f+h01(i%n,i/n,5)*2;
  Ero E; E.n=n; E.dx=dx; logm("erode 512"); for(int i=0;i<(quick?120:260);i++){ spl(E,h,T,K,sea,0.030,&rain); if(i%6==5)talus(h,n,dx,[&](int){return 0.72f;},sea,2); }
  for(int lev=0;lev<2;lev++){ h=up2(h,n); n*=2; dx=WORLD/n; fields(n); for(size_t i=0;i<h.size();i++){ if(sea[i])h[i]=0; else h[i]=max(0.5f,h[i]+(float)((h01(i%n,i/n,6+lev)-0.5)*3)); } E.n=n; E.dx=dx; char b[64]; snprintf(b,64,"erode %d",n); logm(b); int it=lev==0?(quick?30:90):(quick?8:36); for(int i=0;i<it;i++){ spl(E,h,T,K,sea,0.030,&rain); if(i%4==3)talus(h,n,dx,[&](int){return 0.85f;},sea,2); } }
  // now n==2048. widen valley floors around large rivers, then go to 4096
  route(E,h,sea,&rain); logm("valley floors");
  { F pl((size_t)n*n,0); vector<Seg> sg=rivers(E,&pl,5e6f,26,false); F best((size_t)n*n,1e9f);
    for(auto&q:sg){ float w=min(560.f,0.085f*sqrtf(q.A)); rasterSeg(q,n,w*2.4f,[&](size_t j,float d,float t){ float hr=q.ha+(q.hb-q.ha)*t; float u=d/w; float env=hr+(u<1?2.5f*u*u:2.5f+(d-w)*0.62f*(u-1)); if(env<best[j])best[j]=env; }); }
    for(size_t i=0;i<h.size();i++) if(!sea[i]&&best[i]<h[i]){ int x=i%n,y=i/n; double X=km(x,n),Z=km(y,n); double ds=ell(X,Z,18.2,7.4,11.5,13,0.12); float k=(float)(1-0.92*sstep(-1,1,ds)); h[i]+=(best[i]-h[i])*0.9f*k; } }
  F area2=E.area; vector<int> rec2=E.rec; 
  h=up2(h,n); n*=2; dx=WORLD/n; logm("fields 4096"); int N=n;
  F des((size_t)n*n),alp((size_t)n*n),pla((size_t)n*n),vol((size_t)n*n),cf((size_t)n*n); sea.assign((size_t)n*n,0);
  { int m=1024; F a[5]; for(auto&q:a)q.assign((size_t)m*m,0); par(m,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<m;x++){ Site q=site(km(x,m),km(y,m)); size_t i=(size_t)y*m+x; a[0][i]=q.desert;a[1][i]=q.alp;a[2][i]=q.plain;a[3][i]=q.volc;a[4][i]=q.c; } }); F*o[5]={&des,&alp,&pla,&vol,&cf}; for(int k=0;k<5;k++){ F t=up2(a[k],m); *o[k]=up2(t,m*2); } }
  par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n),Z=km(y,n); size_t i=(size_t)y*n+x; struct{double desert,alp,plain;} q={clampd(des[i],0,1),clampd(alp[i],0,1),clampd(pla[i],0,1)}; cf[i]+=(float)(0.05*fbm(X*3.5,Z*3.5,3,36)); sea[i]=cf[i]<=0; float v=h[i];
      double rough=q.alp*sstep(300,1500,v)*1.0; v+=(float)(rough*(34*(ridged(X*4.3,Z*4.3,4,201)-0.45)+9*fbm(X*17,Z*17,3,202))+(1-q.plain)*(1-q.desert)*(1-rough)*(7*fbm(X*5,Z*5,4,203))+q.plain*2.2*fbm(X*2.7,Z*2.7,3,204));
      if(q.desert>0.01){ // layered strata terraces
        double w=v+ 26*fbm(X*1.7,Z*1.7,4,205)+5*fbm(X*9,Z*9,3,206); static const double L[]={-60,0,70,120,210,255,360,400,520,580,690,735,860,905,1010,1060,1180,1300,1500}; double tv=w; for(int k=0;k<18;k++) if(w>=L[k]&&w<L[k+1]){ double t=(w-L[k])/(L[k+1]-L[k]); double s2; if(k&1) s2=sstep(0.08,0.92,t); else { s2= t<0.62? t*0.34/0.62 : 0.34+0.66*sstep(0.62,0.96,t);} tv=L[k]+s2*(L[k+1]-L[k]); break; } double st=q.desert*sstep(20,90,v)*(1-sstep(0.35,0.8,q.alp)); v=(float)mixd(v,v+(tv-w),0.92*st); v+=(float)(st*(2.5*fbm(X*13,Z*13,3,207))); }
      h[i]=v; } });
  // the horn: a landmark pyramid peak
  par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n)-HORN.x,Z=km(y,n)-HORN.z; double r=hypot(X,Z); if(r>2.3)continue; double a=atan2(Z,X)+0.25*fbm(X*1.2,Z*1.2,3,211); double fac=1.0+0.34*pow(fabs(cos(a*2+0.5)),0.7); double nse=70*fbm(X*2.2+3,Z*2.2,4,212)+110*(ridged(X*2.6,Z*2.6,3,213)-0.5)*sstep(0.05,0.8,r); double ph=4120-1000*pow(r,0.80)*1.62/fac+nse-900*sstep(1.2,2.3,r); size_t i=(size_t)y*n+x; h[i]=(float)smax(h[i],ph,90); } });
  // drown coasts a little, fjords a lot; add bathymetry
  logm("coast"); par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n),Z=km(y,n); size_t i=(size_t)y*n+x; double c=cf[i]; double v=h[i]-9*sstep(200,40,h[i]); 
      double sh=mixd(1.0,0.35,max((double)alp[i],(double)des[i])); double dist=-c; double b=-3.0-14*sstep(0,0.8/sh*0.7,dist)-22*sstep(0.5,2.6*sh,dist)-70*sstep(1.5*sh,5*sh+1,dist)-160*sstep(4,11,dist)+5*fbm(X*.8,Z*.8,4,221)+1.5*fbm(X*4,Z*4,3,222);
      if(c<=0) v=b; else if(c<0.5) v=mixd(min(b,v),v,sstep(-0.05,0.35,c));
      h[i]=(float)v; } });
  // volcano crater, coral atoll, skerries
  par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n),Z=km(y,n); size_t i=(size_t)y*n+x; double rv=hypot(X-VOLC.x,Z-VOLC.z)+0.05*fbm(X*2.5,Z*2.5,3,231); if(rv<0.95){ double t=rv/0.62; double cr=t<1? 1130+ (t<0.35?0: 360*pow((t-0.35)/0.65,1.5)) : 1490-(rv-0.62)*520; cr+=30*fbm(X*4,Z*4,3,232); h[i]=(float)(t<1?min((double)h[i],cr):mixd(cr,h[i],sstep(0.62,0.95,rv))); }
      // atoll: ring reef + islets + lagoon
      double ax=(X-6.3),az=(Z-27.2)*1.25; double ar=hypot(ax,az),an=atan2(az,ax); double rr=3.6+0.55*fbm(cos(an)*1.5+3,sin(an)*1.5,3,241)+0.2*fbm(X*1.3,Z*1.3,3,242); double d=ar-rr; if(ar<9.5){ double reef=exp(-pow(d/0.34,2)); double isl=sstep(0.05,0.32,fbm(cos(an)*2.6+1.3,sin(an)*2.6+4,3,243)+0.05); double lag=d<0? mixd(-3.2,-13,sstep(0.15,1.6,-d)): mixd(-3.5,-70,sstep(0.1,1.6,d)); double v=mixd(lag,-1.1+ (isl>0?isl*4.6:0),reef); v+=1.2*fbm(X*3,Z*3,4,244)+ (d<0?3.5*max(0.0,fbm(X*2.1,Z*2.1,4,245)):0); double w=sstep(9.4,5.2,ar); h[i]=(float)mixd(h[i],max(v,-60.0),w); }
      // three more sandy islets and the north-west skerries
      { double a=118*M_PI/180,ux=sin(a),uz=-cos(a),dx2=X-9.35,dz2=Z-25.35; double u=(dx2*ux+dz2*uz)/1.02,w2=(-dx2*uz+dz2*ux)/0.34; double r=pow(pow(fabs(u),2.6)+pow(fabs(w2),2.6),1/2.6)+0.30*fbm(X*2.0,Z*2.0,4,255); if(r<8){ double v=r<1?4.4*(1-pow(r,3.0))-0.8:-0.8-4*(r-1)-3.4*pow(r-1,2); h[i]=(float)max((double)h[i],v+0.5*fbm(X*5,Z*5,3,256)); } }
      static const double IS[][4]={{-3.5,27.5,0.75,7},{-6.2,25.2,0.5,5},{15.8,26.2,0.9,9},{13.0,29.4,0.55,6},{-9.6,29.3,0.45,5}}; for(auto&q:IS){ double r=hypot(X-q[0],Z-q[1])/q[2]+0.35*fbm(X*1.6,Z*1.6,4,251); if(r<9){ double v=q[3]*(1-r*r)-1.5; v=r<1?v:-1.5-7*(r-1)-3.4*pow(r-1,2); v+=0.7*fbm(X*4,Z*4,3,252); h[i]=(float)max((double)h[i],v); } }
      static const double SK[][4]={{-26.5,-20.5,0.8,95},{-24.9,-22.6,0.5,60},{-27.9,-18.4,0.45,48},{-25.6,-18.9,0.3,30}}; for(auto&q:SK){ double r=hypot(X-q[0],(Z-q[1]))/q[2]+0.5*fbm(X*2.2,Z*2.2,5,253); double v=r<1? q[3]*pow(1-r,0.55): -40*(r-1)*1.2; if(r<8)h[i]=(float)max((double)h[i],(r<1?v+4*fbm(X*9,Z*9,3,254):-22*(r-1)-6*pow(r-1,2))); } } });
  // lakes: {cx,cz,rx,rz,rot,level,depth}
  struct Lake{double x,z,rx,rz,rot,lev,dep;}; vector<Lake> LK={{-0.6,-5.0,4.4,1.1,-0.38,0,70},{16.9,-9.6,1.2,0.55,0.7,0,38},{-13.4,-4.4,1.5,0.9,0.4,0,25}};
  F lake((size_t)n*n,-9999.f); for(auto&L:LK){ vector<float> ring; for(int y=0;y<n;y+=3)for(int x=0;x<n;x+=3){ double X=km(x,n),Z=km(y,n); double e=ell(X,Z,L.x,L.z,L.rx,L.rz,L.rot); if(fabs(e)<0.05)ring.push_back(h[(size_t)y*n+x]); } sort(ring.begin(),ring.end()); L.lev=ring.empty()?100:ring[ring.size()*22/100]; 
    par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n),Z=km(y,n); double q=ell(X,Z,L.x,L.z,L.rx,L.rz,L.rot)+0.62*fbm(X*.8,Z*.8,5,261)*min(1.0,L.rz); size_t i=(size_t)y*n+x; if(q<-1.6)continue; if(q>0){ double b=L.lev-1-L.dep*sstep(0,0.55*L.rz,q); h[i]=(float)min((double)h[i],b); h[i]=(float)mixd(h[i],b,sstep(0.0,0.25,q)); lake[i]=L.lev; } else { double mn=L.lev+2.0+(-q)*9; h[i]=(float)max((double)h[i],mixd(h[i],mn,sstep(-1.5,-0.1,q))); double mx=L.lev+3+(-q)*900; h[i]=(float)min((double)h[i],mixd(h[i],min((double)h[i],mx),sstep(-0.6,0.0,q))); if(q>-0.25)lake[i]=L.lev; } } }); printf("lake %.1f %.1f level %.1f\n",L.x,L.z,L.lev); }
  // droplet erosion for crisp gullies (locked near flats)
  vector<uint8_t> lock((size_t)n*n,0); F hard((size_t)n*n,1); par(n*n,[&](int s,int e){ for(int i=s;i<e;i++){ hard[i]=(float)(0.9*mixd(1,0.28,des[i])*mixd(1,0.35,pla[i])); if(h[i]<1.5f||lake[i]>-9000)lock[i]=1; } });
  logm("droplets"); droplets(h,n,quick?6000000:26000000,hard,1234,lock);
  logm("talus"); talus(h,n,dx,[&](int i){ return des[i]>0.5f?2.6f:(alp[i]>0.5f?1.35f:0.8f); },sea,quick?2:6);
  // flatten airport zones
  logm("flats"); FILE*fj=fopen((out+"/flats.txt").c_str(),"w"); for(auto&f:FL){ double a=f.hdg*M_PI/180; double ax=sin(a),az=-cos(a); if(f.elev<0){ vector<float> v; for(int k=-20;k<=20;k++)for(int m=-3;m<=3;m++){ double X=f.x+ax*k*f.len/40-az*m*f.wid/6,Z=f.z+az*k*f.len/40+ax*m*f.wid/6; int xi=(int)((X/WORLD+0.5)*n),yi=(int)((Z/WORLD+0.5)*n); v.push_back(h[(size_t)yi*n+xi]); } sort(v.begin(),v.end()); f.elev=v[v.size()*45/100]; }
    par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n)*1000-f.x,Z=km(y,n)*1000-f.z; double u=X*ax+Z*az,v=-X*az+Z*ax; double du=max(0.0,fabs(u)-f.len/2),dv=max(0.0,fabs(v)-f.wid/2); double d=hypot(du,dv); if(d>f.fall)continue; double w=1-sstep(0,f.fall,d); double tgt=f.elev+f.slope*clampd(u,-f.len/2,f.len/2); size_t i=(size_t)y*n+x; h[i]=(float)mixd(h[i],tgt,d<24?1.0:w); if(lake[i]>-9000)lake[i]=-9999; } });
    fprintf(fj,"%s %.1f %.1f %.1f %.1f %.1f %.2f %.4f\n",f.name,f.x,f.z,f.hdg,f.len,f.wid,f.elev,f.slope); printf("flat %s elev %.1f\n",f.name,f.elev); } fclose(fj);
  // city terrace: gentle
  par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n),Z=km(y,n); double r=hypot(X+18.8,(Z-1.0)*1.1); double w=sstep(5.2,3.0,r); if(w<=0)continue; size_t i=(size_t)y*n+x; if(h[i]<2)continue; double tgt=6+14*sstep(0,3.5,cf[i])+1.5*fbm(X*.6,Z*.6,2,271); h[i]=(float)mixd(h[i],tgt,w*0.96); } });
  logm("rivers"); F rsdf((size_t)n*n,400.f); { int m=2048; F h2((size_t)m*m),pl((size_t)m*m); vector<uint8_t> s2((size_t)m*m); for(int y=0;y<m;y++)for(int x=0;x<m;x++){ size_t i=(size_t)(y*2)*n+x*2; h2[(size_t)y*m+x]=0.25f*(h[i]+h[i+1]+h[i+n]+h[i+n+1]); s2[(size_t)y*m+x]=h2[(size_t)y*m+x]<=0.3f; pl[(size_t)y*m+x]=pla[i]*(1-des[i]); }
    F r2((size_t)m*m,1); for(int y=0;y<m;y++)for(int x=0;x<m;x++)r2[(size_t)y*m+x]=(float)mixd(1.0,0.4,des[(size_t)(y*2)*n+x*2]); Ero Q; Q.n=m; Q.dx=WORLD/m; route(Q,h2,s2,&r2); save(out+"/area2048.f32",Q.area.data(),Q.area.size()*4);
    vector<Seg> sg=rivers(Q,&pl,1.3e7f,14,true); save(out+"/rivers.bin",sg.data(),sg.size()*sizeof(Seg)); printf("river segments %zu\n",sg.size());
    F carve((size_t)n*n,1e9f); for(auto&q:sg){ float hw=0.5f*(5.5f+3.9f*sqrtf(q.A*1e-6f)); rasterSeg(q,n,400.f,[&](size_t j,float d,float t){ float e=d-hw; if(e<rsdf[j])rsdf[j]=e; float hr=q.ha+(q.hb-q.ha)*t; float c2= e<0? hr-1.0f-1.6f*min(1.f,-e/8.f) : hr-1.0f+min(e*0.22f,6.f)+max(0.f,e-28.f)*0.55f; if(e<150&&c2<carve[j])carve[j]=c2; }); }
    for(size_t i=0;i<h.size();i++){ if(h[i]>0.2f&&carve[i]<h[i]&&lake[i]<-9000) h[i]=carve[i]; if(lake[i]>-9000)rsdf[i]=400; }
    // rivers must not cut runways
    for(auto&f:FL){ double a=f.hdg*M_PI/180,ax=sin(a),az=-cos(a); par(n,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<n;x++){ double X=km(x,n)*1000-f.x,Z=km(y,n)*1000-f.z; double u=X*ax+Z*az,v=-X*az+Z*ax; if(fabs(u)<f.len/2+60&&fabs(v)<f.wid/2+40){ size_t i=(size_t)y*n+x; h[i]=(float)(f.elev+f.slope*clampd(u,-f.len/2,f.len/2)); rsdf[i]=400; } } }); } }
  save(out+"/rsdf4096.f32",rsdf.data(),rsdf.size()*4);
  save(out+"/h4096.f32",h.data(),h.size()*4); save(out+"/lake4096.f32",lake.data(),lake.size()*4);
  auto half=[&](const F&a){ int m=2048; F b((size_t)m*m); for(int y=0;y<m;y++)for(int x=0;x<m;x++){ size_t i=(size_t)(y*2)*n+x*2; b[(size_t)y*m+x]=0.25f*(a[i]+a[i+1]+a[i+n]+a[i+n+1]); } return b; };
  F b; b=half(des); save(out+"/des.f32",b.data(),b.size()*4); b=half(alp); save(out+"/alp.f32",b.data(),b.size()*4); b=half(pla); save(out+"/pla.f32",b.data(),b.size()*4); b=half(vol); save(out+"/vol.f32",b.data(),b.size()*4); b=half(cf); save(out+"/coast.f32",b.data(),b.size()*4);
  FILE*lf=fopen((out+"/lakes.txt").c_str(),"w"); for(auto&L:LK)fprintf(lf,"%.3f %.3f %.3f %.3f %.3f %.3f\n",L.x,L.z,L.rx,L.rz,L.rot,L.lev); fclose(lf);
  logm("done"); (void)N; return 0; }
