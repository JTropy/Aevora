// Reproject Natural Earth 10m HYP_HR_SR_OB_DR (plate carrée) into a local XYZ pyramid.
// A scanline cache avoids keeping the 700 MB original in RAM.
#include <tiffio.h>
#include <webp/encode.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

constexpr int W = 21600, H = 10800, T = 512;
constexpr double pi = 3.141592653589793;

int main(int argc, char** argv) {
  if (argc != 4) return 1;
  TIFF *in = TIFFOpen(argv[1],"r");
  uint32_t w = 0,h = 0;
  if (!in || !TIFFGetField(in,TIFFTAG_IMAGEWIDTH,&w) || !TIFFGetField(in,TIFFTAG_IMAGELENGTH,&h)
      || w != W || h != H || TIFFScanlineSize(in) != 3*W) return 2;
  FILE *out = fopen(argv[2],"wb"), *idx = fopen(argv[3],"w");
  if(!out || !idx) return 3;
  fputc('{',idx);
  std::vector<uint8_t> raw(3*W*128), tile(T*T*3);
  std::array<int,128> cache;
  cache.fill(-1);
  auto row = [&](int i){
    auto *p = raw.data()+(i%128)*3*W;
    if(cache[i%128]!=i) {
      if(TIFFReadScanline(in,p,i,0)<0) std::exit(4);
      cache[i%128]=i;
    }
    return p;
  };
  for(int z=0;z<=5;++z){
    const int n=1<<z, size=n*T;
    // Integrate source cells within each destination sample's footprint.
    std::vector<uint8_t> band(T*size*3);
    for (int ty=0;ty<n;ty++){
      for(int j=0;j<T;j++) {
        const double y=(ty*T+j+.5)/size;
        const double a=pi*(1-2*y);
        const double yp=H*(.5-std::atan(std::sinh(a))/pi)-.5;
        const int nx=std::clamp(int(std::round(double(W)/size)),1,8);
        const int ny=std::clamp(int(std::round(double(W)/size/std::cosh(a))),1,8);
        std::array<const uint8_t*,8> lines;
        for(int s=0;s<ny;s++) lines[s]=row(std::clamp(int(std::round(yp+((s+.5)/ny-.5)*W/size/std::cosh(a))),0,H-1));
        for(int i=0;i<size;i++){
          int col[3]={};
          for(int s=0;s<nx;s++) {
            const int xx=int((i+(s+.5)/nx)*W/size)*3;
            for(int t=0;t<ny;t++) for(int k=0;k<3;k++) col[k]+=lines[t][xx+k];
          }
          for(int k=0;k<3;k++)band[(j*size+i)*3+k]=col[k]/(nx*ny);
        }
      }
      for(int tx=0;tx<n;tx++){
        for(int j=0;j<T;j++)std::copy_n(band.data()+(size*j+T*tx)*3,T*3,tile.data()+j*T*3);
        uint8_t* enc=nullptr;
        size_t len=WebPEncodeRGB(tile.data(),T,T,3*T,z<5?87:81,&enc);
        long start=ftell(out);
        if(!len || fwrite(enc,1,len,out)!=len) return 5;
        fprintf(idx,"%s\"%d/%d/%d\":[%ld,%zu]",start?",\n":"",z,tx,ty,start,len);
        WebPFree(enc);
      }
    }
    fprintf(stderr,"z%d  %ld bytes\n",z,ftell(out));
  }
  fputc('}',idx);
  fclose(out); fclose(idx); TIFFClose(in);
}
