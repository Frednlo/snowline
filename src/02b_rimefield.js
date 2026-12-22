// Wind-deposited snow adapted from Rimefall by ammosu.
// Source modules: snowlight.js and noise.js. See licenses/Rimefall.txt.
const Rimefield = (() => {
  const hash = (ix,iy) => {
    let n=Math.imul(ix,1597334677)^Math.imul(iy,3812015801);
    n=Math.imul(n^(n>>>16),2246822519);
    n=Math.imul(n^(n>>>13),3266489917);
    return ((n^(n>>>16))>>>0)*(2/4294967296)-1;
  };

  // Value noise wrapped in both directions. Wind stretches the deposited flakes
  // along the ridge. Uneven accumulation leaves a steep rim and a rounded tail.
  function tile(x,y,w,h){
    const i=Math.floor(x),j=Math.floor(y);
    const left=(i+w*2)%w,right=(left+1)%w,top=(j+h*2)%h,bottom=(top+1)%h;
    let u=x-i,v=y-j;
    u=u*u*(3-2*u);
    v=v*v*(3-2*v);
    return (hash(left,top)*(1-u)+hash(right,top)*u)*(1-v)+
           (hash(left,bottom)*(1-u)+hash(right,bottom)*u)*v;
  }
  function driftPixels(n=512){
    const relief=new Float32Array(n*n),buf=new Uint8Array(n*n*4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p=i+j*n, x=i/n, y=j/n;
      const a=tile(x*6,y*6,6,6),b=tile(x*14+3.8,y*14,14,14);
      const c=tile(x*37,y*37+6.2,37,37),d=tile(x*87,y*87,87,87);
      const e=tile(181*x,181*y,181,181),r=hash(i,j);
      const u=x+.025*a+.007*b+.0022*c+.0016*d+.0008*e;
      const f=tile(u*27,8*y+.23*b,27,8);
      const g=tile(u*60+.2*b,y*18+.28*a,60,18);
      const h=tile(u*119+.13*c,y*46,119,46);
      const ridge=smooth(-.41,.06,f+.15*g)*smooth(.8,-.25,f);
      const chips=smooth(-.32,.45,.8*c+.55*d+.41*e+.16*r);
      const smoothBed=.25+.95*smooth(-.4,.55,b+.13*c);
      relief[p]=.46*a+.38*b+.16*c+.07*d+.048*e+.035*r+
        (ridge*1.46+.46*g+.21*h+.19*chips)*smoothBed;
      buf[p*4+2]=sat(.5+.31*a+.205*b+.16*c+.11*d+.083*e+.038*r)*255;
      buf[p*4+3]=(r+1)*127.5;
    }
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const p=i+j*n;
      const dx=relief[(i+1)%n+j*n]-relief[(i+n-1)%n+j*n];
      const dy=relief[i+((j+1)%n)*n]-relief[i+((j+n-1)%n)*n];
      buf[p*4]=sat(.5+dx*.58)*255;
      buf[p*4+1]=sat(.5+dy*.75)*255;
    }
    return buf;
  }

  return { driftPixels };
})();
