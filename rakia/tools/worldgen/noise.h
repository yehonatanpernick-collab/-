// Small deterministic noise kit used by the offline world generator.
#pragma once
#include <cmath>
#include <cstdint>
#include <algorithm>
static inline uint32_t hash2(int x,int y,uint32_t s){ uint32_t h=s*0x9E3779B1u; h^=(uint32_t)x*0x85EBCA77u; h=(h<<13)|(h>>19); h*=0xC2B2AE3Du; h^=(uint32_t)y*0x27D4EB2Fu; h=(h<<17)|(h>>15); h*=0x165667B1u; h^=h>>15; h*=0x85EBCA77u; h^=h>>13; return h; }
static inline double h01(int x,int y,uint32_t s){ return hash2(x,y,s)*(1.0/4294967296.0); }
static inline double grad(uint32_t h,double x,double y){ double a=(h&1023)*(6.283185307179586/1024.0); return cos(a)*x+sin(a)*y; }
// table of gradients for speed
struct GradTab{ double c[1024],s[1024]; GradTab(){ for(int i=0;i<1024;i++){ double a=i*(6.283185307179586/1024.0); c[i]=cos(a); s[i]=sin(a);} } };
static GradTab GT;
static inline double pn(double x,double y,uint32_t s){ // gradient noise, about -1..1
  int xi=(int)floor(x), yi=(int)floor(y); double fx=x-xi, fy=y-yi;
  auto g=[&](int i,int j,double dx,double dy){ uint32_t h=hash2(xi+i,yi+j,s)&1023; return GT.c[h]*dx+GT.s[h]*dy; };
  double u=fx*fx*fx*(fx*(fx*6-15)+10), v=fy*fy*fy*(fy*(fy*6-15)+10);
  double a=g(0,0,fx,fy), b=g(1,0,fx-1,fy), c=g(0,1,fx,fy-1), d=g(1,1,fx-1,fy-1);
  return 1.55*((a+(b-a)*u)+((c+(d-c)*u)-(a+(b-a)*u))*v);
}
static inline double fbm(double x,double y,int oct,uint32_t s,double lac=2.03,double gain=0.5){ double a=1,sum=0,n=0; for(int i=0;i<oct;i++){ sum+=a*pn(x,y,s+i*17); n+=a; a*=gain; double nx=x*lac*0.8-y*lac*0.6, ny=x*lac*0.6+y*lac*0.8; x=nx+13.7; y=ny-7.3; } return sum/n; }
static inline double ridged(double x,double y,int oct,uint32_t s,double lac=2.07,double gain=0.5){ double a=1,sum=0,n=0,w=1; for(int i=0;i<oct;i++){ double v=1-fabs(pn(x,y,s+i*31)); v*=v; v*=w; w=std::min(1.0,std::max(0.0,v*1.6)); sum+=a*v; n+=a; a*=gain; double nx=x*lac*0.8-y*lac*0.6, ny=x*lac*0.6+y*lac*0.8; x=nx+5.1; y=ny+9.2; } return sum/n; }
static inline double worley(double x,double y,uint32_t s,double*second=nullptr,int*idx=nullptr,int*idy=nullptr){ int xi=(int)floor(x), yi=(int)floor(y); double d1=9,d2=9; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ double px=xi+i+h01(xi+i,yi+j,s), py=yi+j+h01(xi+i,yi+j,s+77); double d=(px-x)*(px-x)+(py-y)*(py-y); if(d<d1){d2=d1;d1=d;if(idx)*idx=xi+i;if(idy)*idy=yi+j;} else if(d<d2)d2=d; } if(second)*second=sqrt(d2); return sqrt(d1); }
static inline double clampd(double x,double a,double b){ return x<a?a:(x>b?b:x); }
static inline double sstep(double a,double b,double x){ x=clampd((x-a)/(b-a),0,1); return x*x*(3-2*x); }
static inline double mixd(double a,double b,double t){ return a+(b-a)*t; }
static inline double smax(double a,double b,double k){ double h=clampd(0.5+0.5*(a-b)/k,0,1); return mixd(b,a,h)+k*h*(1-h); }
static inline double smin(double a,double b,double k){ return -smax(-a,-b,k); }
