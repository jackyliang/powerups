// The pixel renderer. It turns a model into pixel art in this order:
//  1. Find which face shows at nine points in every pixel. Depth only, so it's quick.
//  2. Each pixel goes to the part most of its points show, then to that part's commonest color. Nothing is blended.
//  3. Light picks one of five tones, cool in shadow and warm in light. Lone pixels join their neighbors.
//  4. Glass, highlights on outer corners, and lines in each part's own dark color. Lamps get one navy outline, for a dark page.
// The two quick checks in step 2 are written for a grid of 3.
const INK={
 grid:3,       // test points across one pixel
 need:4,       // points out of nine that make a pixel solid. While turning: 5 if it was empty, 3 if it was solid
 colors:12,    // most colors in one texture
 tones:5,      // steps of light
 dark:.44,     // light at the lowest step
 bright:1.06,  // light at the highest step
 hold:.04,     // while turning, a flat face keeps its tone until the light is this far past the limit (1 is one tone)
 keep:1.5,     // extra votes for the color a pixel had in the last picture
 crease:.743,  // cosine of 42°. Sharper edges stay sharp, others are shaded round
 corner:.78,   // cosine of 39°. Sharper corners can catch light
 line:4/160,   // depth jump that makes a line, as a part of the picture's width
};
const {sin,cos,min,max,sqrt,round,abs,floor,cbrt}=Math,G=INK.grid,GG=G*G,NONE=-1e5;

// ---- Color ----
// The same color further round the wheel: t=1 is a full round. Keeps the glow and glass flags.
function turnHue(c,t){
 const r=c>>16&255,g=c>>8&255,b=c&255,hi=max(r,g,b),lo=min(r,g,b),d=hi-lo;if(!d||!t)return c;
 const h=(hi===r?(g-b)/d+6:hi===g?(b-r)/d+2:(r-g)/d+4)+t*6,on=n=>{const k=(n+h)%6;return round(hi-d*max(0,min(1,k,4-k)))};
 return (c&~0xffffff)|on(5)<<16|on(3)<<8|on(1);
}
// OKLab, where equal steps look equal: lightness, then two for hue and strength.
const toLinear=Float32Array.from({length:256},(_,i)=>{const c=i/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});
const fromLinear=v=>{v=v<=.0031308?v*12.92:1.055*max(v,0)**(1/2.4)-.055;return v<0?0:v>1?255:round(v*255)};
const known=new Map();
function lab(c){
 c&=0xffffff;let o=known.get(c);if(o)return o;const R=toLinear[c>>16],G=toLinear[c>>8&255],B=toLinear[c&255];
 const l=cbrt(.4122214708*R+.5363325363*G+.0514459929*B),m=cbrt(.2119034982*R+.6806995451*G+.1073969566*B),s=cbrt(.0883024619*R+.2817188376*G+.6299787005*B);
 o=[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
 if(known.size>1e5)known.clear();known.set(c,o);return o;
}
function unlab(L,a,b){
 const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;
 return fromLinear(4.0767416621*l-3.3077115913*m+.2309699292*s)<<16|fromLinear(-1.2684380046*l+2.6097574011*m-.3413193965*s)<<8|fromLinear(-.0041960863*l-.7034186147*m+1.707614701*s);
}
const apart=(p,q)=>sqrt((p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2);
const onCanvas=c=>((c&255)<<16|c&0xff00|c>>16&255|0xff000000)>>>0; // 0xRRGGBB in the order a canvas wants
// One tone of a color, from 0 (darkest) up. Dark ones lean to violet and keep their strength, light ones lean warm.
const paints=new Map();
function toneOf(c,n){
 const key=(c&0xffffff)*16+n;let r=paints.get(key);if(r!==undefined)return r;
 const i=INK.dark+(INK.bright-INK.dark)*(n+.5)/INK.tones,light=(i-.76)/.31;
 const [L,A,B]=lab(min(255,(c>>16&255)*i+3)<<16|min(255,(c>>8&255)*i)<<8|min(255,(c&255)*i+max(0,10*(1-light))));
 const d=max(0,(.8-i)/.36),u=max(0,(i-.85)/.21),C=sqrt(A*A+B*B);
 r=onCanvas(unlab(L-.012*d,A*(1+.14*d)+.004*d,B*(1+.05*d)-.009*d+.006*u*min(1,C/.04)));
 if(paints.size>1e5)paints.clear();paints.set(key,r);return r;
}
// A part's line: its own color, much darker and toward violet. Lighter on the side the light comes from.
const inks=new Map();
function inkOf(c,lift){
 const key=(c&0xffffff)*2+lift;let r=inks.get(key);if(r!==undefined)return r;const [L,A,B]=lab(c);
 r=onCanvas(unlab(min(lift?.47:.36,L*(lift?.56:.43)+(lift?.05:.03)),A*.75+.008,B*.7-.022));
 if(inks.size>1e5)inks.clear();inks.set(key,r);return r;
}

// ---- Things that stay the same while a piece turns, worked out once ----
// A texture as a short list of colors and a number per cell. More than twelve colors are brought down to twelve (k-means).
const indexed=new WeakMap();
function indexOf(tex,few){
 let r=indexed.get(tex);if(r)return r;const count=new Map();for(const c of tex.data)count.set(c,(count.get(c)||0)+1);
 const holes=count.delete(-1),plain=[...count].filter(([c])=>!(c&0x1000000)).map(([c,n])=>({c,n,o:lab(c)})),colors=[],to=new Map([[-1,65535]]);
 for(const c of count.keys())if(c&0x1000000){to.set(c,colors.length);colors.push(c)}
 if(!few||plain.length<=INK.colors)for(const {c} of plain){to.set(c,colors.length);colors.push(c)}
 else{
  const list=plain.length>1500?plain.filter((_,i)=>i%Math.ceil(plain.length/1500)===0):plain,mid=[list.reduce((a,b)=>b.n>a.n?b:a).o];
  const near=o=>{let b=0,d=9;for(let i=0;i<mid.length;i++){const q=apart(mid[i],o);if(q<d){d=q;b=i}}return b};
  while(mid.length<INK.colors){let best,d=-1;for(const e of list){const q=apart(mid[near(e.o)],e.o)*e.n**.12;if(q>d){d=q;best=e}}mid.push(best.o)}
  for(let k=0;k<10;k++){const sum=mid.map(()=>[0,0,0,0]);for(const e of list){const s=sum[near(e.o)];for(let i=0;i<3;i++)s[i]+=e.o[i]*e.n;s[3]+=e.n}
   sum.forEach((s,i)=>{if(s[3])mid[i]=[s[0]/s[3],s[1]/s[3],s[2]/s[3]]})}
  const base=colors.length;for(const p of mid)colors.push(unlab(...p));for(const e of plain)to.set(e.c,base+near(e.o));
 }
 r={w:tex.w,h:tex.h,holes,colors,light:colors.map(c=>lab(c)[0]),cell:tex.smooth?null:Uint16Array.from(tex.data,c=>to.get(c))};indexed.set(tex,r);return r;
}
// Which faces belong to one part (they share corners), and how round each corner is.
const studied=new WeakMap();
function study(m){
 let s=studied.get(m);if(s)return s;const v=m.base||m.verts,{faces}=m,F=faces.length/5,V=v.length/3;
 const up=new Int32Array(V).map((_,i)=>i),root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i},join=(a,b)=>{up[root(a)]=root(b)};
 // Corners in the same place count as one.
 const bits=2**Math.ceil(Math.log2(V*2+2)),table=new Int32Array(bits).fill(-1),weld=new Int32Array(V),at=new Int32Array(V*3).map((_,i)=>round(v[i]*500));
 for(let i=0;i<V;i++){const x=at[i*3],y=at[i*3+1],z=at[i*3+2];let h=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&bits-1;
  for(;;h=h+1&bits-1){const j=table[h];if(j<0){table[h]=weld[i]=i;break}if(at[j*3]===x&&at[j*3+1]===y&&at[j*3+2]===z){weld[i]=j;join(i,j);break}}}
 const n=new Float64Array(F*3),size=new Float64Array(F),head=new Int32Array(V+1);
 for(let f=0;f<F;f++){
  const a=faces[f*5],b=faces[f*5+1],c=faces[f*5+2];join(a/3,b/3);join(b/3,c/3);
  const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2];
  const x=n[f*3]=uy*wz-uz*wy,y=n[f*3+1]=uz*wx-ux*wz,z=n[f*3+2]=ux*wy-uy*wx;size[f]=sqrt(x*x+y*y+z*z)||1e-9;
  for(let j=0;j<3;j++)head[weld[faces[f*5+j]/3]+1]++;
 }
 for(let i=0;i<V;i++)head[i+1]+=head[i];const fill=head.slice(),near=new Int32Array(F*3);
 for(let f=0;f<F;f++)for(let j=0;j<3;j++)near[fill[weld[faces[f*5+j]/3]]++]=f;
 // A corner leans toward every face that meets there, except across a real edge. It's kept as amounts of the face's
 // two sides and its normal, so it stays right when the part moves.
 const lean=new Float32Array(F*9);
 for(let f=0;f<F;f++){
  const a=faces[f*5],b=faces[f*5+1],c=faces[f*5+2],nx=n[f*3]/size[f],ny=n[f*3+1]/size[f],nz=n[f*3+2]/size[f];
  const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2],uu=ux*ux+uy*uy+uz*uz,uw=ux*wx+uy*wy+uz*wz,ww=wx*wx+wy*wy+wz*wz,D=uu*ww-uw*uw;
  for(let j=0;j<3;j++){
   let x=0,y=0,z=0;const p=weld[faces[f*5+j]/3];
   for(let q=head[p];q<head[p+1];q++){const g=near[q],d=(nx*n[g*3]+ny*n[g*3+1]+nz*n[g*3+2])/size[g];if(abs(d)<INK.crease)continue;const w=d<0?-1:1;x+=w*n[g*3];y+=w*n[g*3+1];z+=w*n[g*3+2]}
   const l=sqrt(x*x+y*y+z*z),o=f*9+j*3;if(!l||D<1e-12){lean[o+2]=1;continue}
   x/=l;y/=l;z/=l;const pu=x*ux+y*uy+z*uz,pw=x*wx+y*wy+z*wz;
   lean[o]=(pu*ww-pw*uw)/D;lean[o+1]=(pw*uu-pu*uw)/D;lean[o+2]=x*nx+y*ny+z*nz;
  }
 }
 const part=new Int32Array(F),pale=new Float32Array(F),kind=new Uint8Array(F),soft=new Uint8Array(F),texs=new Array(F).fill(null);
 for(let f=0;f<F;f++){
  const c=faces[f*5+3],t=faces[f*5+4];part[f]=root(faces[f*5]/3)+1;pale[f]=lab(c)[0];soft[f]=m.fur||m.soft||t?.[0].soft?1:0;
  kind[f]=c&0x8000000?3:c&0x2000000?2:0; // 3 is a hair, 2 is glass
  if(t){texs[f]=indexOf(t[0],!m.fur);if(!kind[f]&&texs[f].holes)kind[f]=1}
 }
 studied.set(m,s={lean,part,pale,kind,soft,texs,glass:kind.includes(2)});return s;
}

// ---- Drawing ----
// A texture with more detail than there are pixels: the average of what one pixel covers, across and down.
const vStep=(ux,vx,det,t)=>(-vx*t[4]+ux*t[6])/det;
function blend(tex,x,y,across,down){
 const x0=max(0,floor(x*tex.w-across/2+.5)),y0=max(0,floor(y*tex.h-down/2+.5)),x1=min(tex.w,max(x0+1,floor(x*tex.w+across/2+.5))),y1=min(tex.h,max(y0+1,floor(y*tex.h+down/2+.5)));
 let r=0,g=0,b=0,n=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const c=tex.data[j*tex.w+i];r+=c>>16&255;g+=c>>8&255;b+=c&255;n++}
 return n?round(r/n)<<16|round(g/n)<<8|round(b/n):tex.data[min(tex.h-1,y0)*tex.w+min(tex.w-1,x0)];
}
// One row of one face: it shows wherever nothing nearer has been drawn.
function fillRow(near,top,g,end,z,dz,f){for(;g<=end;g++,z+=dz)if(z>=near[g]-.0001){near[g]=z;top[g]=f}}
// The cell of a texture that all nine points of a pixel land on, or -2 if they don't agree.
function sameCell(t,plane,o,x,y){
 const {w,h,cell}=t,ax=plane[o+7],bx=plane[o+8],ay=plane[o+10],by=plane[o+11],x0=plane[o+6]+ax*x+bx*y,y0=plane[o+9]+ay*x+by*y;let v=-2;
 for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){
  let X=x0+(ax*a+bx*b)/3|0,Y=y0+(ay*a+by*b)/3|0;if(X<0)X=0;else if(X>=w)X=w-1;if(Y<0)Y=0;else if(Y>=h)Y=h-1;
  const c=cell[Y*w+X];if(v===-2){if(c===65535)return -2;v=c}else if(c!==v)return -2;
 }
 return v;
}
// Working memory, used again for every picture of the same size, and for every model up to the biggest so far.
let room={},desk={F:0};
// before is an empty object that belongs to one view of one piece. Pass the same one every frame and tones and highlights
// hold still instead of flickering. Without it, each picture stands alone.
function render(m,yaw,W,H,before){
 const {verts,faces,cx,cy,cz,radius,span,tilt,lamp,power=1,hue=0,fit=1,drop=0}=m,{lean,part,pale,kind,soft,texs,glass}=study(m),F=faces.length/5,n=W*H,w=W*G,h=H*G;
 const c=cos(yaw),s=sin(yaw),ct=cos(tilt),st=sin(tilt),k=fit*min(W*.895/(2*radius),H*.87/span),p=m.screen;
 if(room.W!==W||room.H!==H)room={W,H,near:new Float32Array(w*h),top:new Int32Array(w*h),Z:new Float32Array(n),col:new Int32Array(n),lit:new Float32Array(n),face:new Int32Array(n),id:new Int32Array(n),tone:new Int8Array(n),rgb:new Uint32Array(n),glint:new Uint8Array(n)};
 if(desk.F<F)desk={F,plane:new Float64Array(F*12),flat:new Float32Array(F*5),flatTone:new Int8Array(F)};
 const {near,top,Z,col,lit,face,id,tone,rgb,glint}=room,{plane,flat,flatTone}=desk,held=before?before.held||=new Int8Array(F).fill(-1):null;
 let left=1/0,right=-1/0,high=1/0,low=-1/0;
 for(let i=0;i<verts.length;i+=3){
  const x=verts[i]-cx,y=verts[i+1]-cy,z=verts[i+2]-cz,d=z*c-x*s,X=p[i]=W*.5+k*(x*c+z*s),Y=p[i+1]=H*(.48+drop)+k*(st*d-ct*y);p[i+2]=k*(ct*d+st*y);
  if(X<left)left=X;if(X>right)right=X;if(Y<high)high=Y;if(Y>low)low=Y;
 }
 const L=max(0,floor(left)),R=min(W-1,Math.ceil(right)),T=max(0,floor(high)),B=min(H-1,Math.ceil(low));
 near.fill(NONE,T*G*w,(B+1)*G*w);top.fill(-1,T*G*w,(B+1)*G*w);Z.fill(NONE);face.fill(-1);id.fill(0);rgb.fill(0);
 const shining=lamp?m.lit=new Uint8Array(n):null,panes=[],hairs=[],mid=(G-1)/2,e=.00001;
 // 1. Which face shows where. Everything about a face is a flat plane across the picture: depth, light and texture.
 for(let f=0,i=0;f<F;f++,i+=5){
  const a=faces[i],b=faces[i+1],d=faces[i+2],ax=p[a],ay=p[a+1],az=p[a+2],ux=p[b]-ax,uy=p[b+1]-ay,uz=p[b+2]-az,vx=p[d]-ax,vy=p[d+1]-ay,vz=p[d+2]-az,det=ux*vy-uy*vx;
  if(abs(det)<.00012)continue;
  const x0=max(L*G,Math.ceil((ax+min(0,ux,vx))*G+mid)),x1=min(R*G+G-1,floor((ax+max(0,ux,vx))*G+mid)),y0=max(T*G,Math.ceil((ay+min(0,uy,vy))*G+mid)),y1=min(B*G+G-1,floor((ay+max(0,uy,vy))*G+mid));
  if(x1<x0||y1<y0)continue;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,side=Math.sign(det),inv=side/sqrt(nx*nx+ny*ny+det*det),X=nx*inv,Y=ny*inv,D=det*inv,light=-.53*X-.76*Y+.38*D;
  const o=f*5;flat[o]=X;flat[o+1]=Y;flat[o+2]=D;flat[o+3]=light;flat[o+4]=round(34*max(0,-.38*X-.55*Y+.74*D)**18);
  // u and v go from 0 to 1 along the two sides. Per real pixel: iu, iv across and ju, jv down.
  const iu=vy/det,ju=-vx/det,iv=-uy/det,jv=ux/det,u0=-ax*iu-ay*ju,v0=-ax*iv-ay*jv,q=f*12,l=f*9,turn=-side/k;
  const shade=j=>{const A=lean[l+j]*turn,E=lean[l+j+1]*turn,N=lean[l+j+2],qx=A*ux+E*vx+N*X,qy=A*uy+E*vy+N*Y,qz=A*uz+E*vz+N*D;return .72+.31*(-.53*qx-.76*qy+.38*qz)+.07*qz};
  const l0=shade(0),lu=shade(3)-l0,lv=shade(6)-l0;
  const zx=iu*uz+iv*vz,zy=ju*uz+jv*vz,z0=az+u0*uz+v0*vz;
  plane[q]=l0+u0*lu+v0*lv;plane[q+1]=iu*lu+iv*lv;plane[q+2]=ju*lu+jv*lv;plane[q+3]=z0;plane[q+4]=zx;plane[q+5]=zy;
  flatTone[f]=-1;
  if(abs(plane[q+1])+abs(plane[q+2])<1e-5){
   const v=(l0-INK.dark)/(INK.bright-INK.dark)*INK.tones,had=held?held[f]:-1;let b=max(0,min(INK.tones-1,floor(v)));
   if(had>=0&&abs(had-b)===1&&abs(v-max(b,had))<INK.hold)b=had;flatTone[f]=b;if(held)held[f]=b}
  const t=faces[i+4];if(t){const P=t[0].w,Q=t[0].h;plane[q+6]=(t[1]+u0*t[3]+v0*t[5])*P;plane[q+7]=(iu*t[3]+iv*t[5])*P;plane[q+8]=(ju*t[3]+jv*t[5])*P;plane[q+9]=(t[2]+u0*t[4]+v0*t[6])*Q;plane[q+10]=(iu*t[4]+iv*t[6])*Q;plane[q+11]=(ju*t[4]+jv*t[6])*Q}
  const what=kind[f];if(what>1){(what===2?panes:hairs).push(f);continue}
  const du=iu/G,dv=iv/G,dt=-du-dv,dz=zx/G,ru=1/du,rv=1/dv,rt=1/dt;
  for(let y=y0;y<=y1;y++){
   const yy=(y-mid)/G,U=u0+yy*ju-mid*du,V=v0+yy*jv-mid*dv,E=1-U-V;let from=x0,to=x1;
   if(du>0)from=max(from,Math.ceil((-e-U)*ru));else if(du<0)to=min(to,floor((-e-U)*ru));else if(U<-e)continue;
   if(dv>0)from=max(from,Math.ceil((-e-V)*rv));else if(dv<0)to=min(to,floor((-e-V)*rv));else if(V<-e)continue;
   if(dt>0)from=max(from,Math.ceil((-e-E)*rt));else if(dt<0)to=min(to,floor((-e-E)*rt));else if(E<-e)continue;
   let z=z0+zy*yy+(from-mid)*dz;const row=y*w;
   if(what){const {w:P,h:Q}=t[0],cell=texs[f].cell;
    for(let x=from;x<=to;x++,z+=dz){const g=row+x;if(z<near[g]-.0001)continue;const xx=(x-mid)/G;
     if(cell){let X=plane[q+6]+plane[q+7]*xx+plane[q+8]*yy|0,Y=plane[q+9]+plane[q+10]*xx+plane[q+11]*yy|0;if(X<0)X=0;else if(X>=P)X=P-1;if(Y<0)Y=0;else if(Y>=Q)Y=Q-1;if(cell[Y*P+X]===65535)continue}
     near[g]=z;top[g]=f}
   }else fillRow(near,top,row+from,row+to,z,dz,f)
  }
 }
 // 2. Nine points become one pixel.
 // When the vote is close, a pixel keeps what it showed in the last picture.
 const was=before?.id?.length===n?before:null,ids=new Int32Array(GG),px=new Float64Array(GG),py=new Float64Array(GG),cs=new Int32Array(GG),ls=new Float64Array(GG),turned=new Map();
 const colorOf=f=>{const q=faces[f*5+3];if(!hue||!(q&0x1000000))return q;let r=turned.get(q);if(r===undefined)turned.set(q,r=turnHue(q,hue));return r};
 for(let y=T;y<=B;y++)for(let x=L,i=y*W+L,g0=y*G*w+L*G;x<=R;x++,i++,g0+=G){
  let q=0,one=true;const f0=top[g0+w+1];
  // Most pixels show one face, and most of those one color.
  if(f0>=0&&top[g0]===f0&&top[g0+1]===f0&&top[g0+2]===f0&&top[g0+w]===f0&&top[g0+w+2]===f0&&top[g0+2*w]===f0&&top[g0+2*w+1]===f0&&top[g0+2*w+2]===f0){
   const o=f0*12,t=texs[f0];let v=-1;if(t)v=t.cell?sameCell(t,plane,o,x,y):-2;
   if(v>=-1){col[i]=v<0?colorOf(f0):t.colors[v];face[i]=f0;id[i]=part[f0];lit[i]=plane[o]+plane[o+1]*x+plane[o+2]*y;Z[i]=plane[o+3]+plane[o+4]*x+plane[o+5]*y;continue}
  }
  for(let b=0;b<G;b++)for(let a=0,g=g0+b*w;a<G;a++,g++){const f=top[g];if(f<0)continue;ids[q]=f;px[q]=x+(a-mid)/G;py[q]=y+(b-mid)/G;if(f!==ids[0])one=false;q++}
  const mine=was?was.id[i]:0;if(q<(mine?INK.need-1:mine===0&&was?INK.need+1:INK.need))continue;
  if(!one){
   let best=part[ids[0]],most=0;for(let a=0;a<q;a++){let v=0;const me=part[ids[a]];for(let b=0;b<q;b++)if(part[ids[b]]===me)v++;if(me===mine)v+=1.5;if(v>most){most=v;best=me}}
   let r=0;for(let a=0;a<q;a++)if(part[ids[a]]===best){ids[r]=ids[a];px[r]=px[a];py[r]=py[a];r++}q=r;
  }
  let pick=0,sum=0,deep=0;
  if(one&&q===GG){const o=ids[0]*12;sum=q*(plane[o]+plane[o+1]*x+plane[o+2]*y);deep=q*(plane[o+3]+plane[o+4]*x+plane[o+5]*y)}
  else for(let a=0;a<q;a++){const o=ids[a]*12;sum+=plane[o]+plane[o+1]*px[a]+plane[o+2]*py[a];deep+=plane[o+3]+plane[o+4]*px[a]+plane[o+5]*py[a]}
  if(m.fur){let d=9;for(let a=0;a<q;a++){const v=abs(px[a]-x)+abs(py[a]-y);if(v<d){d=v;pick=a}}}
  const from=m.fur?pick:0,to=m.fur?pick+1:q;let same=true,avg=0;
  for(let a=from;a<to;a++){
   const f=ids[a],t=texs[f];
   if(!t){cs[a]=colorOf(f);ls[a]=pale[f]}
   else{const o=f*12;
    if(!t.cell&&a>from&&f===ids[a-1]){cs[a]=cs[a-1];ls[a]=ls[a-1]}
    else if(!t.cell){const t4=faces[f*5+4];cs[a]=blend(t4[0],(plane[o+6]+plane[o+7]*x+plane[o+8]*y)/t.w,(plane[o+9]+plane[o+10]*x+plane[o+11]*y)/t.h,abs(plane[o+7]),abs(plane[o+11]));ls[a]=lab(cs[a])[0]}
    else{let X=plane[o+6]+plane[o+7]*px[a]+plane[o+8]*py[a]|0,Y=plane[o+9]+plane[o+10]*px[a]+plane[o+11]*py[a]|0;if(X<0)X=0;else if(X>=t.w)X=t.w-1;if(Y<0)Y=0;else if(Y>=t.h)Y=t.h-1;const v=t.cell[Y*t.w+X];
     if(v===65535){cs[a]=cs[a?a-1:0];ls[a]=ls[a?a-1:0]}else{cs[a]=t.colors[v];ls[a]=t.light[v]}}
    if(one&&!t.cell){pick=a;same=true;break}}
   if(cs[a]!==cs[from])same=false;avg+=ls[a];
  }
  // The commonest color wins, with extra weight for one that stands out, so thin marks survive.
  if(!same){avg/=q;let t=-1;for(let a=0;a<q;a++){let v=0;for(let b=0;b<q;b++)if(cs[a]===cs[b])v++;v*=1+2.2*abs(ls[a]-avg);if(mine===part[ids[a]]&&cs[a]===was.col[i])v*=INK.keep;if(v>t){t=v;pick=a}}}
  col[i]=cs[pick];face[i]=ids[pick];id[i]=part[ids[pick]];lit[i]=sum/q;Z[i]=deep/q;
 }
 if(before){before.col||=new Int32Array(n);if(before.col.length!==n)before.col=new Int32Array(n);before.col.set(col)}
 // 3. Light, in five steps. A flat face has one tone, and keeps it while its light is near the line between two.
 const tones=INK.tones,fur=m.fur;
 for(let y=T;y<=B;y++)for(let i=y*W+L,end=y*W+R;i<=end;i++){
  if(face[i]<0)continue;const b=flatTone[face[i]];tone[i]=b<0?max(0,min(tones-1,floor((lit[i]-INK.dark)/(INK.bright-INK.dark)*tones))):b;
 }
 // A pixel unlike all eight neighbors joins them: always in tone, and in color if it's close.
 const Y0=max(1,T),Y1=min(H-2,B),X0=max(1,L),X1=min(W-2,R),around=[-1,1,-W,W,-W-1,-W+1,W-1,W+1],votes=new Int32Array(tones);
 if(!fur)for(let y=Y0;y<=Y1;y++)for(let i=y*W+X0,end=y*W+X1;i<=end;i++){
  if(face[i]<0||soft[face[i]])continue;const me=id[i],b=tone[i],q=col[i];let j=0;
  for(;j<8;j++){const d=i+around[j];if(id[d]===me&&tone[d]===b&&col[d]===q)break}if(j<8)continue;
  votes.fill(0);let most=0,to=b;for(const d of around)if(id[i+d]===me){const v=++votes[tone[i+d]];if(v>most){most=v;to=tone[i+d]}}
  if(most>=4)tone[i]=to;
  if(texs[face[i]]){let best=0,to=q;for(const d of around)if(id[i+d]===me){let v=0;for(const g of around)if(id[i+g]===me&&col[i+g]===col[i+d])v++;if(v>best){best=v;to=col[i+d]}}if(best>=5&&apart(lab(to),lab(q))<.16)col[i]=to}
 }
 if(before){if(!was)before.id=new Int32Array(n);before.id.set(id)}
 // Lit lamp parts, fur, woven cloth (tex.soft) and glass are shaded smoothly. A lamp that isn't fully on fades toward its plain material.
 const smooth=(q,I,f)=>{
  const o=f*5,R=q>>16&255,A=q>>8&255,E=q&255;if(!(q&0x1000000)){const hl=flat[o+4];return (min(255,R*I+hl+3)|(min(255,A*I+hl)|0)<<8|(min(255,E*I+hl+10*(1-flat[o+3]))|0)<<16|0xff000000)>>>0}
  let r=min(255,R+3)|0,g=A,b=E;
  if(lamp&&power<1){const keep=lamp.keep??.08,t=(.4+.6*(.3*R+.59*A+.11*E)/255)*(1-keep),off=(c,n)=>min(255,((lamp.off>>n&255)*t+c*keep)*I+flat[o+4]);r=off(R,16)*(1-power)+r*power|0;g=off(A,8)*(1-power)+g*power|0;b=off(E,0)*(1-power)+b*power|0}
  return (r|g<<8|b<<16|0xff000000)>>>0};
 const paint=(i,step)=>{const q=col[i];return q&0x1000000||soft[face[i]]?smooth(q,lit[i],face[i]):toneOf(q,max(0,min(tones,tone[i]+step)))};
 for(let y=T;y<=B;y++)for(let i=y*W+L,end=y*W+R;i<=end;i++)if(face[i]>=0){rgb[i]=paint(i,0);if(shining&&col[i]&0x1000000)shining[i]=1}
 // 4. Glass goes over what's behind it, from back to front. A light that's on shines through clear glass.
 const pane=glass?room.pane||=new Uint8Array(n):null;if(glass)pane.fill(0);
 // Highlights: where a surface bends away from you, on the side with more light. The part has to be three pixels wide
 // on both sides, so slats and wires stay plain.
 const threshold=W*INK.line;glint.fill(0);
 for(let y=max(3,T);y<=min(H-4,B);y++)for(let i=y*W+max(3,L),end=y*W+min(W-4,R);i<=end;i++){
  const f=face[i];if(f<0||col[i]&0x1000000)continue;const me=id[i];
  for(let j=0;j<4;j++){const d=around[j],g=face[i+d];if(g===f||id[i+d]!==me||abs(Z[i+d]-Z[i])>threshold)continue;
   const a=f*5,b=g*5,X=flat[a]-flat[b],Y=flat[a+1]-flat[b+1];
   if(flat[a]*flat[b]+flat[a+1]*flat[b+1]+flat[a+2]*flat[b+2]<INK.corner&&(j<2?X*d:Y*(j===2?-1:1))<0&&flat[a+3]>=flat[b+3]&&id[i-d]===me&&id[i-2*d]===me&&id[i+2*d]===me&&id[i+3*d]===me){glint[i]=1;break}}
 }
 // One highlight for a small bevel, and none for a lone dot or a clump.
 const all=glint.slice();for(let i=W;i<n-3*W-3;i++)if(all[i]&&((!all[i+W]&&(all[i+2*W]||all[i+3*W]))||(!all[i+1]&&(all[i+2]||all[i+3]))))glint[i]=0;
 for(let i=W+1;i<n-W-1;i++)if(glint[i]){let q=0;for(const d of around)if(glint[i+d])q++;if(q<1||q>3)glint[i]=2}
 for(let i=0;i<n;i++)if(glint[i]===2)glint[i]=0;
 // A highlight only shows next to where one was in the last picture, so none of them sparkles for a single frame.
 if(before){const raw=glint.slice(),old=before.raw;if(old?.length===n)for(let i=W+1;i<n-W-1;i++)if(raw[i]&&!old[i]){let j=0;while(j<8&&!old[i+around[j]])j++;if(j===8)glint[i]=0}before.raw=raw}
 for(let y=Y0;y<=Y1;y++)for(let i=y*W+X0,end=y*W+X1;i<=end;i++)if(glint[i]&&face[i]>=0&&!(col[i]&0x1000000)){
  if(!soft[face[i]]){rgb[i]=paint(i,1);continue}const q=rgb[i];rgb[i]=(min(255,(q&255)*1.12+6)|(min(255,(q>>8&255)*1.12+5)|0)<<8|(min(255,(q>>16&255)*1.12+3)|0)<<16|0xff000000)>>>0}
 if(glass){
  const far=f=>p[faces[f*5]+2]+p[faces[f*5+1]+2]+p[faces[f*5+2]+2];panes.sort((a,b)=>far(a)-far(b));
  for(const f of panes)cover(f,(i,z,q,o)=>{
   if(z<Z[i]-.0001)return;const clear=faces[f*5+3]&0x4000000,I=.72+.31*flat[f*5+3]+.07*flat[f*5+2],paint=smooth(q,I,f),old=rgb[i],lit=clear&&shining?.[i]&&!(q&0x1000000),a=lit?.17*(1-.75*(m.power??1)):clear?.17:.62,under=(old>>>24)/255*(1-a),all=a+under,on=s=>((paint>>>s&255)*a+(old>>>s&255)*under)/all|0;
   rgb[i]=(on(0)|on(8)<<8|on(16)<<16|(all*255|0)<<24)>>>0;pane[i]=1;if(!clear)Z[i]=z;if(!clear||face[i]<0)col[i]=q;if(shining&&!lit)shining[i]=q&0x1000000?1:0;
  });
 }
 // Every pixel whose middle is on a face, at its real size. For the few things that aren't sampled nine times.
 function cover(f,put){
  const a=faces[f*5],b=faces[f*5+1],d=faces[f*5+2],ax=p[a],ay=p[a+1],ux=p[b]-ax,uy=p[b+1]-ay,vx=p[d]-ax,vy=p[d+1]-ay,det=ux*vy-uy*vx,q=f*12,t=faces[f*5+4],flags=faces[f*5+3]&0x7000000;if(abs(det)<.001)return;
  const x0=max(0,Math.ceil(ax+min(0,ux,vx))),x1=min(W-1,floor(ax+max(0,ux,vx))),y0=max(0,Math.ceil(ay+min(0,uy,vy))),y1=min(H-1,floor(ay+max(0,uy,vy)));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const u=((x-ax)*vy-(y-ay)*vx)/det,v=((y-ay)*ux-(x-ax)*uy)/det;if(u<-e||v<-e||u+v>1+e)continue;
   let color=colorOf(f);if(t){const tex=t[0];color=tex.data[min(tex.h-1,max(0,floor(plane[q+9]+plane[q+10]*x+plane[q+11]*y)))*tex.w+min(tex.w-1,max(0,floor(plane[q+6]+plane[q+7]*x+plane[q+8]*y)))];if(color===-1)continue}
   put(y*W+x,plane[q+3]+plane[q+4]*x+plane[q+5]*y,color)}
 }
 // Lines: round the outside, and inside where the depth jumps. Inside corners get one tone darker.
 const out=new Uint32Array(n);
 for(let y=1;y<H-1;y++)for(let i=y*W+1,end=(y+1)*W-1;i<end;i++){
  const q=rgb[i],z=Z[i];
  if(!q){
   const a=rgb[i-1],b=rgb[i+1],u=rgb[i-W],d=rgb[i+W];if(!(a||b||u||d))continue;
   if(lamp){out[i]=0xe5482c29;continue}
   let c=0,l=9;for(let j=0;j<4;j++){const g=i+around[j];if(rgb[g]){const v=lab(col[g])[0];if(v<l){l=v;c=col[g]}}}
   out[i]=(inkOf(c,(d||b)&&!u&&!a?1:0)&0xffffff|0xf5000000)>>>0;continue;
  }
  // Compare with the slope on the opposite side, so a tilted flat surface isn't mistaken for a corner.
  let dz=0;
  for(let j=0;j<4;j++){const o=around[j],d=Z[i+o]-z;if(d<=threshold*.48)continue;const far=Z[i-o],slope=far<-9e4?(d<threshold*1.2?d:0):max(0,z-far);if(d-slope>dz)dz=d-slope}
  if(dz<=threshold*.48){out[i]=q;continue}
  const hard=dz>threshold,me=id[i],easy=glass&&pane[i];
  if(!easy&&!(col[i]&0x1000000)){
   // Something only a pixel or two wide has no room for a line of its own.
   if(hard){const thin=d=>id[i-d]!==me&&(id[i+d]!==me||id[i+2*d]!==me);if(!thin(1)&&!thin(W)){out[i]=inkOf(col[i],0);continue}}
   else if(!soft[face[i]]){out[i]=paint(i,-1);continue}
  }
  const factor=hard?.56:.81;out[i]=(q&0xff000000|((q&255)*factor+6)|(((q>>8&255)*factor+4)<<8)|(((q>>16&255)*factor+11)<<16))>>>0;
 }
 // Hairs go on last. Against the page a white hair would vanish, so there it's drawn in soft gray.
 for(const f of hairs)cover(f,(i,z)=>{if(z>=Z[i])out[i]=onCanvas(rgb[i]?faces[f*5+3]:0xb4aca4)});
 return out;
}
