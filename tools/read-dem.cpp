// Decode just the native COG layer. The installer passes the expected grid.
#include <tiffio.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <vector>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif
int main(int argc,char** argv){
  #ifdef _WIN32
  _setmode(_fileno(stdout),_O_BINARY);
  #endif
  if(argc!=3)return 1;
  TIFFSetWarningHandler(nullptr);
  TIFF* f=TIFFOpen(argv[1],"r");
  if(!f)return 2;
  uint32_t w=0,h=0,tw=0,th=0;
  uint16_t bits=0,type=0,bands=0;
  TIFFGetField(f,TIFFTAG_IMAGEWIDTH,&w);
  TIFFGetField(f,TIFFTAG_IMAGELENGTH,&h);
  TIFFGetField(f,TIFFTAG_TILEWIDTH,&tw);
  TIFFGetField(f,TIFFTAG_TILELENGTH,&th);
  TIFFGetField(f,TIFFTAG_BITSPERSAMPLE,&bits);
  TIFFGetField(f,TIFFTAG_SAMPLEFORMAT,&type);
  TIFFGetField(f,TIFFTAG_SAMPLESPERPIXEL,&bands);
  if(!tw||!th||tw>8192||th>8192||h!=atoi(argv[2])||!w||w>h||bits!=32||bands!=1||type!=SAMPLEFORMAT_IEEEFP)return 3;
  std::vector<float> a(tw*th);
  std::vector<int16_t> out(w*h);
  for(unsigned y=0;y<h;y+=th)for(unsigned x=0;x<w;x+=tw){
    if(TIFFReadTile(f,a.data(),x,y,0,0)!=tw*th*4)return 4;
    for(unsigned j=0;j<std::min(th,h-y);j++)for(unsigned i=0;i<std::min(tw,w-x);i++){
      float v=a[j*tw+i];
      if(!std::isfinite(v)||v<-1000||v>9500)return 5;
      out[(j+y)*w+i+x]=std::round(v);
    }
  }
  TIFFClose(f);
  return fwrite(out.data(),2,out.size(),stdout)==out.size()?0:6;
}
