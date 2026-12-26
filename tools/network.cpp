// HydroRIVERS v1 linework -> z8 Mapbox vector tiles. Group lines by stream
// order so the viewer never has to load millions of individual features.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iostream>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;
constexpr int E=32768, W=E*256;
template<class T> T get(const char* p){T n;memcpy(&n,p,sizeof n);return n;}
#define check(ok) if(!(ok)){cerr<<"Invalid river source line "<<__LINE__<<endl;exit(1);}
void put(string& s,unsigned v){
  while(v>=128){s+=char(128|(v&127));v>>=7;}
  s+=char(v);
}
void field(string& s,int tag,const string& data){put(s,tag*8+2);put(s,data.size());s+=data;}
void num(string& s,int tag,int n){put(s,tag*8);put(s,n);}
int zig(int n){return n<0?-2*n-1:2*n;}
struct P {int x,y;};
P project(const char* p){
  double lon=get<double>(p),lat=clamp(get<double>(p+8),-85.051128,85.051128);
  return {int(round((lon+180)/360*W)),int(round((1-asinh(tan(lat*M_PI/180))/M_PI)*W/2))};
}
struct Paths{
  string data;
  P last={0,0};
  vector<P> line;
  void flush(){
    if(line.size()>1){
      // Round grid-derived corners for display only. Preserve confluences
      // and tile boundaries exactly, limiting the offset on long segments.
      vector<P> rounded{line.front()};
      for(size_t i=1;i+1<line.size();i++){
        auto p=line[i];
        for(auto q:{line[i-1],line[i+1]}){
          double t=min(.31,50.0/max(1.0,hypot(q.x-p.x,q.y-p.y)));
          rounded.push_back({int(round(p.x+t*(q.x-p.x))),int(round(p.y+t*(q.y-p.y)))});
        }
      }
      rounded.push_back(line.back());
      line.swap(rounded);
      for(int i=0;i<int(line.size());++i){
        if(i==0)put(data,9);
        if(i==1)put(data,2+8*(line.size()-1));
        auto p=line[i];put(data,zig(p.x-last.x));put(data,zig(p.y-last.y));last=p;
      }
    }
    line.clear();
  }
};
using Groups=array<Paths,3>;
map<int,Groups> tiles;
int main(int argc,char** argv){
  check(argc==3);
  ifstream db(argv[1],ios::binary),sh(argv[2],ios::binary);
  char header[100];db.read(header,32);
  check(bool(db));
  int rows=get<int>(header+4),off=1,n=get<uint16_t>(header+10);
  for(int i=32;i<get<uint16_t>(header+8)-1;i+=32){
    char f[32];db.read(f,32);
    if(string(f,8)=="ORD_STRA")break;
    off+=uint8_t(f[16]);
  }
  check(off<n && rows>8000000);
  db.seekg(get<uint16_t>(header+8));
  sh.read(header,100);check(bool(sh)&&get<int>(header+32)==3);
  vector<char> record(n),shape;
  long kept=0;
  for(int row=0;row<rows;row++){
    db.read(record.data(),n);
    char h[8];sh.read(h,8);
    check(bool(sh)&&bool(db));
    int bytes=__builtin_bswap32(get<uint32_t>(h+4))*2;
    check(bytes>=4&&bytes<10000000);
    shape.resize(bytes);sh.read(shape.data(),bytes);check(bool(sh));
    const char *s=shape.data();
    if(!get<int>(s)||record[0]=='*')continue;
    check(bytes>=44&&get<int>(s)==3);
    int parts=get<int>(s+36),points=get<int>(s+40);
    check(parts>0&&points>0&&44LL+parts*4LL+points*16LL==bytes);
    int order=atoi(string(record.data()+off,4).c_str());
    check(order>0&&order<15);
    int group=order>=5?2:order>=3?1:0;
    auto at=[&](int i){return i==parts?points:get<int>(s+44+i*4);};
    for(int k=0;k<parts;k++){
      Paths* prev=nullptr;
      P a{};
      for(int j=at(k);j<at(k+1);j++){
        auto coord=s+44+4*parts+j*16;
        P b=project(coord);
        // Prefer the higher resolution waterways already shipped for Guanzhong.
        double lon=get<double>(coord),lat=get<double>(coord+8);
        if(lon>106.72&&lon<110.2&&lat>33.3&&lat<34.84){
          if(prev)prev->flush();
          prev=nullptr;a=b;continue;
        }
        if(j!=at(k)&&abs(a.x-b.x)<W/2&&(a.x!=b.x||a.y!=b.y)){
          // Split exactly at XYZ edges. Both neighbours share rounded endpoints.
          double cut[514];cut[0]=0;cut[1]=1;int count=2;
          auto split=[&](int u,int v){
            for(int t=(min(u,v)/E+1)*E;t<max(u,v);t+=E){
              check(count<514);cut[count++]=double(t-u)/(v-u);
            }
          };
          split(a.x,b.x);split(a.y,b.y);sort(cut,cut+count);
          auto lerp=[&](double t){return P{int(round(a.x+t*(b.x-a.x))),int(round(a.y+t*(b.y-a.y)))};};
          for(int q=1;q<count;q++){
            P l=lerp(cut[q-1]),r=lerp(cut[q]);
            if(l.x==r.x&&l.y==r.y)continue;
            int x=min(255,(l.x+r.x)/(2*E)),y=min(255,(l.y+r.y)/(2*E));
            auto* path=&tiles[y*256+x][group];
            if(prev!=path){
              if(prev)prev->flush();
              path->line.push_back({l.x-x*E,l.y-y*E});
              prev=path;
            }
            path->line.push_back({r.x-x*E,r.y-y*E});
          }
        }else if(abs(a.x-b.x)>=W/2&&prev){prev->flush();prev=nullptr;}
        a=b;
      }
      if(prev)prev->flush();
    }
    kept++;
  }
  for(auto& [id,groups]:tiles){
    string layer,tile;
    num(layer,15,2);field(layer,1,"flow");num(layer,5,E);field(layer,3,"size");
    for(int i=0;i<3;i++){
      string val;num(val,5,i);field(layer,4,val);
      if(groups[i].data.empty())continue;
      string feat,tags;put(tags,0);put(tags,i);
      field(feat,2,tags);num(feat,3,2);field(feat,4,groups[i].data);field(layer,2,feat);
    }
    field(tile,3,layer);
    int key=id,len=tile.size();
    cout.write((char*)&key,4);cout.write((char*)&len,4);cout.write(tile.data(),len);
  }
  cerr<<kept<<" reaches, "<<tiles.size()<<" tiles\n";
}
