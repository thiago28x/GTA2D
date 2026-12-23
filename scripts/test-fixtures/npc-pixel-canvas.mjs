// Offline deterministic tiny-canvas fixture for actual NPC paint producers.
// Implements their integer fillRect/drawImage subset; no browser or GPU.
export function installNpcPixelCanvas(THREE,{raster=true,captureImages=false}={}){
  const original=globalThis.document,originalImage=globalThis.Image;
  const stats={canvases:0,drawImages:0,foreignImages:0,images:[]};
  function create(){
    stats.canvases++;
    let width=300,height=150,pixels=raster?new Uint8ClampedArray(width*height*4):null;
    const reset=()=>{pixels=raster?new Uint8ClampedArray(width*height*4):null;};
    const canvas={get width(){return width;},set width(n){width=n;reset();},
      get height(){return height;},set height(n){height=n;reset();},get pixels(){return pixels;}};
    const ctx={fillStyle:"#000000",fillRect(x,y,w,h){
      if(!raster)return;
      const color=new THREE.Color(this.fillStyle).getHex(),r=(color>>>16)&255,g=(color>>>8)&255,b=color&255;
      for(let py=Math.max(0,Math.floor(y));py<Math.min(height,Math.ceil(y+h));py++)
        for(let px=Math.max(0,Math.floor(x));px<Math.min(width,Math.ceil(x+w));px++){
          const i=(py*width+px)*4;pixels[i]=r;pixels[i+1]=g;pixels[i+2]=b;pixels[i+3]=255;
        }
    },drawImage(image,x,y){
      stats.drawImages++;
      if(captureImages)stats.images.push(image);
      if(!raster)return;
      // Other tests can have populated the shared source material cache
      // using lightweight canvas mocks. Never pretend those have pixels.
      if(!image.pixels){stats.foreignImages++;return;}
      for(let j=0;j<image.height;j++)for(let i=0;i<image.width;i++){
        if(i+x<0||i+x>=width||j+y<0||j+y>=height)continue;
        const from=(j*image.width+i)*4,to=((j+y)*width+i+x)*4;
        if(image.pixels[from+3])pixels.set(image.pixels.subarray(from,from+4),to);
      }
    },measureText:s=>({width:String(s).length*8}),clearRect(){if(pixels)pixels.fill(0);}};
    canvas.getContext=()=>ctx;
    return canvas;
  }
  globalThis.document={createElement:()=>create(),createElementNS:()=>create()};
  if(!globalThis.Image)globalThis.Image=class{set src(_value){}addEventListener(){}removeEventListener(){}};
  return {stats,restore(){globalThis.document=original;globalThis.Image=originalImage;}};
}
