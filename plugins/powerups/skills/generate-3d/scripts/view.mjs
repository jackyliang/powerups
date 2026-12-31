// node view.mjs model.js out.png [angle...]   Draws a model from several sides, to compare with photos.
// An angle is yaw or yaw,pitch in radians: 0 is the front, -1.57 the +X side, 3.14 the back. Pitch 1.57 looks straight down.
// To match a photo, add how far away the camera was in cm: yaw,pitch,distance. Without it there is no perspective.
// All views share one scale. OPEN=0..1 sets how far moving parts are open (1 if left out). Lamps are always on.
import {writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import {load} from './load.mjs';
const SIZE=700,FINE=3,N=SIZE*FINE,BACK=[150,150,152]; // each pixel is the average of FINE x FINE
const GLOW=0x1000000,GLASS=0x2000000,CLEAR=0x4000000;
const {sin,cos,min,max,abs,floor,ceil,hypot}=Math;
const [file,out,...angles]=process.argv.slice(2);
if(!out){console.error('node view.mjs model.js out.png [yaw[,pitch[,distance]] ...]  (radians, cm)');process.exit(1)}
const {model,yaw:turned=-.62}=load(file);if(process.env.OPEN)model.pose(+process.env.OPEN);
const {verts,faces}=model,F=faces.length/5;
if(!F||!verts.every(Number.isFinite))throw Error(F?'Some points are not numbers. Check the sizes passed to the helpers.':'The model is empty.');
const views=(angles.length?angles:[`${turned},.34`,'0','-1.57','3.14','2.5,.34',`${turned},1.05`]).map(a=>{
 const [yaw,pitch=0,...far]=a.split(',').map(Number);if(![yaw,pitch,...far].every(Number.isFinite))throw Error(`Not an angle: ${a}`);return [yaw,pitch,...far]});

// Every corner's normal: the average of the faces that meet there, except across a sharp edge.
function normals(){
 const flat=new Float64Array(F*3),area=new Float64Array(F),near=new Map(),all=new Float64Array(F*9);
 const spot=i=>`${Math.round(verts[i]*500)},${Math.round(verts[i+1]*500)},${Math.round(verts[i+2]*500)}`;
 const spots=Array.from({length:verts.length/3},(_,i)=>spot(i*3));
 for(let f=0;f<F;f++){
  const [a,b,c]=faces.slice(f*5,f*5+3),[ux,uy,uz,vx,vy,vz]=[b,c].flatMap(p=>[0,1,2].map(n=>verts[p+n]-verts[a+n]));
  const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];flat.set(n,f*3);area[f]=hypot(...n)||1e-9;
  for(const p of new Set([a,b,c].map(i=>spots[i/3])))near.has(p)?near.get(p).push(f):near.set(p,[f]);
 }
 for(let f=0;f<F;f++)for(let j=0;j<3;j++){
  let x=0,y=0,z=0;
  for(const g of near.get(spots[faces[f*5+j]/3])){
   const d=(flat[f*3]*flat[g*3]+flat[f*3+1]*flat[g*3+1]+flat[f*3+2]*flat[g*3+2])/area[f]/area[g];
   if(abs(d)<.75)continue;const s=d<0?-1:1;x+=s*flat[g*3];y+=s*flat[g*3+1];z+=s*flat[g*3+2]} // faces may be wound either way
  const l=hypot(x,y,z)||1;all.set([x/l,y/l,z/l],f*9+j*3);
 }
 return all;
}
const normal=normals();

// Where each point lands: right, down and toward the viewer.
const turns=views.map(([yaw,pitch])=>{const c=cos(yaw),s=sin(yaw),C=cos(pitch),S=sin(pitch);
 return (x,y,z)=>{const d=z*c-x*s;return [x*c+z*s,S*d-C*y,C*d+S*y]}});
const middle=[0,1,2].map(n=>{let lo=1/0,hi=-1/0;for(let i=n;i<verts.length;i+=3){lo=min(lo,verts[i]);hi=max(hi,verts[i])}return (lo+hi)/2});
const placed=turns.map((turn,v)=>{const far=views[v][2],mid=turn(...middle),p=new Float64Array(verts.length),lo=[1/0,1/0],hi=[-1/0,-1/0];
 for(let i=0;i<p.length;i+=3){const q=turn(verts[i],verts[i+1],verts[i+2]);
  if(far){const gap=far-q[2]+mid[2];if(gap<=0)throw Error(`The camera is inside the object: ${far} cm is too close.`); // nearer points spread out
   for(const n of [0,1])q[n]=mid[n]+(q[n]-mid[n])*far/gap;q[2]=far*far/gap}
  p.set(q,i);for(const n of [0,1]){lo[n]=min(lo[n],q[n]);hi[n]=max(hi[n],q[n])}}
 return {p,lo,hi}});
const scale=N*.92/max(...placed.flatMap(({lo,hi})=>[hi[0]-lo[0],hi[1]-lo[1]]),1e-6);

function draw(turn,{p,lo,hi}){
 const rgb=new Float32Array(N*N*3),depth=new Float32Array(N*N).fill(-1/0);for(let i=0;i<rgb.length;i++)rgb[i]=BACK[i%3];
 for(let i=0;i<p.length;i+=3)for(const n of [0,1])p[i+n]=N/2+(p[i+n]-(lo[n]+hi[n])/2)*scale;
 function triangle(f){
  const [a,b,c,paint,tex]=faces.slice(f*5,f*5+5),ax=p[a],ay=p[a+1],ux=p[b]-ax,uy=p[b+1]-ay,vx=p[c]-ax,vy=p[c+1]-ay,det=ux*vy-uy*vx;
  if(abs(det)<1e-6)return;
  // Light comes from the upper left, and faces are lit from whichever side you see.
  const light=[0,3,6].map(j=>{const [x,y,z]=turn(...normal.subarray(f*9+j,f*9+j+3)),s=det<0?1:-1;return .72+s*(.31*(-.53*x-.76*y+.38*z)+.07*z)});
  const x0=max(0,ceil(min(ax,p[b],p[c])-.5)),x1=min(N-1,floor(max(ax,p[b],p[c])-.5)),y0=max(0,ceil(min(ay,p[b+1],p[c+1])-.5)),y1=min(N-1,floor(max(ay,p[b+1],p[c+1])-.5));
  const glass=paint&GLASS,edge=glass?0:-1e-6,alpha=!glass?1:paint&CLEAR?.17:.62;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const X=x+.5-ax,Y=y+.5-ay,u=(X*vy-Y*vx)/det,v=(Y*ux-X*uy)/det;if(u<edge||v<edge||u+v>1-edge)continue;
   const i=y*N+x,z=p[a+2]+u*(p[b+2]-p[a+2])+v*(p[c+2]-p[a+2]);if(z<depth[i]-1e-4)continue;
   let color=paint;
   if(tex){const [t,tu,tv,bu,bv,cu,cv]=tex,cell=(s,n)=>max(0,min(n-1,floor(s*n)));
    color=t.data[cell(tv+u*bv+v*cv,t.h)*t.w+cell(tu+u*bu+v*cu,t.w)];if(color===-1)continue} // -1 is a hole
   let I=light[0]+u*(light[1]-light[0])+v*(light[2]-light[0]);if((color|paint)&GLOW)I=.8+.2*I; // glowing: nearly flat, but its shape still shows
   for(let n=0;n<3;n++)rgb[i*3+n]+=(min(255,(color>>16-8*n&255)*I)-rgb[i*3+n])*alpha;
   if(!glass)depth[i]=z;
  }
 }
 const far=f=>p[faces[f*5]+2]+p[faces[f*5+1]+2]+p[faces[f*5+2]+2],panes=[];
 for(let f=0;f<F;f++)faces[f*5+3]&GLASS?panes.push(f):triangle(f);
 panes.map(f=>[far(f),f]).sort((a,b)=>a[0]-b[0]).forEach(([,f])=>triangle(f)); // glass goes over the rest, back to front
 return rgb;
}

const cols=min(3,views.length),W=cols*SIZE,H=ceil(views.length/cols)*SIZE,row=W*3+1,png=Buffer.alloc(row*H);
for(let y=0;y<H;y++)for(let x=0;x<W*3;x++)png[y*row+1+x]=BACK[x%3];
turns.forEach((turn,n)=>{
 const rgb=draw(turn,placed[n]),left=n%cols*SIZE,top=floor(n/cols)*SIZE;
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)for(let c=0;c<3;c++){
  let sum=0;for(let b=0;b<FINE;b++)for(let a=0;a<FINE;a++)sum+=rgb[((y*FINE+b)*N+x*FINE+a)*3+c];
  png[(top+y)*row+1+(left+x)*3+c]=sum/FINE/FINE}
});
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
const chunk=(type,data)=>{const b=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([u32(data.length),b,u32(crc32(b))])};
writeFileSync(out,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(W),u32(H),Buffer.from([8,2,0,0,0])])),
 chunk('IDAT',deflateSync(png,{level:6})),chunk('IEND',Buffer.alloc(0))]));
const size=[0,1,2].map(n=>{let lo=1/0,hi=-1/0;for(let i=n;i<verts.length;i+=3){lo=min(lo,verts[i]);hi=max(hi,verts[i])}
 return `${'xyz'[n]} ${(hi-lo).toFixed(1)} (${lo.toFixed(1)} to ${hi.toFixed(1)})`});
console.log(`${F} triangles. Size in cm: ${size.join(', ')}`);
console.log(`Views as yaw,pitch[,distance], left to right: ${views.map(v=>v.join()).join('  ')}`);
