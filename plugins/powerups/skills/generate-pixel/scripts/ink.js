// The pixel renderer. It turns a model into pixel art in this order:
//  1. Find which face shows at nine points in every pixel. Depth only, so it's quick.
//  2. Each pixel goes to the part most of its points show, then to that part's commonest color. Nothing is blended.
//  3. Light picks one of five tones, cool in shadow and warm in light. Lone pixels join their neighbors.
//  4. Glass, highlights on outer corners, and lines in each part's own dark color. Lamps get one navy outline, for a dark page.
// Step 2 is written for a grid of 3.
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
const {sin,cos,min,max,sqrt,round,abs,floor,ceil,exp,hypot,cbrt}=Math,G=INK.grid,GG=G*G,MID=(G-1)/2,NONE=-1e5,HAIR=.00001,SLACK=.0001;
const TONES=INK.tones,DARK=INK.dark,SPAN=INK.bright-INK.dark;
// What a face's color number also says, and full opacity in the order a canvas wants. All colors in the pictures are kept as
// signed whole numbers: iPhones treat anything over 2^31 as a decimal, which is slower.
const GLOW=0x1000000,GLASS=0x2000000,CLEAR=0x4000000,THREAD=0x8000000,SOLID=0xff<<24,PLAIN=-1,WOVEN=-2,HOLE=65535;

// ---- Color ----
// The same color further round the wheel: t=1 is a full round. Keeps the glow and glass flags.
function turnHue(c,t){
 const r=c>>16&255,g=c>>8&255,b=c&255,hi=max(r,g,b),lo=min(r,g,b),d=hi-lo;if(!d||!t)return c;
 const h=(hi===r?(g-b)/d+6:hi===g?(b-r)/d+2:(r-g)/d+4)+t*6,on=n=>{const k=(n+h)%6;return round(hi-d*max(0,min(1,k,4-k)))};
 return (c&~0xffffff)|on(5)<<16|on(3)<<8|on(1);
}
// The colors of all faces, with the lit ones turned.
function turnLights(color,tint,hue){for(let f=0;f<color.length;f++)if(color[f]&GLOW)tint[f]=f&&color[f]===color[f-1]?tint[f-1]:turnHue(color[f],hue)}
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
const onCanvas=c=>((c&255)<<16|c&0xff00|c>>16&255|SOLID); // 0xRRGGBB in the order a canvas wants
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
// The same from a short table, for the thousands of pixels in a picture. Most ask for the same few.
const toneKey=new Int32Array(4096).fill(-1),toneInk=new Int32Array(4096);
function tinted(c,n){
 const key=(c&0xffffff)*16+n,at=(key^key>>>13)&4095;if(toneKey[at]!==key){toneInk[at]=toneOf(c,n);toneKey[at]=key}return toneInk[at];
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
 let r=indexed.get(tex);if(r)return r;const {data,w,h}=tex,found=[],often=[],own=tex.smooth?null:new Int32Array(data.length);
 // Neighbors mostly share a color, so it's only looked up where it changes. table is a small hash table, which grows.
 let bits=1023,table=new Int32Array(bits+1).fill(-1);const slot=c=>{let h=Math.imul(c,-1640531527)>>>10&bits;while(table[h]>=0&&found[table[h]]!==c)h=h+1&bits;return h};
 for(let i=0,last=0,e=-1;i<data.length;i++){
  const c=data[i]|0;if(e<0||c!==last){last=c;let h=slot(c);e=table[h];if(e<0){
   if(found.length*2>bits){bits=bits*4+3;table=new Int32Array(bits+1).fill(-1);for(let k=0;k<found.length;k++)table[slot(found[k])]=k;h=slot(c)}
   table[h]=e=found.length;found.push(c);often.push(0)}}
  often[e]++;if(own)own[i]=e}
 const holes=table[slot(-1)]>=0,colors=[],to=new Uint16Array(found.length).fill(HOLE),plain=[];
 for(let e=0;e<found.length;e++){const c=found[e];if(c===-1)continue;if(c&GLOW){to[e]=colors.length;colors.push(c)}else plain.push(e)}
 // Cloth that's averaged later doesn't need the rest.
 if(own){if(!few||plain.length<=INK.colors)for(const e of plain){to[e]=colors.length;colors.push(found[e])}else fewer(plain,found,often,to,colors)}
 const cell=own&&new Uint16Array(own.length);if(own)for(let i=0;i<own.length;i++)cell[i]=to[own[i]];
 r={w,h,holes,colors,raw:null,light:few?colors.map(c=>lab(c)[0]):[],cell};indexed.set(tex,r);return r;
}
function fewer(plain,found,often,to,colors){
 const N=plain.length,K=INK.colors,o=new Float64Array(N*3),mid=new Float64Array(K*3),list=N>1500?plain.filter((_,i)=>i%ceil(N/1500)===0):plain,M=list.length;
 const read=l=>{for(let e=0;e<l.length;e++){const q=lab(found[l[e]]|0);o[e*3]=q[0];o[e*3+1]=q[1];o[e*3+2]=q[2]}};read(list);
 // Start from the commonest, then keep adding the one that's furthest from them all. at is the nearest so far, and far how far that is.
 const at=new Uint8Array(N),far=new Float64Array(M).fill(9),pull=Float64Array.from(list,e=>often[e]**.12);let best=0;for(let e=1;e<M;e++)if(often[list[e]]>often[list[best]])best=e;
 for(let n=0;n<K;n++){
  const x=mid[n*3]=o[best*3],y=mid[n*3+1]=o[best*3+1],z=mid[n*3+2]=o[best*3+2];let d=-1;
  for(let e=0;e<M;e++){const p=x-o[e*3],q=y-o[e*3+1],r=z-o[e*3+2],v=sqrt(p*p+q*q+r*r);if(v<far[e]){far[e]=v;at[e]=n}const u=far[e]*pull[e];if(u>d){d=u;best=e}}
 }
 // Then each moves to the middle of the colors nearest to it, until none of them changes sides.
 let settled=false;const sum=new Float64Array(K*4);
 for(let k=0;k<10&&!settled;k++){
  sum.fill(0);for(let e=0;e<M;e++){const s=at[e]*4,n=often[list[e]];sum[s]+=o[e*3]*n;sum[s+1]+=o[e*3+1]*n;sum[s+2]+=o[e*3+2]*n;sum[s+3]+=n}
  for(let i=0;i<K;i++){const n=sum[i*4+3];if(n)for(let j=0;j<3;j++)mid[i*3+j]=sum[i*4+j]/n}
  settled=nearest(o,mid,at,M);
 }
 if(M<N){read(plain);nearest(o,mid,at,N)}
 const base=colors.length;for(let i=0;i<K;i++)colors.push(unlab(mid[i*3],mid[i*3+1],mid[i*3+2]));for(let e=0;e<N;e++)to[plain[e]]=base+at[e];
}
// Which middle each color is nearest to. Says whether nothing changed.
function nearest(o,mid,at,n){
 let same=true;
 for(let e=0;e<n;e++){const x=o[e*3],y=o[e*3+1],z=o[e*3+2];let b=0,d=81;
  for(let i=0;i<mid.length;i+=3){const p=mid[i]-x,q=mid[i+1]-y,r=mid[i+2]-z,v=p*p+q*q+r*r;if(v<d&&sqrt(v)<sqrt(d)){d=v;b=i}}
  b/=3;if(at[e]!==b){at[e]=b;same=false}}
 return same;
}
// Which faces belong to one part (they share corners), and how round each corner is.
const studied=new WeakMap();
function study(m){
 let s=studied.get(m);if(s)return s;const v=Float64Array.from(m.base||m.verts),F=m.faces.length/5,tri=new Int32Array(F*3);
 for(let f=0;f<F;f++)for(let j=0;j<3;j++)tri[f*3+j]=m.faces[f*5+j];
 const part=new Int32Array(F),weld=weldCorners(v,tri,part),n=new Float64Array(F*3),size=new Float64Array(F);
 normals(v,tri,n,size);const lean=leanCorners(v,tri,weld,n,size),looks=listFaces(m,F),shells={count:0,rings:[],of:new Int32Array(F)};
 s={F,tri,part,far:new Float64Array(F),lean,even:evenOf(lean),...looks,back:backsOf(v,tri,weld,n,size,looks.kind,m,shells),of:shells.of,rings:shells.rings,gaps:new Float64Array(shells.count*4+4)};studied.set(m,s);m.shape=s;return s; // the floor shadow in draw.js uses its lists too
}
// Whether a face has the same light all over, because its three corners lean the same way: 2 is exactly, 1 is nearly.
function evenOf(lean){
 const even=new Uint8Array(lean.length/9);
 for(let f=0,l=0;l<lean.length;f++,l+=9){let d=0;for(let j=0;j<3;j++){const a=lean[l+j];d=max(d,abs(lean[l+j+3]-a),abs(lean[l+j+6]-a))}even[f]=d===0?2:d<.02?1:0}
 return even;
}
function weldCorners(v,tri,part){
 const V=v.length/3,F=part.length,up=new Int32Array(V),root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i},join=(a,b)=>{up[root(a)]=root(b)};
 // Corners in the same place count as one.
 const bits=2**Math.ceil(Math.log2(V*2+2)),table=new Int32Array(bits).fill(-1),weld=new Int32Array(V),at=new Int32Array(V*3);
 for(let i=0;i<V;i++)up[i]=i;for(let i=0;i<V*3;i++)at[i]=round(v[i]*500);
 for(let i=0;i<V;i++){const x=at[i*3],y=at[i*3+1],z=at[i*3+2];let h=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&bits-1;
  for(;;h=h+1&bits-1){const j=table[h];if(j<0){table[h]=weld[i]=i;break}if(at[j*3]===x&&at[j*3+1]===y&&at[j*3+2]===z){weld[i]=j;join(i,j);break}}}
 for(let i=0;i<F*3;i+=3){join(tri[i]/3,tri[i+1]/3);join(tri[i+1]/3,tri[i+2]/3)}
 for(let f=0;f<F;f++)part[f]=root(tri[f*3]/3)+1;return weld;
}
// Which way each face looks, as long as twice its size.
function normals(v,tri,n,size){
 for(let f=0;f<size.length;f++){
  const a=tri[f*3],b=tri[f*3+1],c=tri[f*3+2],ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2];
  const x=n[f*3]=uy*wz-uz*wy,y=n[f*3+1]=uz*wx-ux*wz,z=n[f*3+2]=ux*wy-uy*wx;size[f]=sqrt(x*x+y*y+z*z)||1e-9;
 }
}
// Faces of a closed solid never show from behind: the solid itself is in the way. That's a third of all the drawing. back is 1 or -1
// for the way round such a face's corners run on the picture when it looks away, and 0 for a face that can show from both sides.
function backsOf(v,tri,weld,n,size,kind,m,shells){
 const F=size.length,back=new Int8Array(F),shut=m.shut?.(),name=new Int32Array(F*3);
 for(let i=0;i<F*3;i++)name[i]=tri[i]/3;
 if(closed(v,shut,tri,name,n,size,kind,back)===F)return back;
 // What's still open may close where corners share a place, as long as they move together.
 const run=new Int32Array(weld.length);m.parts?.forEach(({from,to},i)=>run.fill(i+1,from/3,to/3));
 for(let i=0;i<name.length;i++){const w=weld[name[i]];if(run[w]===run[name[i]])name[i]=w}
 closed(v,shut,tri,name,n,size,kind,back);
 // What's left may be a tube or a bowl.
 closed(v,shut,tri,name,n,size,kind,back,shells);for(let i=0;i<F*3;i++)name[i]=tri[i]/3;closed(v,shut,tri,name,n,size,kind,back,shells);return back;
}
// Six times the space between a face and the corner o.
function inside(v,o,a,b,c){
 const x=v[o],y=v[o+1],z=v[o+2],ax=v[a]-x,ay=v[a+1]-y,az=v[a+2]-z,bx=v[b]-x,by=v[b+1]-y,bz=v[b+2]-z,cx=v[c]-x,cy=v[c+1]-y,cz=v[c+2]-z;return ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
}
const flush=(n,size,g,h)=>abs(n[g*3]*n[h*3]+n[g*3+1]*n[h*3+1]+n[g*3+2]*n[h*3+2])>.9999*size[g]*size[h];
// With shells, one with openings counts too. See openings.
function closed(v,shut,tri,name,n,size,kind,back,shells){
 // Each side of a face finds the one other face that has it too. mate is -1 if there's none, and -2 if there are more.
 const F=size.length,N=F*3,first=new Int32Array(v.length/3).fill(-1),next=new Int32Array(N),other=new Int32Array(N),mate=new Int32Array(N).fill(-1),turn=new Int8Array(F),list=new Int32Array(F);let done=0;
 for(let f=0;f<F;f++){
  if(back[f])continue;const o=f*3;if(name[o]===name[o+1]||name[o+1]===name[o+2]||name[o]===name[o+2]){turn[f]=2;continue}
  for(let j=0;j<3;j++){const a=name[o+j],b=name[j<2?o+j+1:o],lo=a<b?a:b,far=a<b?b:a;let g=first[lo];
   while(g>=0&&other[g]!==far)g=next[g];
   if(g<0){other[o+j]=far;next[o+j]=first[lo];first[lo]=o+j}else if(mate[g]===-1){mate[g]=o+j;mate[o+j]=g}else mate[g]=mate[o+j]=-2}
 }
 // Go from face to face. In a solid, all of them can be turned the same way round, and the space inside says which way is out.
 for(let f=0;f<F;f++){
  if(back[f]||turn[f])continue;let many=1,ok=true,room=0;list[0]=f;turn[f]=1;const o=tri[f*3],sides=[],folds=[];
  for(let e=0;e<many;e++){
   const g=list[e],t=turn[g],a=tri[g*3];if(kind[g])ok=false;if(ok)room+=t*((v[a]-v[o])*n[g*3]+(v[a+1]-v[o+1])*n[g*3+1]+(v[a+2]-v[o+2])*n[g*3+2]);
   for(let j=0;j<3;j++){
    const i=g*3+j,k=mate[i];if(k<0){if(k===-1&&shells)sides.push(i);else ok=false;continue}const h=k/3|0,u=name[i]===name[k]?-t:t;
    if(!turn[h]){turn[h]=u;list[many++]=h}else if(turn[h]!==u)ok=false;if(!ok||k<i)continue;
    // A face folded flat onto the next one is a cap that spills over its own outline, so all that lie the same way are still drawn.
    if(u*t*(n[g*3]*n[h*3]+n[g*3+1]*n[h*3+1]+n[g*3+2]*n[h*3+2])<-.9999*size[g]*size[h]&&!folds.some(e=>flush(n,size,e,g)))folds.push(g);
   }
  }
  // An opening counts as covered by a lid from its first corner.
  const rings=ok&&sides.length?ringsOf(v,tri,name,turn,sides,list,many):[],lids=v=>{let q=0;for(const {ends} of rings||[])for(let e=2;e<ends.length;e+=2)q+=inside(v,o,ends[0],ends[e],ends[e+1]);return q};if(!rings)ok=false;room+=lids(v);
  // A switch that flips by turning itself inside out has no lasting outside.
  if(ok&&shut){let was=0;for(let e=0;e<many;e++){const g=list[e]*3;was+=turn[list[e]]*inside(shut,o,tri[g],tri[g+1],tri[g+2])}if((was+lids(shut))*room<=0)ok=false}
  if(ok&&abs(room)>1e-9){done+=many;if(rings.length){shells.count++;for(const r of rings){r.shell=shells.count;r.way=room>0?1:-1;shells.rings.push(r)}for(let e=0;e<many;e++)shells.of[list[e]]=shells.count}for(let e=0;e<many;e++){const g=list[e];back[g]=folds.length&&folds.some(h=>flush(n,size,g,h))?0:room>0?turn[g]:-turn[g]}}
 }
 return done;
}
// The openings of a shell. ends has the two corners of every side round the rim, in the order that a lid would have them.
function ringsOf(v,tri,name,turn,sides,list,many){
 const at=new Map(),up=sides.map((_,e)=>e),root=e=>{while(up[e]!==e)e=up[e]=up[up[e]];return e},rings=new Map();
 sides.forEach((i,e)=>{for(const k of [i,i%3===2?i-2:i+1]){const g=at.get(name[k]);if(g===undefined)at.set(name[k],e);else up[root(e)]=root(g)}});
 sides.forEach((i,e)=>{const r=root(e),j=i%3===2?i-2:i+1,on=turn[i/3|0]>0;let q=rings.get(r);if(!q)rings.set(r,q={ends:[],shell:0,way:1,x:0,y:0,z:0,wide:0});q.ends.push(tri[on?j:i],tri[on?i:j])});
 for(const q of rings.values()){
  const e=q.ends,o=e[0];let X=0,Y=0,Z=0,far=0,off=0;
  for(let i=0;i<e.length;i+=2){const a=e[i],b=e[i+1],ax=v[a]-v[o],ay=v[a+1]-v[o+1],az=v[a+2]-v[o+2],bx=v[b]-v[o],by=v[b+1]-v[o+1],bz=v[b+2]-v[o+2];X+=ay*bz-az*by;Y+=az*bx-ax*bz;Z+=ax*by-ay*bx}
  const l=sqrt(X*X+Y*Y+Z*Z)||1;for(const a of e){const x=v[a]-v[o],y=v[a+1]-v[o+1],z=v[a+2]-v[o+2];far=max(far,abs(x),abs(y),abs(z));off=max(off,abs(x*X+y*Y+z*Z)/l)}
  // The lid has to be flat, and the shell mustn't pass through it. Or else the lid would tell nothing.
  if(off>far*.001)return null;let cx=0,cy=0,cz=0,reach=0;for(const a of e){cx+=v[a]/e.length;cy+=v[a+1]/e.length;cz+=v[a+2]/e.length}for(const a of e)reach=max(reach,(v[a]-cx)**2+(v[a+1]-cy)**2+(v[a+2]-cz)**2);
  // Two rims close together are the edge of a thin double wall, whose sides may cross.
  for(const r of rings.values())if(r.wide&&(r.x-cx)**2+(r.y-cy)**2+(r.z-cz)**2<reach*.01&&abs(sqrt(r.wide)-sqrt(reach))<sqrt(reach)*.1)return null;
  q.x=cx;q.y=cy;q.z=cz;q.wide=reach;const over=a=>{const d=((v[a]-v[o])*X+(v[a+1]-v[o+1])*Y+(v[a+2]-v[o+2])*Z)/l;return abs(d)<far*.001?0:d};
  for(let i=0;i<many;i++)for(let j=0;j<3;j++){const a=tri[list[i]*3+j],b=tri[list[i]*3+(j+1)%3],p=over(a),q=over(b);if(p<0===q<0)continue;const t=p/(p-q);
   if((v[a]+(v[b]-v[a])*t-cx)**2+(v[a+1]+(v[b+1]-v[a+1])*t-cy)**2+(v[a+2]+(v[b+2]-v[a+2])*t-cz)**2<reach*.998)return null}
  q.ends=Int32Array.from(e);
 }
 return [...rings.values()];
}
// A tube or a bowl shows its inside only through its openings. gaps is where on the picture those that look this way are, per shell:
// left, right, top, bottom. Everywhere else its far side is hidden, like a solid's.
function openings(p,{rings,gaps}){
 for(let i=0;i<gaps.length;i+=4){gaps[i]=gaps[i+2]=1e9;gaps[i+1]=gaps[i+3]=-1e9}
 for(let r=0;r<rings.length;r++){
  const {ends,shell,way}=rings[r],o=ends[0],X=p[o],Y=p[o+1];let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,size=0;
  for(let e=0;e<ends.length;e+=2){const a=ends[e],b=ends[e+1],x=p[a],y=p[a+1];size+=(x-X)*(p[b+1]-Y)-(y-Y)*(p[b]-X);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(size*way>.5)continue;const g=shell*4;gaps[g]=min(gaps[g],x0-1);gaps[g+1]=max(gaps[g+1],x1+1);gaps[g+2]=min(gaps[g+2],y0-1);gaps[g+3]=max(gaps[g+3],y1+1);
 }
}
// A corner leans toward every face that meets there, except across a real edge. It's kept as amounts of the face's
// two sides and its normal, so it stays right when the part moves.
function leanCorners(v,tri,weld,n,size){
 const F=size.length,V=weld.length,head=new Int32Array(V+1);
 for(let i=0;i<F*3;i++)head[weld[tri[i]/3]+1]++;
 for(let i=0;i<V;i++)head[i+1]+=head[i];const fill=head.slice(),near=new Int32Array(F*3);
 for(let f=0;f<F;f++)for(let j=0;j<3;j++)near[fill[weld[tri[f*3+j]/3]]++]=f;
 const lean=new Float32Array(F*9),C=INK.crease;
 for(let f=0;f<F;f++){
  const a=tri[f*3],b=tri[f*3+1],c=tri[f*3+2],nx=n[f*3]/size[f],ny=n[f*3+1]/size[f],nz=n[f*3+2]/size[f];
  const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2],wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2],uu=ux*ux+uy*uy+uz*uz,uw=ux*wx+uy*wy+uz*wz,ww=wx*wx+wy*wy+wz*wz,D=uu*ww-uw*uw;
  for(let j=0;j<3;j++){
   let x=0,y=0,z=0;const p=weld[tri[f*3+j]/3];
   for(let q=head[p],end=head[p+1];q<end;q++){const g=near[q],X=n[g*3],Y=n[g*3+1],Z=n[g*3+2],d=nx*X+ny*Y+nz*Z,s=size[g];if(d/s>=C){x+=X;y+=Y;z+=Z}else if(d/s<=-C){x-=X;y-=Y;z-=Z}}
   const l=sqrt(x*x+y*y+z*z),o=f*9+j*3;if(!l||D<1e-12){lean[o+2]=1;continue}
   x/=l;y/=l;z/=l;const pu=x*ux+y*uy+z*uz,pw=x*wx+y*wy+z*wz;
   lean[o]=(pu*ww-pw*uw)/D;lean[o+1]=(pw*uu-pu*uw)/D;lean[o+2]=x*nx+y*ny+z*nz;
  }
 }
 return lean;
}
// What a face looks like, as plain lists of numbers. Everything a model needs is made here at once: adding a field to it later
// makes every function that reads it slower on iPhones. look has four per face: where its texture starts in cells (PLAIN: none, WOVEN:
// it's averaged from raw instead), the texture's width and height, and where its colors start in dye.
function listFaces(m,F){
 const {faces}=m,pale=new Float32Array(F),kind=new Uint8Array(F),soft=new Uint8Array(F),color=new Int32Array(F),uv=new Float64Array(F*6),look=new Int32Array(F*4),raw=new Array(F).fill(null);
 const used=new Map(),dyes=[],lights=[],panes=[],hairs=[],first=new Map(),plain=new Map(),own=new Int32Array(F);let many=0,smooth=false;
 for(let f=0;f<F;f++){
  const c=color[f]=faces[f*5+3],t=faces[f*5+4];pale[f]=f&&c===color[f-1]?pale[f-1]:lab(c)[0];soft[f]=m.fur||m.soft||t?.[0].soft?1:0;look[f*4]=PLAIN;
  kind[f]=c&THREAD?3:c&GLASS?2:0; // 3 is a hair, 2 is glass, 1 has holes
  if(kind[f])(kind[f]>2?hairs:panes).push(f);
  if(c&GLOW||soft[f])smooth=true;if(!t)continue;
  const x=indexOf(t[0],!m.fur);let u=used.get(x);if(!kind[f]&&x.holes)kind[f]=1;
  if(!u){used.set(x,u=[x.cell?many:WOVEN,x.w,x.h,dyes.length]);if(x.cell)many+=x.cell.length;x.colors.forEach((c,i)=>{dyes.push(c);lights.push(x.light[i]||0);if(c&GLOW)smooth=true})}
  look.set(u,f*4);if(!x.cell||kind[f]>1)raw[f]=x.raw||=t[0].data instanceof Int32Array?t[0].data:Int32Array.from(t[0].data);for(let j=0;j<6;j++)uv[f*6+j]=t[j+1];
 }
 const cells=new Uint16Array(many);for(const [x,[at]] of used)if(at>=0)cells.set(x.cell,at);
 // The plain faces' colors come last. pale is a shorter number than light, so they stay apart.
 for(let f=0;f<F;f++){const c=color[f];if(!plain.has(c)){plain.set(c,dyes.length);dyes.push(c);lights.push(pale[f])}own[f]=plain.get(c)}
 const spare=dyes.length,name=Int32Array.from(dyes,(c,i)=>{if(!first.has(c))first.set(c,i);return first.get(c)}),reach=new Uint8Array(many);
 for(const [x,[at]] of used)if(at>=0)reachOf(x.cell,x.w,x.h,reach,at);for(let j=0;j<GG;j++){dyes.push(0);lights.push(0)}
 return {pale,kind,soft,color,uv,look,cells,reach,raw,smooth,own,name:Int32Array.from(dyes,(_,i)=>i<spare?name[i]:i),spare,tally:new Int32Array(dyes.length),dye:Int32Array.from(dyes),light:Float64Array.from(lights),panes,order:[panes.slice(),panes.slice()],hairs};
}
// For every cell of a texture, how large a square from there to the right and down has just one color. 0 for a hole.
function reachOf(cell,w,h,reach,at){
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x,c=cell[i];let r=c===HOLE?0:1;
  if(r&&x<w-1&&y<h-1&&cell[i+1]===c&&cell[i+w]===c&&cell[i+w+1]===c)r=min(255,1+min(reach[at+i+1],reach[at+i+w],reach[at+i+w+1]));reach[at+i]=r}
}

// ---- Drawing ----
// Every step is a small function of its own that only sees lists of numbers, and the ones that go over the picture do one row per
// call. That's for iPhones. Their engine guesses the kinds of numbers a function works with, and when a guess is wrong it drops
// to its slowest mode until the function is called again. In one big function that was the rest of the picture, and its fast
// version took so long to make that it was hardly ever used.

// Working memory, used again for every picture of the same size, and for every model up to the biggest so far.
let room={},desk={F:0};
function roomFor(W,H){
 if(room.W===W&&room.H===H)return room;const n=W*H;
 return room={W,H,near:new Float32Array(n*GG),top:new Int32Array(n*GG),Z:new Float32Array(n),col:new Int32Array(n),lit:new Float32Array(n),face:new Int32Array(n),id:new Int32Array(n),tone:new Int8Array(n),rgb:new Int32Array(n),glint:new Uint8Array(n),marks:new Int32Array(n),unlit:new Uint8Array(n),pane:new Uint8Array(n),
  around:Int32Array.of(-1,1,-W,W,-W-1,-W+1,W-1,W+1),hard:new Int32Array(W),cloth:new Int32Array(W),mix:new Int32Array(W*(2+2*GG)),blank:new Int32Array(n),rows:Int32Array.of(0,H-1),spot:null,deep:null,hue:null};
}
// Empties the rows the last picture was on. The others still are.
function tidy(room,T,B){
 const {W,Z,face,id,rgb,pane,glint,rows}=room,a=rows[0]*W,b=(rows[1]+1)*W;Z.fill(NONE,a,b);face.fill(-1,a,b);id.fill(0,a,b);rgb.fill(0,a,b);pane.fill(0,a,b);glint.fill(0,a,b);rows[0]=T;rows[1]=B;
}
// Per face: plane is depth, light and texture as flat planes across the picture. flat is which way it faces, its light and its
// shine. edge is where u and v are 0, and how they grow per pixel. box is the points it covers, and seen whether it shows at all.
function deskFor(F){
 return desk.F>=F?desk:desk={F,plane:new Float64Array(F*12),flat:new Float32Array(F*5),flatTone:new Int8Array(F),edge:new Float64Array(F*6),box:new Int32Array(F*4),seen:new Uint8Array(F),held:new Int8Array(F),tint:new Int32Array(F)};
}
// Turns the model and puts its corners on the picture. Fills view with the pixels it covers: left, right, top, bottom.
const view=new Int32Array(4);
function place(v,p,cx,cy,cz,yaw,tilt,k,mx,my,W,H){
 const c=cos(yaw),s=sin(yaw),ct=cos(tilt),st=sin(tilt);
 let left=1/0,right=-1/0,high=1/0,low=-1/0;
 for(let i=0;i<v.length;i+=3){
  const x=v[i]-cx,y=v[i+1]-cy,z=v[i+2]-cz,d=z*c-x*s,X=mx+k*(x*c+z*s),Y=my+k*(st*d-ct*y);p[i]=X;p[i+1]=Y;p[i+2]=k*(ct*d+st*y);
  if(X<left)left=X;if(X>right)right=X;if(Y<high)high=Y;if(Y>low)low=Y;
 }
 view[0]=max(0,floor(left));view[1]=min(W-1,ceil(right));view[2]=max(0,floor(high));view[3]=min(H-1,ceil(low));
}
// The light at one corner of a face, which leans toward its neighbors.
function cornerLight(lean,l,turn,ux,uy,uz,vx,vy,vz,X,Y,D){
 const A=lean[l]*turn,E=lean[l+1]*turn,N=lean[l+2],qx=A*ux+E*vx+N*X,qy=A*uy+E*vy+N*Y,qz=A*uz+E*vz+N*D;return .72+.31*(-.53*qx-.76*qy+.38*qz)+.07*qz;
}
const away=(g,o,x,y,ux,uy,vx,vy)=>x+max(0,ux,vx)<g[o]||x+min(0,ux,vx)>g[o+1]||y+max(0,uy,vy)<g[o+2]||y+min(0,uy,vy)>g[o+3];
// 1a. Works out each face as flat planes.
function layOut(p,s,desk,held,k,L,R,T,B){
 const {F,tri,lean,even,uv,look,back,of,gaps}=s,{plane,flat,flatTone,edge,box,seen}=desk,shines=s.smooth||s.panes.length>0,left=L*G,right=R*G+G-1,high=T*G,low=B*G+G-1;
 for(let f=0;f<F;f++){
  seen[f]=0;
  const a=tri[f*3],b=tri[f*3+1],d=tri[f*3+2],ax=p[a],ay=p[a+1],az=p[a+2],ux=p[b]-ax,uy=p[b+1]-ay,uz=p[b+2]-az,vx=p[d]-ax,vy=p[d+1]-ay,vz=p[d+2]-az,det=ux*vy-uy*vx;
  // A solid's far side stays hidden. It only keeps up its tone, for when it comes round.
  if(abs(det)<.00012)continue;const far=det*back[f]>0&&(of[f]===0||away(gaps,of[f]*4,ax,ay,ux,uy,vx,vy));if(far&&!even[f])continue;
  const x0=max(left,ceil((ax+min(0,ux,vx))*G+MID)),x1=min(right,floor((ax+max(0,ux,vx))*G+MID)),y0=max(high,ceil((ay+min(0,uy,vy))*G+MID)),y1=min(low,floor((ay+max(0,uy,vy))*G+MID));
  if(x1<x0||y1<y0)continue;
  if(!far)seen[f]=1;box[f*4]=x0;box[f*4+1]=x1;box[f*4+2]=y0;box[f*4+3]=y1;
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,side=det<0?-1:1,inv=side/sqrt(nx*nx+ny*ny+det*det),X=nx*inv,Y=ny*inv,D=det*inv;
  const o=f*5;flat[o]=X;flat[o+1]=Y;flat[o+2]=D;flat[o+3]=-.53*X-.76*Y+.38*D;if(shines)flat[o+4]=round(34*max(0,-.38*X-.55*Y+.74*D)**18);
  // u and v go from 0 to 1 along the two sides. Per real pixel: iu, iv across and ju, jv down.
  const iu=vy/det,ju=-vx/det,iv=-uy/det,jv=ux/det,u0=-ax*iu-ay*ju,v0=-ax*iv-ay*jv,q=f*12,l=f*9,turn=-side/k,g=f*6;
  edge[g]=u0;edge[g+1]=iu;edge[g+2]=ju;edge[g+3]=v0;edge[g+4]=iv;edge[g+5]=jv;
  const l0=cornerLight(lean,l,turn,ux,uy,uz,vx,vy,vz,X,Y,D),lu=even[f]>1?0:cornerLight(lean,l+3,turn,ux,uy,uz,vx,vy,vz,X,Y,D)-l0,lv=even[f]>1?0:cornerLight(lean,l+6,turn,ux,uy,uz,vx,vy,vz,X,Y,D)-l0,lx=iu*lu+iv*lv,ly=ju*lu+jv*lv;
  plane[q]=l0+u0*lu+v0*lv;plane[q+1]=lx;plane[q+2]=ly;plane[q+3]=az+u0*uz+v0*vz;plane[q+4]=iu*uz+iv*vz;plane[q+5]=ju*uz+jv*vz;
  // A flat face has one tone, and keeps it while its light is near the line between two.
  if(abs(lx)+abs(ly)<1e-5){
   const v=(l0-DARK)/SPAN*TONES,had=held[f];let b=max(0,min(TONES-1,floor(v)));
   if(had>=0&&abs(had-b)===1&&abs(v-max(b,had))<INK.hold)b=had;flatTone[f]=held[f]=b;
  }else flatTone[f]=-1;
  if(!far&&look[f*4]!==PLAIN){const P=look[f*4+1],Q=look[f*4+2];
   plane[q+6]=(uv[g]+u0*uv[g+2]+v0*uv[g+4])*P;plane[q+7]=(iu*uv[g+2]+iv*uv[g+4])*P;plane[q+8]=(ju*uv[g+2]+jv*uv[g+4])*P;
   plane[q+9]=(uv[g+1]+u0*uv[g+3]+v0*uv[g+5])*Q;plane[q+10]=(iu*uv[g+3]+iv*uv[g+5])*Q;plane[q+11]=(ju*uv[g+3]+jv*uv[g+5])*Q}
 }
}
// 1b. Which face shows where: wherever nothing nearer has been drawn.
function fillFaces(s,desk,near,top,w){
 const {F,kind,look,cells}=s,{plane,edge,box,seen}=desk;
 for(let f=0;f<F;f++)if(seen[f]&&kind[f]<2){if(kind[f]&&look[f*4]>=0)fillHoley(near,top,w,f,plane,edge,box,look,cells);else fillFace(near,top,w,f,plane,edge,box)}
}
function fillFace(near,top,w,f,plane,edge,box){
 const g=f*6,o=f*12,ju=edge[g+2],jv=edge[g+5],du=edge[g+1]/G,dv=edge[g+4]/G,dt=-du-dv,jt=-ju-jv;if(abs(du)<1e-9||abs(dv)<1e-9||abs(dt)<1e-9)return fillLevel(near,top,w,f,plane,edge,box);
 // Where each side crosses a row is a straight line down the picture. One or two of them are on the left, the others on the right.
 const u0=edge[g]+HAIR,v0=edge[g+3]+HAIR,qu=-ju/G/du,qv=-jv/G/dv,qt=-jt/G/dt,pu=MID-u0/du-MID*qu,pv=MID-v0/dv-MID*qv,pt=MID-(1+HAIR*3-u0-v0)/dt-MID*qt;
 const U=du>0,V=dv>0,T=dt>0,la=U?pu:V?pv:pt,lb=U?qu:V?qv:qt,lc=T?pt:V?pv:pu,ld=T?qt:V?qv:qu,ra=!U?pu:!V?pv:pt,rb=!U?qu:!V?qv:qt,rc=!T?pt:!V?pv:pu,rd=!T?qt:!V?qv:qu;
 const z0=plane[o+3],zy=plane[o+5],dz=plane[o+4]/G,y0=box[f*4+2],y1=box[f*4+3]+1;
 // One side has two of them, so there's one row where the other one takes over.
 const two=lb!==ld?(la-lc)/(ld-lb):rb!==rd?(ra-rc)/(rd-rb):1e9,cut=two>y0?two<y1?ceil(two):y1:y0,lf=ld>lb,rf=rd<rb,x0=box[f*4],x1=box[f*4+1];
 const lA=lf?la:lc,lB=lf?lb:ld,lC=lf?lc:la,lD=lf?ld:lb,rA=rf?ra:rc,rB=rf?rb:rd,rC=rf?rc:ra,rD=rf?rd:rb;
 if(cut>y0)fillRows(near,top,w,f,y0,cut,lA,lB,rA,rB,x0,x1,z0,zy,dz);if(cut<y1)fillRows(near,top,w,f,cut,y1,lC,lD,rC,rD,x0,x1,z0,zy,dz);
}
function fillRows(near,top,w,f,y,end,la,lb,ra,rb,x0,x1,z0,zy,dz){
 let l=la+lb*y,r=ra+rb*y,zz=z0+zy*((y-MID)/G)-MID*dz,at=y*w;const step=zy/G;
 for(;y<end;y++,l+=lb,r+=rb,zz+=step,at+=w){
  let from=x0,to=x1;if(l>x0){from=l|0;if(from<l)from++}if(r<x1)to=r|0;if(r<x0)continue;
  let z=zz+from*dz;for(let i=at+from,n=at+to;i<=n;i++,z+=dz)if(z>=near[i]){near[i]=z-.0001;top[i]=f}
 }
}
// The same for a face with a level side, which cuts off rows, not their ends.
function fillLevel(near,top,w,f,plane,edge,box){
 const g=f*6,u0=edge[g],ju=edge[g+2],v0=edge[g+3],jv=edge[g+5],du=edge[g+1]/G,dv=edge[g+4]/G,dt=-du-dv,ru=1/du,rv=1/dv,rt=1/dt,z0=plane[f*12+3],zy=plane[f*12+5],dz=plane[f*12+4]/G,x0=box[f*4],x1=box[f*4+1],y1=box[f*4+3];
 for(let y=box[f*4+2];y<=y1;y++){
  const yy=(y-MID)/G,U=u0+yy*ju-MID*du,V=v0+yy*jv-MID*dv,E=1-U-V;let from=x0,to=x1;
  // Each side cuts the row at one end. What's left lies inside all three.
  if(du>0){const a=(-HAIR-U)*ru;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(du<0){const a=(-HAIR-U)*ru;if(a<from)continue;if(a<to)to=a|0}else if(U<-HAIR)continue;
  if(dv>0){const a=(-HAIR-V)*rv;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(dv<0){const a=(-HAIR-V)*rv;if(a<from)continue;if(a<to)to=a|0}else if(V<-HAIR)continue;
  if(dt>0){const a=(-HAIR-E)*rt;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(dt<0){const a=(-HAIR-E)*rt;if(a<from)continue;if(a<to)to=a|0}else if(E<-HAIR)continue;
  let z=z0+zy*yy+(from-MID)*dz;for(let i=y*w+from,end=y*w+to;i<=end;i++,z+=dz)if(z>=near[i]){near[i]=z-.0001;top[i]=f}
 }
}
// The same for a texture with holes, which what's behind shows through.
function fillHoley(near,top,w,f,plane,edge,box,look,cells){
 const g=f*6,o=f*12,u0=edge[g],ju=edge[g+2],v0=edge[g+3],jv=edge[g+5],du=edge[g+1]/G,dv=edge[g+4]/G,dt=-du-dv,ru=1/du,rv=1/dv,rt=1/dt,z0=plane[o+3],zy=plane[o+5],dz=plane[o+4]/G,x0=box[f*4],x1=box[f*4+1],y1=box[f*4+3];
 const X0=plane[o+6],Xx=plane[o+7],Xy=plane[o+8],Y0=plane[o+9],Yx=plane[o+10],Yy=plane[o+11],at=look[f*4],P=look[f*4+1],Q=look[f*4+2];
 for(let y=box[f*4+2];y<=y1;y++){
  const yy=(y-MID)/G,U=u0+yy*ju-MID*du,V=v0+yy*jv-MID*dv,E=1-U-V;let from=x0,to=x1;
  if(du>0){const a=(-HAIR-U)*ru;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(du<0){const a=(-HAIR-U)*ru;if(a<from)continue;if(a<to)to=a|0}else if(U<-HAIR)continue;
  if(dv>0){const a=(-HAIR-V)*rv;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(dv<0){const a=(-HAIR-V)*rv;if(a<from)continue;if(a<to)to=a|0}else if(V<-HAIR)continue;
  if(dt>0){const a=(-HAIR-E)*rt;if(a>to)continue;if(a>from){from=a|0;if(from<a)from++}}else if(dt<0){const a=(-HAIR-E)*rt;if(a<from)continue;if(a<to)to=a|0}else if(E<-HAIR)continue;
  let z=z0+zy*yy+(from-MID)*dz;
  for(let x=from,i=y*w+from;x<=to;x++,i++,z+=dz){if(z<near[i])continue;
   const xx=(x-MID)/G;let X=X0+Xx*xx+Xy*yy|0,Y=Y0+Yx*xx+Yy*yy|0;if(X<0)X=0;else if(X>=P)X=P-1;if(Y<0)Y=0;else if(Y>=Q)Y=Q-1;
   if(cells[at+Y*P+X]!==HOLE){near[i]=z-.0001;top[i]=f}
  }
 }
}
// The color a face has all over a pixel, as a place in dye, or -1 if it isn't clearly one.
function evenAt(f,x,y,plane,look,cells,reach){
 const o=f*12,g=f*4,w=look[g+1],h=look[g+2],ax=plane[o+7],bx=plane[o+8],ay=plane[o+10],by=plane[o+11],X=plane[o+6]+ax*x+bx*y,Y=plane[o+9]+ay*x+by*y,p=(abs(ax)+abs(bx))/3+1e-9,q=(abs(ay)+abs(by))/3+1e-9;
 let X0=X-p|0,X1=X+p|0,Y0=Y-q|0,Y1=Y+q|0;if(X0<0)X0=0;else if(X0>=w)X0=w-1;if(X1<0)X1=0;else if(X1>=w)X1=w-1;if(Y0<0)Y0=0;else if(Y0>=h)Y0=h-1;if(Y1<0)Y1=0;else if(Y1>=h)Y1=h-1;
 const at=look[g]+Y0*w+X0,r=reach[at];return X1-X0<r&&Y1-Y0<r?look[g+3]+cells[at]:-1;
}
// 2a. Nine points become one pixel. Most pixels show one face, and most of those one color. They come in runs, so what's known about
// a face is looked up once per run. Lists the other pixels: in cloth the ones with one face, whose texture changes within the
// pixel, and the rest in hard. ends has how many there are of each.
const ends=new Int32Array(2);
const mixed=(top,g,w,f)=>(top[g]^f|top[g+1]^f|top[g+2]^f|top[g+w]^f|top[g+w+1]^f|top[g+w+2]^f|top[g+2*w]^f|top[g+2*w+1]^f|top[g+2*w+2]^f)!==0;
function easyRow(y,L,R,room,s,desk,fur){
 const {W,top,col,face,id,lit,Z,hard}=room,{part,look}=s,{plane,tint}=desk,w=W*G;let n=0,x=L,i=y*W+L,g=y*G*w+L*G;ends[1]=0;
 while(x<=R){
  const f=top[g+w+1];if(mixed(top,g,w,f)){hard[n++]=x++;i++;g+=G;continue}
  if(f<0){do{x++;i++;g+=G}while(x<=R&&!mixed(top,g,w,f));continue}
  const at=look[f*4];if(at!==PLAIN){if(fur||at===WOVEN)hard[n++]=x++;else x=clothRun(f,x,y,R,room,s,plane);i=y*W+x;g=y*G*w+x*G;continue}
  const o=f*12,q=tint[f],me=part[f],l0=plane[o]+plane[o+2]*y,lx=plane[o+1],z0=plane[o+3]+plane[o+5]*y,zx=plane[o+4];
  do{col[i]=q;face[i]=f;id[i]=me;lit[i]=l0+lx*x;Z[i]=z0+zx*x;x++;i++;g+=G}while(x<=R&&!mixed(top,g,w,f));
 }
 ends[0]=n;
}
// A run of a face with a texture. A pixel is easy if every cell that it could touch has the same color. Returns where the run ends.
function clothRun(f,x,y,R,room,s,plane){
 const {W,top,col,face,id,lit,Z,cloth}=room,{part,look,cells,reach,dye}=s,w=W*G,o=f*12,at=look[f*4],P=look[f*4+1],Q=look[f*4+2],D=look[f*4+3],me=part[f];
 const l0=plane[o]+plane[o+2]*y,lx=plane[o+1],z0=plane[o+3]+plane[o+5]*y,zx=plane[o+4],X0=plane[o+6]+plane[o+8]*y,Xx=plane[o+7],Y0=plane[o+9]+plane[o+11]*y,Yx=plane[o+10],p=(abs(Xx)+abs(plane[o+8]))/3+1e-9,q=(abs(Yx)+abs(plane[o+11]))/3+1e-9;let m=ends[1],i=y*W+x,g=y*G*w+x*G;
 do{
  const X=X0+Xx*x,Y=Y0+Yx*x;let a=X-p|0,b=X+p|0,c=Y-q|0,d=Y+q|0;if(a<0)a=0;else if(a>=P)a=P-1;if(b<0)b=0;else if(b>=P)b=P-1;if(c<0)c=0;else if(c>=Q)c=Q-1;if(d<0)d=0;else if(d>=Q)d=Q-1;
  const j=at+c*P+a,r=reach[j];if(b-a<r&&d-c<r){col[i]=dye[D+cells[j]];face[i]=f;id[i]=me;lit[i]=l0+lx*x;Z[i]=z0+zx*x}else cloth[m++]=x;
  x++;i++;g+=G;
 }while(x<=R&&!mixed(top,g,w,f));
 ends[1]=m;return x;
}
// A texture with more detail than there are pixels: the average of what one pixel covers, across and down.
function blend(raw,w,h,x,y,across,down){
 const x0=max(0,floor(x*w-across/2+.5)),y0=max(0,floor(y*h-down/2+.5)),x1=min(w,max(x0+1,floor(x*w+across/2+.5))),y1=min(h,max(y0+1,floor(y*h+down/2+.5)));
 let r=0,g=0,b=0,n=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const c=raw[j*w+i];r+=c>>16&255;g+=c>>8&255;b+=c&255;n++}
 return n?round(r/n)<<16|round(g/n)<<8|round(b/n):raw[min(h-1,y0)*w+min(w-1,x0)];
}
// 2b. Pixels with one face, whose texture changes within the pixel. The commonest color wins, with extra weight for one that stands
// out, so thin marks survive.
const ds=new Int32Array(GG),at9=new Int32Array(GG);
function clothRow(y,n,room,s,desk,wasId,wasCol){
 const {W,top,cloth,col,face,id,lit,Z}=room,{part,look,cells,dye,light,name,tally}=s,{plane}=desk,w=W*G;
 let had=-1,at=0,P=0,Q=0,D=0,X0=0,Xx=0,Y0=0,Yx=0,X1=0,Y1=0,X2=0,Y2=0,l0=0,lx=0,z0=0,zx=0,me=0;
 for(let e=0;e<n;e++){
  const x=cloth[e],i=y*W+x,f=top[(y*G+1)*w+x*G+1];
  if(f!==had){had=f;const o=f*12;at=look[f*4];P=look[f*4+1];Q=look[f*4+2];D=look[f*4+3];X0=plane[o+6]+plane[o+8]*y;Xx=plane[o+7];Y0=plane[o+9]+plane[o+11]*y;Yx=plane[o+10];X1=Xx/3;Y1=Yx/3;X2=plane[o+8]/3;Y2=plane[o+11]/3;l0=plane[o]+plane[o+2]*y;lx=plane[o+1];z0=plane[o+3]+plane[o+5]*y;zx=plane[o+4];me=part[f]}
  const X=X0+Xx*x,Y=Y0+Yx*x;let a=0,avg=0;
  for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){
   let p=X+X1*c+X2*b|0,q=Y+Y1*c+Y2*b|0;if(p<0)p=0;else if(p>=P)p=P-1;if(q<0)q=0;else if(q>=Q)q=Q-1;
   const v=cells[at+q*P+p];const d=v===HOLE?(a?ds[a-1]:D):name[D+v];ds[a++]=d;tally[d]++;avg+=light[d];
  }
  avg/=GG;const old=wasId[i]===me?wasCol[i]:-1;let best=-1,pick=0;
  for(a=0;a<GG;a++){const d=ds[a];let v=tally[d]*(1+2.2*abs(light[d]-avg));if(dye[d]===old)v*=INK.keep;if(v>best){best=v;pick=d}}
  for(a=0;a<GG;a++)tally[ds[a]]=0;
  col[i]=dye[pick];face[i]=f;id[i]=me;lit[i]=l0+lx*x;Z[i]=z0+zx*x;
 }
}
// 2c. The other pixels are put to the vote. A set of points is a number with a bit for each. HOW is how many a set has, OFFX and
// OFFY how far they are off the middle together, and NEXT and DOWN where its first one is.
const HOW=new Int32Array(512),OFFX=new Float64Array(512),OFFY=new Float64Array(512),NEXT=new Int32Array(512),DOWN=new Int32Array(512),DX=new Float64Array(9),DY=new Float64Array(9);
for(let j=8;j>=0;j--){const x=j%3,y=(j-x)/3;DX[j]=(x-1)/3;DY[j]=(y-1)/3;for(let m=1;m<512;m++)if(m>>j&1){HOW[m]++;OFFX[m]+=DX[j];OFFY[m]+=DY[j];NEXT[m]=x;DOWN[m]=y}}
// The points where the numbers given are 0. Without a branch: which points show what is hard to foresee, and a wrong guess is slow.
const setOf=(a,b,c,d,e,f,g,h,i)=>((a|0-a)>>>31|((b|0-b)>>>31)<<1|((c|0-c)>>>31)<<2|((d|0-d)>>>31)<<3|((e|0-e)>>>31)<<4|((f|0-f)>>>31)<<5|((g|0-g)>>>31)<<6|((h|0-h)>>>31)<<7|((i|0-i)>>>31)<<8)^511;
const fs=new Int32Array(GG),ms=new Int32Array(GG),cs=new Int32Array(GG),ls=new Float64Array(GG);
// wasId is the last picture and need how many points a pixel takes: when it's close, a pixel keeps what it showed.
function voteRow(y,n,room,s,desk,wasId,wasCol,need,fur){
 const {W,top,hard,mix,col,face,id,lit,Z}=room,{part,pale,look,cells,reach,dye,light,raw}=s,{plane,tint}=desk,w=W*G;let m=0;
 for(let e=0;e<n;e++){
  const x=hard[e],i=y*W+x,g=y*G*w+x*G,mine=wasId[i],t0=top[g],t1=top[g+1],t2=top[g+2],t3=top[g+w],t4=top[g+w+1],t5=top[g+w+2],t6=top[g+2*w],t7=top[g+2*w+1],t8=top[g+2*w+2];
  // Which faces show, and at which points.
  let k=0,left=511^setOf(t0+1,t1+1,t2+1,t3+1,t4+1,t5+1,t6+1,t7+1,t8+1);if(HOW[left]<(mine?INK.need-1:need))continue;
  const f0=top[g+NEXT[left]+DOWN[left]*w];let one=true;
  while(left){const f=top[g+NEXT[left]+DOWN[left]*w],a=setOf(t0^f,t1^f,t2^f,t3^f,t4^f,t5^f,t6^f,t7^f,t8^f);fs[k]=f;ms[k++]=a;left^=a;if(part[f]!==part[f0])one=false}
  if(!one)k=onePart(k,part,mine);
  const me=part[fs[0]];let q=0,sum=0,deep=0;
  for(let j=0;j<k;j++){const o=fs[j]*12,a=ms[j],h=HOW[a],X=OFFX[a],Y=OFFY[a],b=plane[o+1],c=plane[o+2],d=plane[o+4],z=plane[o+5];q+=h;sum+=h*(plane[o]+b*x+c*y)+b*X+c*Y;deep+=h*(plane[o+3]+d*x+z*y)+d*X+z*Y}
  id[i]=me;lit[i]=sum/q;Z[i]=deep/q;
  // The color of each face, if it has just one here.
  let j=0,diff=0,rough=false;
  if(!fur)for(;j<k;j++){
   const f=fs[j],at=look[f*4];if(at===PLAIN){cs[j]=tint[f];ls[j]=pale[f]}else if(at===WOVEN){rough=true;cs[j]=wovenAt(f,x,y,plane,look,raw);ls[j]=lab(cs[j])[0]}
   else{const d=evenAt(f,x,y,plane,look,cells,reach);if(d<0)break;rough=true;cs[j]=dye[d];ls[j]=light[d]}
   diff|=cs[j]^cs[0];
  }
  const p=j<k?-1:diff===0?0:bestFace(k,q,mine===me?wasCol[i]:-1,rough);
  if(p<0){mix[m]=x;mix[m+1]=k;for(let j=0;j<k;j++){mix[m+2+j*2]=fs[j];mix[m+3+j*2]=ms[j]}m+=2+2*GG;continue}
  col[i]=cs[p];face[i]=fs[p];
 }
 return m;
}
// Keeps the faces of the part that most points show, and returns how many.
function onePart(k,part,mine){
 let best=0,most=0,r=0;for(let a=0;a<k;a++){const me=part[fs[a]];let v=me===mine?1.5:0;for(let b=0;b<k;b++)if(part[fs[b]]===me)v+=HOW[ms[b]];if(v>most){most=v;best=me}}
 for(let a=0;a<k;a++)if(part[fs[a]]===best){fs[r]=fs[a];ms[r++]=ms[a]}return r;
}
// The commonest color of whole faces, or -1 if it's too close to call: then pointRow adds up point by point.
function bestFace(k,q,old,rough){
 let avg=0,t=-1,pick=0;for(let a=0;a<k;a++)avg+=HOW[ms[a]]*ls[a];avg/=q;
 for(let a=0;a<k;a++){let v=0;for(let b=0;b<k;b++)if(cs[a]===cs[b])v+=HOW[ms[b]];v*=1+2.2*abs(ls[a]-avg);if(cs[a]===old)v*=INK.keep;if(rough&&cs[a]!==cs[pick]&&abs(v-t)<1e-9)return -1;if(v>t){t=v;pick=a}}return pick;
}
// 2d. The same for each point, where a texture changes within the pixel. Every color has a number, its place in dye.
// A woven face's average has none, nor has a light that was turned, so those borrow one of the spare places at the end.
function pointRow(y,m,room,s,desk,wasId,wasCol,hue){
 const {W,mix,col,face,id}=room,{pale,look,cells,dye,light,name,own,spare,tally,raw}=s,{plane,tint}=desk;
 for(let e=0;e<m;e+=2+2*GG){
  const x=mix[e],k=mix[e+1],i=y*W+x;let all=0,extra=spare,avg=0,q=0;
  for(let h=0;h<k;h++){
   const f=mix[e+2+h*2],a=mix[e+3+h*2],at=look[f*4];all|=a;
   if(at<0){let d=own[f];if(at===WOVEN||hue&&dye[d]&GLOW){const c=at===WOVEN?wovenAt(f,x,y,plane,look,raw):tint[f];d=spare;while(d<extra&&dye[d]!==c)d++;if(d===extra){dye[extra++]=c;light[d]=at===WOVEN?lab(c)[0]:pale[f];name[d]=dye.indexOf(c)}}
    for(let j=0;j<9;j++)if(a>>j&1){ds[j]=d;at9[j]=f}
   }else{
    const o=f*12,P=look[f*4+1],Q=look[f*4+2],D=look[f*4+3],Xx=plane[o+7],Xy=plane[o+8],Yx=plane[o+10],Yy=plane[o+11],X=plane[o+6]+Xx*x+Xy*y,Y=plane[o+9]+Yx*x+Yy*y;
    for(let j=0;j<9;j++)if(a>>j&1){let p=X+Xx*DX[j]+Xy*DY[j]|0,q=Y+Yx*DX[j]+Yy*DY[j]|0;if(p<0)p=0;else if(p>=P)p=P-1;if(q<0)q=0;else if(q>=Q)q=Q-1;const v=cells[at+q*P+p];ds[j]=D+(v===HOLE?0:v);at9[j]=f}
   }
  }
  for(let j=0;j<9;j++)if(all>>j&1){const d=ds[j];tally[name[d]]++;avg+=light[d];q++}
  avg/=q;const old=wasId[i]===id[i]?wasCol[i]:-1;let best=-1,pick=0;
  const lead=NEXT[all]+DOWN[all]*3;if(tally[name[ds[lead]]]===q)pick=lead;
  else for(let j=0;j<9;j++)if(all>>j&1){const d=ds[j];let v=tally[name[d]]*(1+2.2*abs(light[d]-avg));if(dye[d]===old)v*=INK.keep;if(v>best){best=v;pick=j}}
  for(let j=0;j<9;j++)if(all>>j&1)tally[name[ds[j]]]=0;
  col[i]=dye[ds[pick]];face[i]=at9[pick];
 }
}
// Fur takes the color of the point nearest the middle, so every hair stays as sharp as it was painted.
function furRow(y,m,room,s,desk){
 const {W,mix,col,face}=room,{look,cells,dye,raw}=s,{plane,tint}=desk;
 for(let e=0;e<m;e+=2+2*GG){
  const x=mix[e],i=y*W+x;let pick=0,f=0,d=9;
  for(let j=0;j<9;j++){const v=abs(x+DX[j]-x)+abs(y+DY[j]-y);if(v<d)for(let h=0;h<mix[e+1];h++)if(mix[e+3+h*2]>>j&1){d=v;pick=j;f=mix[e+2+h*2]}}
  const at=look[f*4];col[i]=at===PLAIN?tint[f]:at===WOVEN?wovenAt(f,x,y,plane,look,raw):dye[max(0,dyeAt(f,x+DX[pick],y+DY[pick],plane,look,cells))];face[i]=f;
 }
}
// The color of one point of a face with a texture, as a place in dye, or -1 for a hole.
function dyeAt(f,x,y,plane,look,cells){
 const o=f*12,P=look[f*4+1],Q=look[f*4+2];let X=plane[o+6]+plane[o+7]*x+plane[o+8]*y|0,Y=plane[o+9]+plane[o+10]*x+plane[o+11]*y|0;if(X<0)X=0;else if(X>=P)X=P-1;if(Y<0)Y=0;else if(Y>=Q)Y=Q-1;
 const v=cells[look[f*4]+Y*P+X];return v===HOLE?-1:look[f*4+3]+v;
}
function wovenAt(f,x,y,plane,look,raw){
 const o=f*12,P=look[f*4+1],Q=look[f*4+2];return blend(raw[f],P,Q,(plane[o+6]+plane[o+7]*x+plane[o+8]*y)/P,(plane[o+9]+plane[o+10]*x+plane[o+11]*y)/Q,abs(plane[o+7]),abs(plane[o+11]));
}
// 3a. Light, in five steps.
function toneRow(i,end,room,flatTone){
 const {face,tone,lit}=room;
 for(;i<=end;i++){const f=face[i];if(f<0)continue;const b=flatTone[f];tone[i]=b<0?max(0,min(TONES-1,floor((lit[i]-DARK)/SPAN*TONES))):b}
}
// 3b. A pixel unlike all eight neighbors joins them: always in tone, and in color if it's close.
const votes=new Int32Array(TONES);
function joinRow(i,end,room,s){
 const {W,face,id,tone,col}=room,{soft}=s;
 for(;i<=end;i++){
  const me=id[i];if(me===0)continue;const b=tone[i],q=col[i];
  // Two alike are both fine, so the next one needs no look.
  if(id[i+1]===me&&col[i+1]===q&&tone[i+1]===b){i++;continue}
  if(id[i-1]===me&&col[i-1]===q&&tone[i-1]===b||id[i-W]===me&&col[i-W]===q&&tone[i-W]===b||id[i+W]===me&&col[i+W]===q&&tone[i+W]===b)continue;
  if(!soft[face[i]])joinOne(i,room,s);
 }
}
// The rare pixel with none like it above, below or beside it.
function joinOne(i,room,s){
 const {face,id,tone,col,around}=room,me=id[i],b=tone[i],q=col[i];
 for(let j=4;j<8;j++){const d=i+around[j];if(id[d]===me&&tone[d]===b&&col[d]===q)return}
 votes.fill(0);let most=0,to=b;for(let j=0;j<8;j++){const d=i+around[j];if(id[d]===me){const v=++votes[tone[d]];if(v>most){most=v;to=tone[d]}}}
 if(most>=4)tone[i]=to;
 if(s.look[face[i]*4]!==PLAIN){let best=0,to=q;for(let j=0;j<8;j++){const d=i+around[j];if(id[d]!==me)continue;let v=0;for(let k=0;k<8;k++){const g=i+around[k];if(id[g]===me&&col[g]===col[d])v++}if(v>best){best=v;to=col[d]}}
  if(best>=5&&apart(lab(to),lab(q))<.16)col[i]=to}
}
// Lit lamp parts, fur, woven cloth (tex.soft) and glass are shaded smoothly: with light I, and a face's own light and shine.
const sheen=(q,I,light,shine)=>min(255,(q>>16&255)*I+shine+3)|(min(255,(q>>8&255)*I+shine)|0)<<8|(min(255,(q&255)*I+shine+10*(1-light))|0)<<16|SOLID;
const bright=q=>min(255,(q>>16&255)+3)|(q>>8&255)<<8|(q&255)<<16|SOLID;
// A lamp that isn't fully on fades toward its plain material, off.
function gleam(q,I,shine,power,off,keep){
 const R=q>>16&255,A=q>>8&255,E=q&255,t=(.4+.6*(.3*R+.59*A+.11*E)/255)*(1-keep),dim=1-power;
 const r=min(255,((off>>16&255)*t+R*keep)*I+shine)*dim+min(255,R+3)*power|0,g=min(255,((off>>8&255)*t+A*keep)*I+shine)*dim+A*power|0,b=min(255,((off&255)*t+E*keep)*I+shine)*dim+E*power|0;
 return r|g<<8|b<<16|SOLID;
}
function paintRow(i,end,room,soft){
 const {face,col,tone,rgb}=room;for(;i<=end;i++){const f=face[i],q=col[i];if(f>=0&&!(q&GLOW)&&!soft[f])rgb[i]=tinted(q,tone[i])}
}
function smoothRow(i,end,room,soft,flat,shining,power,off,keep){
 const {face,col,lit,rgb}=room;
 for(;i<=end;i++){const f=face[i],q=col[i];if(f<0)continue;
  if(q&GLOW){rgb[i]=power<1?gleam(q,lit[i],flat[f*5+4],power,off,keep):bright(q);shining[i]=1}else if(soft[f])rgb[i]=sheen(q,lit[i],flat[f*5+3],flat[f*5+4])}
}
// Whether two faces meet at a real angle, and the first has at least as much light.
const bends=(flat,a,b)=>flat[a]*flat[b]+flat[a+1]*flat[b+1]+flat[a+2]*flat[b+2]<INK.corner&&flat[a+3]>=flat[b+3];
// 4a. Highlights: where a surface bends away from you, on the side with more light. The part has to be three pixels wide
// on both sides, so slats and wires stay plain. Lists them in marks, after the n that are there, and returns how many there are now.
function glintRow(i,end,n,room,flat,threshold){
 const {W,face,col,id,Z,glint,marks}=room;
 for(;i<=end;i++){
  const f=face[i];if(f<0)continue;
  const l=face[i-1],r=face[i+1],u=face[i-W],d=face[i+W];if(l===f&&r===f&&u===f&&d===f||col[i]&GLOW)continue;const me=id[i];
  const a=f*5;
  if(l!==f&&id[i-1]===me&&abs(Z[i-1]-Z[i])<=threshold&&flat[a]>flat[l*5]&&bends(flat,a,l*5)&&id[i+1]===me&&id[i+2]===me&&id[i-2]===me&&id[i-3]===me||
     r!==f&&id[i+1]===me&&abs(Z[i+1]-Z[i])<=threshold&&flat[a]<flat[r*5]&&bends(flat,a,r*5)&&id[i-1]===me&&id[i-2]===me&&id[i+2]===me&&id[i+3]===me||
     u!==f&&id[i-W]===me&&abs(Z[i-W]-Z[i])<=threshold&&flat[a+1]>flat[u*5+1]&&bends(flat,a,u*5)&&id[i+W]===me&&id[i+2*W]===me&&id[i-2*W]===me&&id[i-3*W]===me||
     d!==f&&id[i+W]===me&&abs(Z[i+W]-Z[i])<=threshold&&flat[a+1]<flat[d*5+1]&&bends(flat,a,d*5)&&id[i-W]===me&&id[i-2*W]===me&&id[i+2*W]===me&&id[i+3*W]===me){glint[i]=1;marks[n++]=i}
 }
 return n;
}
// One highlight for a small bevel, and none for a lone dot or a clump.
function thinGlints(room,n){
 const {W,glint,marks,around}=room;
 for(let e=0;e<n;e++){const i=marks[e];if(!glint[i+W]&&(glint[i+2*W]||glint[i+3*W])||!glint[i+1]&&(glint[i+2]||glint[i+3]))glint[i]=0}
 for(let e=0;e<n;e++){const i=marks[e];if(!glint[i])continue;let q=0;for(let j=0;j<8;j++)if(glint[i+around[j]])q++;if(q<1||q>3)glint[i]=2}
 for(let e=0;e<n;e++)if(glint[marks[e]]===2)glint[marks[e]]=0;
}
// A highlight only shows next to where one was in the last picture, so none of them sparkles for a single frame.
function holdGlints(room,n,old){
 const {glint,marks,around}=room;
 for(let e=0;e<n;e++){const i=marks[e];if(glint[i]&&!old[i]){let j=0;while(j<8&&!old[i+around[j]])j++;if(j===8)glint[i]=0}}
}
function shineGlints(room,n,soft){
 const {glint,marks,face,col,tone,rgb}=room;
 for(let e=0;e<n;e++){const i=marks[e];if(!glint[i])continue;
  if(!soft[face[i]]){rgb[i]=tinted(col[i],tone[i]+1);continue}
  const q=rgb[i];rgb[i]=min(255,(q&255)*1.12+6)|(min(255,(q>>8&255)*1.12+5)|0)<<8|(min(255,(q>>16&255)*1.12+3)|0)<<16|SOLID}
}
// Every pixel whose middle is on a face, at its real size. For the few things that aren't sampled nine times. Lists them in
// spot, with their depth and color, and returns how many.
function cover(f,p,room,s,desk){
 if(!room.spot){const n=room.W*room.H;room.spot=new Int32Array(n);room.deep=new Float64Array(n);room.hue=new Int32Array(n)}
 const {W,H,spot,deep,hue}=room,{tri,look}=s,{plane,tint}=desk,raw=look[f*4]===PLAIN?null:s.raw[f],P=look[f*4+1],Q=look[f*4+2],a=tri[f*3],b=tri[f*3+1],d=tri[f*3+2],ax=p[a],ay=p[a+1],ux=p[b]-ax,uy=p[b+1]-ay,vx=p[d]-ax,vy=p[d+1]-ay,det=ux*vy-uy*vx,q=f*12;let n=0;if(abs(det)<.001)return 0;
 const x0=max(0,ceil(ax+min(0,ux,vx))),x1=min(W-1,floor(ax+max(0,ux,vx))),y0=max(0,ceil(ay+min(0,uy,vy))),y1=min(H-1,floor(ay+max(0,uy,vy)));
 // u and v change evenly along a row, so its empty ends can be passed over. That leaves a little room to spare, and each pixel is still tested.
 const du=vy/det,dv=-uy/det,dt=-du-dv,ru=1/du,rv=1/dv,rt=1/dt,c=tint[f],z0=plane[q+3],zx=plane[q+4],zy=plane[q+5];
 for(let y=y0;y<=y1;y++){
  const Y=y-ay,yu=Y*vx,yv=Y*ux,X=x0-ax,U=(X*vy-yu)/det+SLACK,V=(yv-X*uy)/det+SLACK,E=1-U-V+3*SLACK;let from=0,to=x1-x0;
  if(du>0){if(U<0)from=max(from,-U*ru)}else if(U<0)continue;else if(du<0)to=min(to,-U*ru);
  if(dv>0){if(V<0)from=max(from,-V*rv)}else if(V<0)continue;else if(dv<0)to=min(to,-V*rv);
  if(dt>0){if(E<0)from=max(from,-E*rt)}else if(E<0)continue;else if(dt<0)to=min(to,-E*rt);
  for(let x=x0+ceil(from),end=x0+floor(to);x<=end;x++){const X=x-ax,u=(X*vy-yu)/det,v=(yv-X*uy)/det;if(u<-HAIR||v<-HAIR||u+v>1+HAIR)continue;
   let h=c;if(raw){h=raw[min(Q-1,max(0,floor(plane[q+9]+plane[q+10]*x+plane[q+11]*y)))*P+min(P-1,max(0,floor(plane[q+6]+plane[q+7]*x+plane[q+8]*y)))];if(h===-1)continue}
   spot[n]=y*W+x;deep[n]=z0+zx*x+zy*y;hue[n++]=h}
 }
 return n;
}
// The glass faces from back to front, and those just as far in the order they're listed. It starts from the last picture's order,
// which is nearly right while a piece turns, and merges longer and longer runs. Runs already in order are left alone.
function farFirst(s,p){
 const {tri,panes,far}=s,n=panes.length;let [from,to]=s.order;
 for(let e=0;e<n;e++){const f=panes[e],t=f*3;far[f]=p[tri[t]+2]+p[tri[t+1]+2]+p[tri[t+2]+2]}
 for(let e=0;e<n;e+=8)sortFew(from,e,min(n,e+8),far);
 for(let k=8;k<n;k*=2){for(let a=0;a<n;a+=2*k)mergeRuns(from,to,a,min(n,a+k),min(n,a+2*k),far);const t=from;from=to;to=t}
 s.order[0]=from;s.order[1]=to;return from;
}
function sortFew(list,a,b,far){
 for(let e=a+1;e<b;e++){const f=list[e],z=far[f];let j=e-1;for(;j>=a;j--){const g=list[j];if(far[g]<z||far[g]===z&&g<f)break;list[j+1]=g}list[j+1]=f}
}
function mergeRuns(from,to,a,mid,end,far){
 let i=a,j=mid,o=a;
 if(mid<end){let f=from[i],g=from[j],y=far[f],z=far[g];const l=from[mid-1],v=far[l];
  if(v>z||v===z&&l>g)for(;;){if(y<z||y===z&&f<g){to[o++]=f;if(++i===mid)break;f=from[i];y=far[f]}else{to[o++]=g;if(++j===end)break;g=from[j];z=far[g]}}}
 while(i<mid)to[o++]=from[i++];while(j<end)to[o++]=from[j++];
}
// 4b. Glass goes over what's behind it. A light that's on shines through clear glass. glare is how much of clear glass covers a light.
function coverPane(f,n,room,s,flat,lamp,shining,glare,power,off,keep){
 const {spot,deep,hue,Z,col,face,rgb,pane}=room,clear=(s.color[f]&CLEAR)!==0,light=flat[f*5+3],shine=flat[f*5+4],I=.72+.31*light+.07*flat[f*5+2],a0=clear?.17:.62;let had=0,c=0,glow=0,r=0,g=0,b=0,fresh=true;
 for(let e=0;e<n;e++){
  const i=spot[e],z=deep[e],q=hue[e];if(z<Z[i]-.0001)continue;
  // Most faces have one color, so its light is worked out once.
  if(fresh||q!==had){fresh=false;had=q;glow=q&GLOW?1:0;c=glow?power<1?gleam(q,I,shine,power,off,keep):bright(q):sheen(q,I,light,shine);r=c&255;g=c>>8&255;b=c>>16&255}
  const lit=clear&&lamp&&glow===0&&shining[i]!==0,a=lit?glare:a0,old=rgb[i],under=(old>>>24)/255*(1-a),all=a+under;
  rgb[i]=(r*a+(old&255)*under)/all|0|((g*a+(old>>8&255)*under)/all|0)<<8|((b*a+(old>>16&255)*under)/all|0)<<16|(all*255|0)<<24;
  pane[i]=1;if(!clear)Z[i]=z;if(!clear||face[i]<0)col[i]=q;if(!lit)shining[i]=glow;
 }
}
function coverHair(n,room,c,out){
 const {spot,deep,Z,rgb}=room;for(let e=0;e<n;e++){const i=spot[e];if(deep[e]>=Z[i])out[i]=onCanvas(rgb[i]?c:0xb4aca4)}
}
// 4c. Lines: round the outside, and inside where the depth jumps. Inside corners get one tone darker.
// The outside takes the darkest color it touches.
function rimOf(i,room,lift){
 const {rgb,col,around}=room;let c=0,l=9;for(let j=0;j<4;j++){const g=i+around[j];if(rgb[g]){const v=lab(col[g])[0];if(v<l){l=v;c=col[g]}}}
 return inkOf(c,lift)&0xffffff|0xf5<<24;
}
// How far what's behind drops away here. It compares with the slope on the opposite side, so a tilted flat surface isn't mistaken
// for a corner.
function dropAt(i,z,Z,around,threshold){
 let dz=0;for(let j=0;j<4;j++){const o=around[j],d=Z[i+o]-z;if(d<=threshold*.48)continue;const far=Z[i-o],slope=far<-9e4?(d<threshold*1.2?d:0):max(0,z-far);if(d-slope>dz)dz=d-slope}return dz;
}
// Something only a pixel or two wide has no room for a line of its own.
const thin=(id,i,d,me)=>id[i-d]!==me&&(id[i+d]!==me||id[i+2*d]!==me);
function lineRow(i,end,out,room,soft,threshold,lamp){
 const {W,rgb,Z}=room,small=threshold*.48;let l=0,z=Z[i-1],r=Z[i];
 for(;i<end;i++){
  l=z;z=r;r=Z[i+1];const q=rgb[i];
  if(q){if(l-z>small||r-z>small||Z[i-W]-z>small||Z[i+W]-z>small)out[i]=lineAt(i,q,z,room,soft,threshold,small);else out[i]=q}
  else if(rgb[i-1]||rgb[i+1]||rgb[i-W]||rgb[i+W])out[i]=lamp?0xe5482c29|0:rimOf(i,room,(rgb[i+W]||rgb[i+1])&&!rgb[i-W]&&!rgb[i-1]?1:0);
 }
}
// The color of a pixel with something farther forward right beside it.
function lineAt(i,q,z,room,soft,threshold,small){
 const {W,Z,col,id,face,tone,pane,around}=room,dz=dropAt(i,z,Z,around,threshold);if(dz<=small)return q;
 const hard=dz>threshold;
 if(!pane[i]&&!(col[i]&GLOW)){
  if(hard){const me=id[i];if(!thin(id,i,1,me)&&!thin(id,i,W,me))return inkOf(col[i],0)}
  else if(!soft[face[i]])return tinted(col[i],max(0,tone[i]-1));
 }
 const factor=hard?.56:.81;return q&SOLID|(q&255)*factor+6|((q>>8&255)*factor+4)<<8|((q>>16&255)*factor+11)<<16;
}
// before is an empty object that belongs to one view of one piece. Pass the same one every frame and tones and highlights
// hold still instead of flickering. Without it, each picture stands alone.
function render(m,yaw,W,H,before){
 const s=study(m),{F,panes,color,soft}=s,n=W*H,w=W*G,p=m.screen,{lamp,hue=0,fit=1,drop=0}=m,fur=!!m.fur;
 const room=roomFor(W,H),desk=deskFor(F),{near,top,Z,col,lit,face,id,rgb,glint,pane}=room,{plane,flat,flatTone,tint}=desk;
 const k=fit*min(W*.895/(2*m.radius),H*.87/m.span);place(m.verts,p,m.cx,m.cy,m.cz,yaw,m.tilt,k,W*.5,H*(.48+drop),W,H);
 const L=view[0],R=view[1],T=view[2],B=view[3];
 
 // Only the part of the points that this picture uses. Rows as wide as the picture go in one stroke.
 if(R-L>W*.8){near.fill(NONE,T*G*w,(B+1)*G*w);top.fill(-1,T*G*w,(B+1)*G*w)}else for(let y=T*G;y<(B+1)*G;y++){near.fill(NONE,y*w+L*G,y*w+R*G+G);top.fill(-1,y*w+L*G,y*w+R*G+G)}
 tidy(room,T,B);
 tint.set(color);if(hue)turnLights(color,tint,hue);
 let held=desk.held;if(before)held=before.held||=new Int8Array(F).fill(-1);else held.fill(-1);
 openings(p,s);layOut(p,s,desk,held,k,L,R,T,B);fillFaces(s,desk,near,top,w);
 // When the vote is close, a pixel keeps what it showed in the last picture.
 const was=before?.id?.length===n,wasId=was?before.id:room.blank,wasCol=was?before.col:room.blank,need=was?INK.need+1:INK.need;
 for(let y=T;y<=B;y++){easyRow(y,L,R,room,s,desk,fur);const hard=voteRow(y,ends[0],room,s,desk,wasId,wasCol,need,fur);if(fur)furRow(y,hard,room,s,desk);else{clothRow(y,ends[1],room,s,desk,wasId,wasCol);pointRow(y,hard,room,s,desk,wasId,wasCol,hue)}}
 if(before){if(before.col?.length!==n)before.col=new Int32Array(n);before.col.set(col)}
 const Y0=max(1,T),Y1=min(H-2,B),X0=max(1,L),X1=min(W-2,R);
 for(let y=T;y<=B;y++)toneRow(y*W+L,y*W+R,room,flatTone);
 if(!fur)for(let y=Y0;y<=Y1;y++)joinRow(y*W+X0,y*W+X1,room,s);
 if(before){if(!was)before.id=new Int32Array(n);before.id.set(id)}
 const power=lamp&&m.power<1?m.power:1,off=lamp?.off|0,keep=lamp?.keep??.08,shining=lamp?m.lit=new Uint8Array(n):room.unlit,threshold=W*INK.line;
 for(let y=T;y<=B;y++){paintRow(y*W+L,y*W+R,room,soft);if(s.smooth)smoothRow(y*W+L,y*W+R,room,soft,flat,shining,power,off,keep)}
 let marks=0;for(let y=max(3,T);y<=min(H-4,B);y++)marks=glintRow(y*W+max(3,L),y*W+min(W-4,R),marks,room,flat,threshold);
 thinGlints(room,marks);
 if(before){const old=before.raw,raw=before.spare?.length===n?before.spare:new Uint8Array(n);raw.set(glint);if(old?.length===n)holdGlints(room,marks,old);before.raw=raw;before.spare=old}
 shineGlints(room,marks,soft);
 // Glass from back to front.
 if(panes.length){
  const glare=.17*(1-.75*(m.power??1)),order=farFirst(s,p);
  for(const f of order)if(desk.seen[f])coverPane(f,cover(f,p,room,s,desk),room,s,flat,!!lamp,shining,glare,power,off,keep);
 }
 const out=new Uint32Array(n),ink=new Int32Array(out.buffer);
 for(let y=max(1,T-1);y<=min(H-2,B+1);y++)lineRow(y*W+max(1,L-1),y*W+min(W-1,R+2),ink,room,soft,threshold,!!lamp);
 // Hairs go on last. Against the page a white hair would vanish, so there it's drawn in soft gray.
 for(const f of s.hairs)if(desk.seen[f])coverHair(cover(f,p,room,s,desk),room,color[f],ink);
 return out;
}
