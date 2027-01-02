// Finds the small roads in the farmland photo: thin, long, grey lines. usage: roads farm.rgb (4096 x 4096 x 3, tiles) out_prefix
// writes <out>_road.raw (2048 x 2048, 8 bit): distance from the middle of the nearest road, 1/8 m a step; <out>_rdbg.rgb for looking
#include <cstdio>
#include <cmath>
#include <vector>
#include <thread>
#include <functional>
#include <algorithm>
#include <string>
#include <cstdint>
using namespace std; const int N=4096,M=N-1; typedef vector<float> F; inline int id(int x,int y){ return ((y&M)<<12)|(x&M); }
void par(function<void(int,int)> f){ vector<thread> t; int k=4; for(int i=0;i<k;i++) t.emplace_back(f,N*i/k,N*(i+1)/k); for(auto&a:t)a.join(); }
int main(int c,char**v){ vector<uint8_t> in(N*N*3); FILE*f=fopen(v[1],"rb"); if(!f||fread(in.data(),1,in.size(),f)!=in.size())return 1; fclose(f); string O=v[2];
  F Q(N*N); for(int i=0;i<N*N;i++){ float r=in[i*3],g=in[i*3+1],b=in[i*3+2],m=max(r,max(g,b)),s=1-min(r,min(g,b))/max(m,1.f),l=(.3f*r+.6f*g+.1f*b)/255; Q[i]=min(1.f,max(0.f,(.50f-s)*2.2f))*min(1.f,max(0.f,(l-.30f)*6)); } // grey and not dark
  F W(N*N); par([&](int a,int b){ for(int y=a;y<b;y++)for(int x=0;x<N;x++)W[id(x,y)]=(Q[id(x,y)]*2+Q[id(x+1,y)]+Q[id(x-1,y)]+Q[id(x,y+1)]+Q[id(x,y-1)])/6; });
  const int K=36; F R(N*N,-1),S(N*N); vector<uint8_t> G(N*N); vector<uint8_t> T(N*N); for(int k=0;k<K;k++){ float t=k*M_PI/K,cx=cosf(t),cy=sinf(t); int ox[41],oy[41]; for(int i=0;i<41;i++){ ox[i]=lroundf((i-20)*1.6f*cx); oy[i]=lroundf((i-20)*1.6f*cy); }
    par([&](int a,int b){ for(int y=a;y<b;y++)for(int x=0;x<N;x++){ float s=0,p=0; for(int i=0;i<41;i++){ float q=W[id(x+ox[i],y+oy[i])]; s+=min(q,.8f); p+=q<.38f; } S[id(x,y)]=s/41; G[id(x,y)]=p; } });
    int nx=lroundf(-cy*5),ny=lroundf(cx*5),mx=lroundf(-cy*8),my=lroundf(cx*8); par([&](int a,int b){ for(int y=a;y<b;y++)for(int x=0;x<N;x++){ int i=id(x,y); float s=S[i],q=s-max(max(S[id(x+nx,y+ny)],S[id(x-nx,y-ny)]),.6f*max(S[id(x+mx,y+my)],S[id(x-mx,y-my)])); if(G[i]<=5&&q>R[i]){ R[i]=q; T[i]=k; } } }); }
  // thin the ridges and keep long ones
  vector<uint8_t> m(N*N); for(int y=0;y<N;y++)for(int x=0;x<N;x++){ int i=id(x,y); if(R[i]<.16f)continue; float t=T[i]*M_PI/K,nx=-sinf(t),ny=cosf(t); bool top=true; for(int d=1;d<=3&&top;d++){ float a=R[id(x+lroundf(nx*d),y+lroundf(ny*d))],b=R[id(x-lroundf(nx*d),y-lroundf(ny*d))]; if(a>R[i]||b>R[i]||(a==R[i]&&d==1&&(nx+ny*.01>0)))top=false; } if(top)m[i]=1; }
  vector<uint8_t> w(N*N); for(int i=0;i<N*N;i++)if(m[i]){ int x=i&M,y=i>>12; for(int a=-2;a<=2;a++)for(int b=-2;b<=2;b++)w[id(x+a,y+b)]=1; }
  vector<uint8_t> seen(N*N),keep(N*N); vector<int> st,all; int nr=0; double len=0; for(int s=0;s<N*N;s++)if(w[s]&&!seen[s]){ st.assign(1,s); all.clear(); seen[s]=1; int cnt=0; float best=0; while(st.size()){ int i=st.back(); st.pop_back(); all.push_back(i); if(m[i]){ cnt++; best=max(best,R[i]); } int x=i&M,y=i>>12; for(int k=0;k<4;k++){ int j=id(x+(k==0)-(k==1),y+(k==2)-(k==3)); if(w[j]&&!seen[j]){ seen[j]=1; st.push_back(j); } } } if(cnt>=60&&best>.34f){ nr++; len+=cnt*2; for(int i:all)if(m[i])keep[i]=1; } }
  printf("roads: %d pieces, about %.0f km\n",nr,len/1000);
  // the middle line to sub-pixel accuracy, then the distance to the nearest point of it
  const int Z=N/2; F D(Z*Z,40.f); for(int y=0;y<N;y++)for(int x=0;x<N;x++){ int i=id(x,y); if(!keep[i])continue; float t=T[i]*M_PI/K,nx=-sinf(t),ny=cosf(t); auto at=[&](float d){ float X=x+nx*d,Y=y+ny*d; int x0=floorf(X),y0=floorf(Y); float u=X-x0,q=Y-y0; return (R[id(x0,y0)]*(1-u)+R[id(x0+1,y0)]*u)*(1-q)+(R[id(x0,y0+1)]*(1-u)+R[id(x0+1,y0+1)]*u)*q; }; float a=at(-2),b=at(0),e=at(2),de=a-2*b+e,o=fabsf(de)>1e-5f?min(1.5f,max(-1.5f,(a-e)/de)):0; float X=(x+.5f+nx*o)/2,Y=(y+.5f+ny*o)/2; // in units of 4 m
      float tx=cosf(t),ty=sinf(t); for(int b2=-9;b2<=9;b2++)for(int a2=-9;a2<=9;a2++){ int px=(int)floorf(X)+a2,py=(int)floorf(Y)+b2; float dx=px+.5f-X,dy=py+.5f-Y,al=dx*tx+dy*ty,ac=-dx*ty+dy*tx,l=max(0.f,fabsf(al)-1.2f),d=sqrtf(l*l+ac*ac)*4; float&g=D[((py&(Z-1))*Z)|(px&(Z-1))]; g=min(g,d); } }
  F E=D; for(int it=0;it<1;it++){ for(int y=0;y<Z;y++)for(int x=0;x<Z;x++){ float s=0,ws=0; for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){ float q=(a?1:2)*(b?1:2); s+=q*D[((y+b)&(Z-1))*Z+((x+a)&(Z-1))]; ws+=q; } E[y*Z+x]=D[y*Z+x]>5?s/ws:D[y*Z+x]; } D=E; }
  vector<uint8_t> o(Z*Z); for(int i=0;i<Z*Z;i++)o[i]=min(255.f,D[i]*8+.5f); auto wr=[&](const char*s,const void*p,size_t z){ FILE*f=fopen((O+s).c_str(),"wb"); fwrite(p,1,z,f); fclose(f); }; wr("_road.raw",o.data(),o.size());
  vector<uint8_t> db(in); for(int y=0;y<N;y++)for(int x=0;x<N;x++){ float d=D[(y/2)*Z+x/2]; int i=id(x,y)*3; if(d<3.2f){ db[i]=255; db[i+1]=40; db[i+2]=30; } } wr("_rdbg.rgb",db.data(),db.size()); return 0; }
