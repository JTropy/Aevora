// Convert the one-bit sea stencil to a tile pyramid with a thin coastal rim.
// All levels use the same geographic projection as relief.cpp.
#include <webp/encode.h>
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <vector>
constexpr int W=16384, T=512;
int main(int argc,char** argv){
  if(argc!=4)return 1;
  FILE *in=fopen(argv[1],"rb"),*out=fopen(argv[2],"wb"),*idx=fopen(argv[3],"w");
  std::vector<uint8_t> mask(W*W/8), tile(T*T*4);
  if(!out||!idx||!in||fread(mask.data(),1,mask.size(),in)!=mask.size())return 2;
  fclose(in);
  auto sea=[&](int x,int y){
    x=(x+W)%W; y=std::clamp(y,0,W-1);
    return (mask[(y*W+x)/8]>>(x%8))&1;
  };
  fputc('{',idx);
  for(int z=0;z<=5;z++){
    int n=1<<z, step=W/(n*T);
    for(int ty=0;ty<n;ty++)for(int tx=0;tx<n;tx++){
      for(int j=0;j<T;j++)for(int i=0;i<T;i++){
        int x=(tx*T+i)*step,y=(ty*T+j)*step,count=0;
        for(int u=0;u<step;u++)for(int v=0;v<step;v++)count+=sea(x+v,y+u);
        const bool rim=step==1&&count&&(!sea(x-1,y)||!sea(x+1,y)||!sea(x,y-1)||!sea(x,y+1));
        auto *px=&tile[(j*T+i)*4];
        px[0]=rim?238:10;px[1]=rim?207:62;px[2]=rim?147:85;
        px[3]=rim?121:count*136/(step*step);
      }
      uint8_t* enc=nullptr;
      size_t len=WebPEncodeLosslessRGBA(tile.data(),T,T,T*4,&enc);
      long start=ftell(out);
      if(!len||fwrite(enc,1,len,out)!=len)return 3;
      fprintf(idx,"%s\"%d/%d/%d\":[%ld,%zu]",start?",\n":"",z,tx,ty,start,len);
      WebPFree(enc);
    }
  }
  fputc('}',idx);fclose(out);fclose(idx);
}
