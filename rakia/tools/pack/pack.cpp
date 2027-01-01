// Rakia packer: raw world maps -> web maps (height residual planes, control maps, distance fields, roads, towns).
// Build: g++ -O3 -march=native -std=c++17 -pthread -I../worldgen pack.cpp -o pack ; ./pack worlddir outdir
#include <vector>
#include <queue>
#include <thread>
#include <functional>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <chrono>
#include "noise.h"
using namespace std;
typedef vector<float> F; static const double WORLD=65536.0; static const int N=4096,M=2048;
static int NT=4; static double T0; static double now(){ return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count(); }
static void logm(const char*m){ printf("[%6.1fs] %s\n",now()-T0,m); fflush(stdout); }
static void par(int n,function<void(int,int)> f){ vector<thread> t; for(int i=0;i<NT;i++) t.emplace_back([=]{ f((long)n*i/NT,(long)n*(i+1)/NT); }); for(auto&x:t)x.join(); }
static F load(const string&f,size_t n){ F a(n); FILE*i=fopen(f.c_str(),"rb"); if(!i){printf("missing %s\n",f.c_str());exit(1);} size_t r=fread(a.data(),4,n,i); if(r!=n){printf("short %s\n",f.c_str());exit(1);} fclose(i); return a; }
static void save(const string&f,const void*d,size_t b){ FILE*o=fopen(f.c_str(),"wb"); fwrite(d,1,b,o); fclose(o); }
static void ppm(const string&f,int w,int h,const vector<uint8_t>&d){ FILE*o=fopen(f.c_str(),"wb"); fprintf(o,"P6\n%d %d\n255\n",w,h); fwrite(d.data(),1,d.size(),o); fclose(o); }
static uint8_t u8(double v){ return (uint8_t)clampd(v*255+0.5,0,255); }
struct Flat{ string name; double x,z,h,len,wid,elev,slope; };
struct Town{ double x,z,r; int kind; string name; };     // metres
static F H,LK,RS;
static float hAt(double x,double z){ double fx=(x/WORLD+0.5)*N-0.5,fz=(z/WORLD+0.5)*N-0.5; int ix=(int)floor(fx),iz=(int)floor(fz); fx-=ix; fz-=iz; ix=min(max(ix,0),N-2); iz=min(max(iz,0),N-2); size_t i=(size_t)iz*N+ix; return (float)((H[i]*(1-fx)+H[i+1]*fx)*(1-fz)+(H[i+N]*(1-fx)+H[i+N+1]*fx)*fz); }
static float samp(const F&a,int n,double x,double z){ double fx=(x/WORLD+0.5)*n-0.5,fz=(z/WORLD+0.5)*n-0.5; int ix=(int)floor(fx),iz=(int)floor(fz); fx-=ix; fz-=iz; ix=min(max(ix,0),n-2); iz=min(max(iz,0),n-2); size_t i=(size_t)iz*n+ix; return (float)((a[i]*(1-fx)+a[i+1]*fx)*(1-fz)+(a[i+n]*(1-fx)+a[i+n+1]*fx)*fz); }

int main(int argc,char**argv){
  T0=now(); string W=argv[1],O=argv[2]; NT=max(1u,thread::hardware_concurrency());
  H=load(W+"/h4096.f32",(size_t)N*N); LK=load(W+"/lake4096.f32",(size_t)N*N); RS=load(W+"/rsdf4096.f32",(size_t)N*N);
  F des=load(W+"/des.f32",(size_t)M*M),alp=load(W+"/alp.f32",(size_t)M*M),pla=load(W+"/pla.f32",(size_t)M*M),vol=load(W+"/vol.f32",(size_t)M*M),cst=load(W+"/coast.f32",(size_t)M*M),area=load(W+"/area2048.f32",(size_t)M*M);
  vector<Flat> FL; { FILE*f=fopen((W+"/flats.txt").c_str(),"r"); char b[64]; Flat q; while(fscanf(f,"%63s %lf %lf %lf %lf %lf %lf %lf",b,&q.x,&q.z,&q.h,&q.len,&q.wid,&q.elev,&q.slope)==8){ q.name=b; FL.push_back(q);} fclose(f); }
  logm("loaded");
  // --- towns: wanted neighbourhoods, each snapped to the flattest dry place nearby
  vector<Town> TW={ {-18800,1000,4200,0,"nova-city"}, {-9500,11800,620,1,"t1"}, {-1200,12600,560,1,"t2"}, {-4800,3800,520,1,"t3"}, {-13500,14200,520,1,"t4"}, {3300,7600,520,1,"t5"}, {-7200,-2200,480,1,"lake"}, {5200,-1900,460,1,"t7"}, {-3200,17600,480,2,"cape"}, {12300,-8900,420,3,"alp"}, {-22800,-6200,460,2,"west"}, {12400,4300,420,4,"mesa"}, {4300,-24300,380,2,"north"}, {-16500,18900,420,2,"volcano"}, {20400,-9800,380,3,"highlake"}, {-10800,-700,440,1,"t15"}, {23800,-15400,380,2,"east"} };
  F sl((size_t)M*M); par(M,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<M;x++){ size_t i=(size_t)min(y*2,N-3)*N+min(x*2,N-3); float a=0.25f*(H[i]+H[i+1]+H[i+N]+H[i+N+1]); (void)a; float gx=(H[i+2]-H[i])/32.f,gz=(H[i+2*N]-H[i])/32.f; sl[(size_t)y*M+x]=hypotf(gx,gz); } });
  for(size_t t=1;t<TW.size();t++){ auto&w=TW[t]; double best=1e9,bx=w.x,bz=w.z; for(double dz=-2600;dz<=2600;dz+=100)for(double dx=-2600;dx<=2600;dx+=100){ double X=w.x+dx,Z=w.z+dz; double acc=0,mx=0; bool bad=false; double wet=0; for(int k=0;k<24&&!bad;k++){ double a=k*2.399,r=w.r*sqrt((k+0.5)/24); double px=X+cos(a)*r,pz=Z+sin(a)*r; float h=hAt(px,pz); if(h<2.5||samp(LK,N,px,pz)>-9000){ wet++; } double s=samp(sl,M,px,pz); acc+=s; mx=max(mx,s); } if(wet>3)bad=true; for(auto&f:FL){ double a=f.h*M_PI/180,ux=sin(a),uz=-cos(a),ddx=X-f.x,ddz=Z-f.z; double u=fabs(ddx*ux+ddz*uz),v=fabs(-ddx*uz+ddz*ux); if(u<f.len/2+2600&&v<f.wid/2+w.r+250)bad=true; } if(bad)continue; double c=acc/24*9+mx*1.5+hypot(dx,dz)/2600*0.5+wet*0.02-(w.kind==2?0.5*exp(-fabs(samp(cst,M,X,Z)-0.55)*3):0); if(c<best){best=c;bx=X;bz=Z;} } w.x=bx; w.z=bz; printf("town %s %.0f %.0f h=%.0f score %.2f\n",w.name.c_str(),bx,bz,hAt(bx,bz),best); }
  // --- roads: A* on the 2048 grid with slope cost, later roads reuse earlier ones
  struct Node{ string n; double x,z; }; vector<Node> nd; for(auto&t:TW)nd.push_back({t.name,t.x,t.z}); auto apt=[&](const char*n,double u,double v){ for(auto&f:FL)if(f.name==n){ double a=f.h*M_PI/180,ux=sin(a),uz=-cos(a); nd.push_back({n,f.x+ux*u-uz*v,f.z+uz*u+ux*v}); } };
  apt("nova",0,-1180); apt("desert",0,-420); apt("alpine",-500,-140); apt("valley",0,200); 
  auto id=[&](const string&s){ for(size_t i=0;i<nd.size();i++)if(nd[i].n==s)return (int)i; printf("no node %s\n",s.c_str()); exit(1); };
  vector<pair<string,string>> ED={ {"nova-city","nova"},{"nova","t4"},{"t4","t1"},{"nova-city","t15"},{"t15","t3"},{"t1","valley"},{"valley","t3"},{"valley","t2"},{"t2","t5"},{"t3","t5"},{"t15","lake"},{"lake","t7"},{"t5","t7"},{"t2","cape"},{"nova-city","west"},{"t7","alp"},{"alp","alpine"},{"alpine","highlake"},{"t7","mesa"},{"mesa","desert"},{"nova-city","t1"},{"highlake","east"} };
  vector<uint8_t> onroad((size_t)M*M,0); vector<vector<pair<float,float>>> RD; double cell=WORLD/M;
  auto blocked=[&](int i){ int x=i%M,y=i/M; size_t j=(size_t)(y*2)*N+x*2; return H[j]<1.2f; };
  for(auto&ed:ED){ Node&a=nd[id(ed.first)],&b=nd[id(ed.second)]; auto g=[&](double v){ return min(M-1,max(0,(int)((v/WORLD+0.5)*M))); }; int S=g(a.z)*M+g(a.x),E=g(b.z)*M+g(b.x); vector<float> ds((size_t)M*M,1e18f); vector<int> pr((size_t)M*M,-1); typedef pair<float,int> PI; priority_queue<PI,vector<PI>,greater<PI>> q; ds[S]=0; q.push({0,S}); int ex=E%M,ey=E/M; bool ok=false;
    static const int OX[16]={1,1,0,-1,-1,-1,0,1,2,1,-1,-2,-2,-1,1,2},OY[16]={0,1,1,1,0,-1,-1,-1,1,2,2,1,-1,-2,-2,-1};
    while(!q.empty()){ auto p=q.top(); q.pop(); int i=p.second; if(i==E){ok=true;break;} int x=i%M,y=i/M; float hd=(float)(0.28*hypot(x-ex,y-ey)); if(p.first>ds[i]+hd+1e-3f)continue; for(int k=0;k<16;k++){ int u=x+OX[k],v=y+OY[k]; if(u<1||v<1||u>=M-1||v>=M-1)continue; int j=v*M+u; double L=hypot(OX[k],OY[k]); double dh=fabs(H[(size_t)(v*2)*N+u*2]-H[(size_t)(y*2)*N+x*2])/(L*cell); double c=L*(1+ 260*dh*dh*(1+6*dh)+6*sl[j]); if(blocked(j))c*=40; if(LK[(size_t)(v*2)*N+u*2]>-9000)c*=60; if(RS[(size_t)(v*2)*N+u*2]<4)c*=3; if(onroad[j]&&onroad[i])c*=0.28; bool rw=false; for(auto&f:FL){ double X=((u+0.5)/M-0.5)*WORLD-f.x,Z=((v+0.5)/M-0.5)*WORLD-f.z,an=f.h*M_PI/180,ux=sin(an),uz=-cos(an); double U=fabs(X*ux+Z*uz),V=fabs(-X*uz+Z*ux); if(U<f.len/2+120&&V<f.wid/2-10){rw=true;break;} } if(rw)c*=25; float nd2=ds[i]+(float)c; if(nd2<ds[j]){ ds[j]=nd2; pr[j]=i; q.push({nd2+(float)(0.28*hypot(u-ex,v-ey)),j}); } } }
    if(!ok){ printf("road fail %s %s\n",ed.first.c_str(),ed.second.c_str()); continue; }
    vector<int> path; for(int i=E;i>=0;i=pr[i])path.push_back(i); reverse(path.begin(),path.end()); vector<pair<float,float>> P,cur; // keep only parts not already on a road
    vector<char> nw(path.size()); for(size_t k=0;k<path.size();k++) nw[k]=!onroad[path[k]]; auto flush=[&]{ if(cur.size()>2)RD.push_back(cur); cur.clear(); };
    for(size_t k=0;k<path.size();k++){ int i=path[k]; bool keep=nw[k]||(k+1<path.size()&&nw[k+1])||(k>0&&nw[k-1]); if(keep)cur.push_back({(float)(((i%M)+0.5)/M-0.5)*(float)WORLD,(float)(((i/M)+0.5)/M-0.5)*(float)WORLD}); else flush(); } flush();
    for(int i:path)onroad[i]=1; }
  for(auto&P:RD){ // resample + smooth
    for(int it=0;it<14;it++){ auto Q=P; for(size_t k=1;k+1<P.size();k++){ Q[k].first=0.5f*P[k].first+0.25f*(P[k-1].first+P[k+1].first); Q[k].second=0.5f*P[k].second+0.25f*(P[k-1].second+P[k+1].second); } P=Q; } }
  printf("roads %zu polylines\n",RD.size()); logm("roads");
  // gentle road bed in the height map, then distance fields
  F rw((size_t)N*N,400.f),rs2((size_t)N*N,400.f); auto raster=[&](double ax,double az,double bx,double bz,double R,const function<void(size_t,double,double)>&f){ auto ix=[&](double v){ return (int)floor((v/WORLD+0.5)*N); }; int x0=max(0,ix(min(ax,bx)-R)),x1=min(N-1,ix(max(ax,bx)+R)),y0=max(0,ix(min(az,bz)-R)),y1=min(N-1,ix(max(az,bz)+R)); double ux=bx-ax,uz=bz-az,l2=ux*ux+uz*uz+1e-9; for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ double X=((x+0.5)/N-0.5)*WORLD,Z=((y+0.5)/N-0.5)*WORLD; double t=clampd(((X-ax)*ux+(Z-az)*uz)/l2,0,1); double ex=X-ax-ux*t,ez=Z-az-uz*t; double d=hypot(ex,ez); if(d>R)continue; double sg=((X-ax)*uz-(Z-az)*ux)>0?1:-1; f((size_t)y*N+x,d*sg,t); } };
  { F bed((size_t)N*N,0); F bd((size_t)N*N,1e9f); for(auto&P:RD){ vector<float> ph; for(auto&p:P)ph.push_back(max(2.2f,hAt(p.first,p.second))); for(int it=0;it<10;it++){ auto q=ph; for(size_t k=1;k+1<ph.size();k++)q[k]=0.5f*ph[k]+0.25f*(ph[k-1]+ph[k+1]); ph=q; }
      for(size_t k=0;k+1<P.size();k++) raster(P[k].first,P[k].second,P[k+1].first,P[k+1].second,70,[&](size_t i,double d,double t){ float a=(float)fabs(d); if(a<bd[i]){ bd[i]=a; bed[i]=(float)(ph[k]+(ph[k+1]-ph[k])*t); } if(a<rw[i]){ rw[i]=a; rs2[i]=(float)d; } }); }
    for(size_t i=0;i<H.size();i++) if(bd[i]<60&&LK[i]<-9000&&H[i]>0.5f&&RS[i]>6){ float w=(float)(1-sstep(14,46,bd[i])); H[i]+=(bed[i]-H[i])*w; } }
  logm("road bed");
  // --- sky visibility from a 2048 horizon scan
  F h2((size_t)M*M); par(M,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<M;x++){ size_t i=(size_t)(y*2)*N+x*2; h2[(size_t)y*M+x]=max(0.f,0.25f*(H[i]+H[i+1]+H[i+N]+H[i+N+1])); } });
  F ao((size_t)M*M); par(M,[&](int s,int e){ static const int ST[14]={1,2,3,4,6,8,11,15,20,27,36,50,70,96}; for(int y=s;y<e;y++)for(int x=0;x<M;x++){ size_t i=(size_t)y*M+x; double acc=0; for(int k=0;k<12;k++){ double a=k*M_PI/6+0.13; double cx=cos(a),cy=sin(a),mx=0; for(int q=0;q<14;q++){ int u=(int)(x+cx*ST[q]+0.5),v=(int)(y+cy*ST[q]+0.5); if(u<0||v<0||u>=M||v>=M)break; double t=(h2[(size_t)v*M+u]-h2[i])/(ST[q]*32.0); if(t>mx)mx=t; } acc+=1-mx/sqrt(1+mx*mx); } ao[i]=(float)(acc/12); } });
  logm("sky visibility");
  // --- control maps
  vector<uint8_t> A((size_t)M*M*3),B((size_t)M*M*3),C((size_t)M*M*3);
  auto cityMask=[&](double X,double Z){ double k=0; for(size_t t=0;t<TW.size();t++){ auto&w=TW[t]; double d=hypot(X-w.x,(Z-w.z)*(t==0?1.1:1.0)); double r=w.r*(t==0?1.0:1.0); double n=1+0.22*fbm(X/r*1.3+t*7,Z/r*1.3,3,401); k=max(k,sstep(1.06,0.94,d/(r*n))); } return k; };
  par(M,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<M;x++){ size_t i=(size_t)y*M+x; double X=((x+0.5)/M-0.5)*WORLD,Z=((y+0.5)/M-0.5)*WORLD; double kx=X/1000,kz=Z/1000; double h=h2[i]; double ds=clampd(des[i],0,1),al=clampd(alp[i],0,1),pl=clampd(pla[i],0,1),vo=clampd(vol[i],0,1); size_t j=(size_t)(y*2)*N+x*2; double rawh=0.25*(H[j]+H[j+1]+H[j+N]+H[j+N+1]);
      auto hh=[&](int u,int v){ u=min(max(u,0),M-1); v=min(max(v,0),M-1); return (double)h2[(size_t)v*M+u]; };
      double gx=(hh(x+1,y)-hh(x-1,y))/64,gz=(hh(x,y+1)-hh(x,y-1))/64,slope=hypot(gx,gz); double lap=(hh(x+2,y)+hh(x-2,y)+hh(x,y+2)+hh(x,y-2)-4*h)/64; double north=clampd(gz/(slope+0.15),-1,1); // ground rising to the south faces north
      double lake=LK[j]>-9000?1:0; double rd=RS[j]; double town=cityMask(X,Z); double fl=0; for(auto&f:FL){ double an=f.h*M_PI/180,ux=sin(an),uz=-cos(an),dx=X-f.x,dz=Z-f.z; double U=max(0.0,fabs(dx*ux+dz*uz)-f.len/2-60),V=max(0.0,fabs(-dx*uz+dz*ux)-f.wid/2); double d=hypot(U,V); fl=max(fl,sstep(70,10,d)); double U2=max(0.0,fabs(dx*ux+dz*uz)-f.len/2-900),V2=fabs(-dx*uz+dz*ux); if(U2<=0&&V2<90) fl=max(fl,0.85); }
      double moist=clampd(0.5+0.10*log2(area[i]/20000.0+1)-0.35+lap*1.2,0,1);
      // farmland on gentle low ground
      double farm=sstep(0.25,0.55,pl+0.35*fbm(kx*.5,kz*.5,4,411))*sstep(0.16,0.07,slope)*sstep(420,300,h)*(1-ds)*sstep(0.15,0.5,cst[i])*(1-town)*(1-fl); 
      // forest
      double line=1850+260*fbm(kx*.5,kz*.5,4,412)-120*north; double f=sstep(line+130,line-170,h)*sstep(1.15,0.72,slope)*(1-sstep(0.35,0.7,ds)); double clear=fbm(kx*.55+3,kz*.55,5,413)+0.28*fbm(kx*2.6,kz*2.6,3,414); double thr=mixd(-0.04,-0.34,clampd(al+vo,0,1)); f*=sstep(thr-0.10,thr+0.13,clear+0.5*(moist-0.4)+0.28*(slope-0.15)); f*=sstep(0.06,0.30,cst[i]); f*=1-farm; f*=1-town; f*=1-fl; if(lake>0||rawh<1.5)f=0; f*=sstep(8,34,rd);
      // alpine valley floors stay as open pasture
      f*=1-0.85*al*sstep(0.13,0.05,slope)*sstep(0.55,0.35,clear*0.5+0.5);
      double scrub=sstep(0.15,0.8,ds)*(0.35+0.5*clampd(moist,0,1))*sstep(0.8,0.3,slope)*0.35; f=max(f,scrub*(1-fl)*(1-town)*sstep(700,1500,h+500*fbm(kx*.4,kz*.4,3,416)));
      double snow=clampd(0.5+(h-(2280+230*fbm(kx*.7,kz*.7,4,417)-330*north))/900.0+lap*0.5,0,1)*al; 
      double trop=clampd(vo*sstep(1500,900,h)+sstep(19.0,22.0,kz),0,1); double deci=clampd(0.55+0.9*fbm(kx*.35+9,kz*.35,4,418)-(h-300)/700.0,0,1);
      A[i*3]=u8(f); A[i*3+1]=u8(farm); A[i*3+2]=u8(ds); B[i*3]=u8(ao[i]); B[i*3+1]=u8(snow); B[i*3+2]=u8(moist); C[i*3]=u8(town); C[i*3+1]=u8(max(trop,0.85*deci)); C[i*3+2]=u8(max(fl,trop>0.5?0.0:0.0)); } });
  ppm(O+"/ctlA.ppm",M,M,A); ppm(O+"/ctlB.ppm",M,M,B); ppm(O+"/ctlC.ppm",M,M,C); logm("control maps");
  // --- distance fields: river (signed), road (signed side), road (unsigned); 0.5 m per step around 128
  { vector<uint8_t> S((size_t)N*N*3); par(N,[&](int s,int e){ for(size_t i=(size_t)s*N;i<(size_t)e*N;i++){ S[i*3]=(uint8_t)clampd(128+RS[i]*2,0,255); double side=rw[i]<60?rs2[i]:(64.0); S[i*3+1]=(uint8_t)clampd(128+side*2,0,255); S[i*3+2]=(uint8_t)clampd(rw[i]*4,0,255); } }); ppm(O+"/sdf.ppm",N,N,S); }
  // --- height: 16 bit, 0.075 m steps, coarse in deep water; residual planes for deflate
  { vector<uint16_t> Q((size_t)N*N); par(N,[&](int s,int e){ for(int y=s;y<e;y++)for(int x=0;x<N;x++){ size_t i=(size_t)y*N+x; double h=H[i]; if(h<-16){ double st=h<-60?2.4:1.2; h=floor(h/st+0.5)*st; } else if(h<-4){ h=floor(h/0.3+0.5)*0.3; } Q[i]=(uint16_t)clampd((h+600)/0.075+0.5,0,65535); } });
    save(O+"/height.u16",Q.data(),Q.size()*2);
    vector<uint8_t> P((size_t)N*N*2); for(int y=0;y<N;y++)for(int x=0;x<N;x++){ size_t i=(size_t)y*N+x; int a=x?Q[i-1]:(y?Q[i-N]:0),b=y?Q[i-N]:a,c=(x&&y)?Q[i-N-1]:(y?b:a); int p; if(c>=max(a,b))p=min(a,b); else if(c<=min(a,b))p=max(a,b); else p=a+b-c; int d=(int16_t)(Q[i]-p); uint16_t z=(uint16_t)((d<<1)^(d>>15)); P[i]=z>>8; P[(size_t)N*N+i]=z&255; } save(O+"/height.res",P.data(),P.size()); }
  { FILE*f=fopen((O+"/towns.txt").c_str(),"w"); for(auto&t:TW)fprintf(f,"%s %.0f %.0f %.0f %d\n",t.name.c_str(),t.x,t.z,t.r,t.kind); fclose(f); f=fopen((O+"/roads.txt").c_str(),"w"); for(auto&P:RD){ fprintf(f,"%zu",P.size()); for(size_t k=0;k<P.size();k++)fprintf(f," %.0f %.0f",P[k].first,P[k].second); fprintf(f,"\n"); } fclose(f); }
  logm("done"); return 0; }
