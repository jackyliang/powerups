// Modeling kit. One unit is one centimetre. Y is up, +Z is the front, the floor is y=0.
// build(k) gets everything listed in piece.build() near the end of this file.
const tau=2*Math.PI,{sin,cos,sqrt,abs,min,max,hypot,round,floor}=Math;
// A color between two. It's called for every cell of every painted texture, so the usual case comes first and rounds by cutting off.
function mix(a,b,t){
 if(t===0)return a&0xffffff;const s=1-t;if(t>0&&t<=1)return (a>>16&255)*s+(b>>16&255)*t+.5<<16|(a>>8&255)*s+(b>>8&255)*t+.5<<8|(a&255)*s+(b&255)*t+.5;
 return round((a>>16&255)*s+(b>>16&255)*t)<<16|round((a>>8&255)*s+(b>>8&255)*t)<<8|round((a&255)*s+(b&255)*t);
}
const glow=c=>c|0x1000000;
// Frosted glass: what's behind shows through. Combines with glow for lit glass.
const frosted=c=>c|0x2000000;
// Clear glass: a faint tint over whatever is behind it.
const clear=c=>c|0x6000000;
// Hair-thin things like whiskers: drawn last, over the outlines, and without one of their own.
const fine=c=>c|0x9000000;
function surface(w,h,bg){
 const data=new Int32Array(w*h).fill(bg);
 function rect(x,y,a,b,c){for(let j=max(0,round(y));j<min(h,round(y+b));j++)data.fill(c,j*w+min(w,max(0,round(x))),j*w+min(w,max(0,round(x+a))))}
 function dot(x,y,r,c){for(let j=-floor(r);j<=r;j++){let d=floor(sqrt(r*r-j*j));rect(x-d,y+j,2*d+1,1,c)}}
 function line(x,y,X,Y,c,l=1){let n=max(1,abs(x-X),abs(y-Y));for(let j=0;j<=n;j++)rect(x+(X-x)*j/n,y+(Y-y)*j/n,l,l,c)}
 function text(msg,x,y,color,scale=1){for(const letter of msg.toUpperCase()){let v=glyphs[letter]||0;for(let j=0;j<15;j++)if(v&(1<<(14-j)))rect(x+j%3*scale,y+floor(j/3)*scale,scale,scale,color);x+=4*scale}}
 return {w,h,data,rect,dot,line,text};
}
const glyphs=Object.fromEntries('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map((ch,i)=>[ch,parseInt('25755 65656 34443 65556 74747 74744 34553 55755 72227 11152 55655 44447 57755 57775 25552 65644 25573 65655 34216 72222 55557 55552 55775 55255 55222 71247 75557 26227 71247 71217 55711 74617 34757 71122 75757 75713'.split(' ')[i],8)]));
function buildPiece(piece){
 const verts=[],faces=[],parts=[],keys=[],both=[-1,1];let tilt=piece.tilt??.34,seed=729;
 for(const c of piece.id)seed=(seed*31+c.charCodeAt(0))>>>0;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const ink=0x201d33,black=0x2d2b3b,dark=0x403e52,slate=0x69677e,gray=0xa7a5b6,steel=0xc7ccd6,white=0xfff9eb,milk=0xe9e4e0,oak=0xe9a96b,wood=0xa2593e,honey=0xffd193,red=0xe84236,coral=0xff8857,gold=0xffba37,sky=0x65bbff,blue=0x344ee7,navy=0x162550,teal=0x12b6ac,aqua=0x71e5df,pine=0x105048,leaf=0x23865b,mint=0x86cc6d,lime=0xc6db6d;
 let transform=(x,y,z)=>[x,y,z];
 function group(x,y,z,angle,scale,fn,pitch=0){const prev=transform,c=cos(angle),s=sin(angle),cp=cos(pitch),sp=sin(pitch);transform=(a,b,d)=>{const e=b*sp+d*cp;return prev(x+scale*(a*c+e*s),y+scale*(b*cp-d*sp),z+scale*(e*c-a*s))};fn();transform=prev}
 function point(v){const k=verts.length,p=transform(v[0],v[1],v[2]);verts.push(p[0],p[1],p[2]);return k}
 function quad(a,b,c,d,col,tex,u=0,v=0,U=1,V=1){let A=point(a),B=point(b),C=point(c),D=point(d);faces.push(A,B,C,col,tex?[tex,u,v,U-u,0,U-u,V-v]:null,A,C,D,col,tex?[tex,u,v,U-u,V-v,0,V-v]:null)}
 function front(x,y,z,w,h,t){quad([x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],[x-w/2,y-h/2,z],0,t)}
 function top(x,y,z,w,d,t){quad([x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],0,t)}
 function box(x,y,z,w,h,d,col){const a=x-w/2,b=x+w/2,e=y-h/2,f=y+h/2,g=z-d/2,l=z+d/2;
  const p=[[a,e,g],[b,e,g],[b,e,l],[a,e,l],[a,f,g],[b,f,g],[b,f,l],[a,f,l]].map(point);
  for(const [a,b,c,d] of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])faces.push(p[a],p[b],p[c],col,null,p[a],p[c],p[d],col,null)
 }
 // Loft a series of closed sections; the color belongs to the band below a ring.
 function loft(rings,col,cap=true){let last;for(const [ring,paint=col] of rings){const pts=ring.map(point);if(last)for(let j=0;j<pts.length;j++){let n=(j+1)%pts.length;faces.push(last[j],last[n],pts[n],paint,null,last[j],pts[n],pts[j],paint,null)}
  if(cap&&(!last||ring===rings.at(-1)[0]))for(let j=2;j<pts.length;j++)faces.push(pts[0],pts[j-1],pts[j],paint,null);last=pts}}
 function around(n,fn){return Array.from({length:n},(_,i)=>fn(cos(i*tau/n),sin(i*tau/n),i))}
 function turn(x,z,profile,col,n=24,cap=true){loft(profile.map(([y,r,c,d=r])=>[around(n,(a,b)=>[x+a*r,y,z+b*d]),c]),col,cap)}
 function cyl(x,y,z,r,h,col,n=20,depth=r){turn(x,z,[[y-h/2,r,col,depth],[y+h/2,r,col,depth]],col,n)}
 function ball(x,y,z,w,h,d,col,n=14){const rows=max(5,n>>1);turn(x,z,Array.from({length:rows+1},(_,j)=>{const a=(j/rows-.5)*Math.PI;return [y+h*sin(a),w*cos(a),col,d*cos(a)]}),col,n,false)}
 function soft(x,y,z,w,h,d,r,col,bevel=min(h*.23,r*.52)){
  r=min(r,w*.49,d*.49);const ring=(Y,v)=>Array.from({length:16},(_,i)=>{let j=i>>2,a=(j+i%4/3)*tau/4;return [x+(j===0||j===3?1:-1)*(w/2-r)+cos(a)*(r-v),Y,z+(j<=1?1:-1)*(d/2-r)+sin(a)*(r-v)]});
  const b=min(bevel,r*.9);loft([[ring(y-h/2,b)],[ring(y-h/2+b,0)],[ring(y+h/2-b,0)],[ring(y+h/2,b)]],col)
 }
 function rod(A,B,r,col,n=8,end=r){const [x,y,z]=A,dx=B[0]-x,dy=B[1]-y,dz=B[2]-z,len=hypot(dx,dy,dz);if(!len)return;
  const h=hypot(dx,dz),a=h?dz/h:1,b=h?-dx/h:0;
  const ring=(o,R)=>around(n,(u,v)=>[o[0]+R*(u*a+v*dy*b/len),o[1]+R*v*h/len,o[2]+R*(u*b-v*dy*a/len)]);
  loft([[ring(A,r)],[ring(B,end)]],col)
 }
 function path(points,r,col,n){for(let i=1;i<points.length;i++)rod(points[i-1],points[i],r,col,n)}
 const disc=(x,y,z,r,d,c,n=20)=>rod([x,y,z-d/2],[x,y,z+d/2],r,c,n);
 const axle=(x,y,z,r,w,c,n=16)=>rod([x-w/2,y,z],[x+w/2,y,z],r,c,n);
 const circle=(n,r,fn)=>{for(let i=0;i<n;i++)fn(r*sin(tau*i/n),r*cos(tau*i/n),i)};
 function grain(w,h,c){const t=surface(w,h,c);
  {
   // Long, sparse growth lines, drawn once on the board instead of screen noise.
   for(let i=0;i<6;i++){
    const y=(i+.5)*h/6,x=(i*31+7)%(w*.54),l=w*(.29+.09*(i%3));
    const tone=mix(c,i%2?white:wood,.115);
    t.line(x,y,x+l*.45,y,tone);t.line(x+l*.45,y,x+l*.61,y+1,tone);t.line(x+l*.61,y+1,x+l,y+1,tone);
    if(i===2||i===5)t.line(x+6,y+2,x+l*.42,y+2,mix(c,honey,.35));
   }
  }
  return t;
 }
 function plank(x,y,z,w,h,d,c=oak){soft(x,y,z,w,h,d,min(1.4,h),c);top(x,y+h/2+.03,z,w-1,d-1,grain(120,50,c));front(x,y,z+d/2+.04,w-2,h*.72,grain(96,10,c))}
 // Something that moves. Draw it fully open. place(o) says where each of its points goes, from 0 (closed) to 1 (open).
 // For a part that only slides, place(o) can return how far as [x,y,z], which is much quicker.
 // place also gets at(d,e): the same as o, for a move that starts d seconds after the first when opening, and e seconds in when closing.
 // Leave e out to close in the reverse order. Give every move its own at(), never a slice of o, or it stops dead.
 function part(draw,place){const from=verts.length;draw();parts.push({from,to:verts.length,place})}
 // A part you can press by hand. place(o,down,auto) also gets how far down it is held, and how much it still moves by itself.
 function key(name,size,draw,place){const from=verts.length;draw();keys.push({name,size,from,to:verts.length});parts.push({from,to:verts.length,place,key:keys.length-1})}
 // The other way round: draw it closed. move(o) returns where each of its points goes on the way to fully open.
 function flex(draw,move){const from=verts.length;draw();const base=verts.slice(from),open=move(1,()=>1);for(let i=0;i<base.length;i+=3){const p=open([base[i],base[i+1],base[i+2]]);for(let n=0;n<3;n++)verts[from+i+n]=p[n]}parts.push({from,to:verts.length,place:move,base})}
 // A door hung on an upright hinge at x,z. It swings through angle a.
 const swing=(x,z,a)=>o=>{const c=cos(a*o),s=sin(a*o);return ([X,Y,Z])=>[x+(X-x)*c+(Z-z)*s,Y,z+(Z-z)*c-(X-x)*s]};
 // A drawer's insides, open at the top. z is the back of its front panel.
 function bin(x,y,z,w,h,d,c,floor=c){for(const s of both)box(x+s*(w/2-.5),y,z-d/2,1,h,d,c);box(x,y,z-d+.5,w-2,h,1,c);box(x,y-h/2+.5,z-d/2,w-2,1,d,floor)}
 // For a finished model that was merged in. This finds its loose bits, runs of points that pass the test,
 // and gives each a slide of its own: place(x,y,z) gets the middle of the bit and returns o=>[x,y,z].
 function loose(from,test,place){let a=-1,b;const end=i=>{if(a<0)return;const c=b.map(([l,h])=>(l+h)/2);parts.push({from:a,to:i,place:place(...c)});a=-1};
  for(let i=from;i<verts.length;i+=3){const p=verts.slice(i,i+3);if(!test(...p)){end(i);continue}
   if(a<0){a=i;b=p.map(v=>[v,v])}else b=b.map(([l,h],n)=>[min(l,p[n]),max(h,p[n])])}
  end(verts.length)}
 function finish(){
  // From here on the points are plain numbers in one block, which every engine reads fastest.
  const all=Float64Array.from(verts),lean=abs(sin(tilt)),up=cos(tilt);for(const p of parts)if(p.base)p.base=Float64Array.from(p.base);
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<all.length;i+=3){const x=all[i],y=all[i+1],z=all[i+2];x0=min(x,x0);x1=max(x,x1);y0=min(y,y0);y1=max(y,y1);z0=min(z,z0);z1=max(z,z1)}
  // A piece that turns about its own stem is framed around the stem. A number moves that stem along z.
  const cx=piece.axis!=null?0:(x0+x1)/2,cz=piece.axis!=null?+piece.axis*(piece.axis!==true):(z0+z1)/2;let radius=0,hi=-Infinity,lo=Infinity;
  for(let i=0;i<all.length;i+=3){const x=all[i]-cx,z=all[i+2]-cz,r=sqrt(x*x+z*z);radius=max(r,radius);const e=r*lean;hi=max(hi,all[i+1]*up+e);lo=min(lo,all[i+1]*up-e)}
  // A piece fills its frame. zoom makes it larger or smaller than that.
  const zoom=piece.zoom??1,now=new Float32Array(all);let at=1,touched=false,swayed=false;
  // Off balance: what doesn't move by itself turns, and then all of it leans one way, standing on the edge of its oval foot.
  function teeter(s){
   const [a,b]=piece.foot,still=new Uint8Array(all.length).fill(1);for(const {from,to} of parts)still.fill(0,from,to);
   for(let i=0;i<all.length;i++)if(still[i])now[i]=all[i];if(!s)return;
   const ct=cos(s.turn),st=sin(s.turn),dx=cos(s.way),dz=sin(s.way),c=cos(s.lean),l=sin(s.lean),edge=hypot(a*(dx*ct-dz*st),b*(dx*st+dz*ct));
   for(let i=0;i<all.length;i+=3){
    let x=now[i],y=now[i+1],z=now[i+2];if(still[i])[x,z]=[x*ct+z*st,z*ct-x*st];
    const u=x*dx+z*dz-edge,v=u*c+y*l-u;now[i]=x+v*dx;now[i+1]=y*c-u*l;now[i+2]=z+v*dz}
  }
  // Every start that's asked for, as [d,e], with o itself first. late holds how far each has come. Without it, this is a moment of the opening.
  const starts=[[0,null]],find=(d,e=null)=>starts.findIndex(s=>s[0]===d&&s[1]===e),w=piece.pull??4.6;
  for(const p of parts)if(p.key==null)p.place(.5,(d,e)=>{if(find(d,e)<0)starts.push([d,e??null]);return .5});
  const last=max(...starts.map(s=>s[0]));
  function slide(i,to,x,y,z){for(;i<to;i+=3){now[i]=all[i]+x;now[i+1]=all[i+1]+y;now[i+2]=all[i+2]+z}}
  // move gets the same small array for every point, filled anew each time.
  const spot=[.5,.5,.5];
  function carry(src,j,i,to,move){for(;i<to;i+=3,j+=3){spot[0]=src[j];spot[1]=src[j+1];spot[2]=src[j+2];const p=move(spot);now[i]=p[0];now[i+1]=p[1];now[i+2]=p[2]}}
  // Where every point is when it's closed, without disturbing how it stands now.
  function shut(){const keep=now.slice(),was=[at,touched,swayed];pose(0);const v=now.slice();now.set(keep);[at,touched,swayed]=was;model.power=at;return v}
  function pose(o,taps,sway,late){
   if(o===at&&!taps&&!sway&&!touched&&!late)return;const tipped=swayed;touched=!!(taps||sway||late);swayed=!!sway;at=model.power=o;
   let T=0;if(!late&&starts.length>1&&o>0&&o<1){let a=0,b=60;for(let n=0;n<50;n++){T=(a+b)/2;if(1-(1+T)*Math.exp(-T)<o)a=T;else b=T}}
   const since=(d,e)=>{if(late)return late[find(d,e)].x;if(o<=0||o>=1)return o;const t=max(0,T-w*d);return 1-(1+t)*Math.exp(-t)},whole=o===1&&!late;if(late)o=late[0].x;
   for(const {from,to,place,base,key} of parts){const move=key==null?place(o,since):place(o,taps?.down[key]??0,taps?.auto??1);
    if(typeof move!=='function')slide(from,to,move[0],move[1],move[2]);else if(whole)now.set(all.subarray(from,to),from);else if(base)carry(base,0,from,to,move);else carry(all,from,from,to,move)}
   if(sway||tipped)teeter(sway);
  }
  // A lamp is off at 0 and on at 1.
  const model={lamp:piece.lamp,keys:keys.length?keys:null,power:1,fur:!!piece.fur,soft:!!piece.soft,verts:now,base:all,pose,starts:starts.length>1?starts.map(([d,e])=>[d,e??last-d]):null,moves:parts.length>0||!!piece.lamp,parts,shut:parts.length?shut:null,screen:new Float32Array(all.length),faces,cx,cy:(hi+lo)/2/cos(tilt),cz,radius:radius/zoom,span:(hi-lo)/zoom,tilt};
  return model;
 }
 // A lathed surface whose color is painted per cell. paint(u,v) gets u around (0..1) and
 // v along the profile (0..1). Return -1 for a see-through cell, which is how glass is drawn.
 // profile is [[y,radius],...]. sweep limits the arc, start rotates it.
 function painted(x,z,profile,paint,{n=32,cols=96,rows=24,start=0,sweep=tau}={}){
  const t=surface(cols,rows,-1);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)t.data[j*cols+i]=paint((i+.5)/cols,(j+.5)/rows,i,j);
  const at=(i,j)=>{const a=start+i/n*sweep,[y,r]=profile[j];return [x+r*sin(a),y,z+r*cos(a)]},m=profile.length-1;
  for(let j=0;j<m;j++)for(let i=0;i<n;i++)quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),0,t,i/n,j/m,(i+1)/n,(j+1)/m);
 }
 // A sheet through a grid of points: at(u,v) returns [x,y,z]. Color may be a number or (u,v)=>number.
 function sheet(at,col,nu=12,nv=8){
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const u=i/nu,v=j/nv,U=(i+1)/nu,V=(j+1)/nv;
   quad(at(u,v),at(U,v),at(U,V),at(u,V),typeof col==='function'?col((u+U)/2,(v+V)/2):col)}
 }
 // A tube with a varying radius along a smooth curve through the points: [[x,y,z,r?],...].
 function tube(points,r,col,{n=10,steps=6}={}){
  const q=points.map(p=>[p[0],p[1],p[2],p[3]??r]),all=[];
  for(let i=0;i<q.length-1;i++){const a=q[max(0,i-1)],b=q[i],c=q[i+1],d=q[min(q.length-1,i+2)];
   for(let s=0;s<steps;s++){const t=s/steps,t2=t*t,t3=t2*t;
    all.push(b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(3*b[k]-a[k]-3*c[k]+d[k])*t3)))}}
  all.push(q.at(-1));
  for(let i=1;i<all.length;i++)rod(all[i-1],all[i],all[i-1][3],col,n,all[i][3]);
  for(const p of all.slice(1,-1))ball(p[0],p[1],p[2],p[3],p[3],p[3],col,n);
 }
 // A carved bar along a smooth curve: [[x,y,z,half width,half height],...]. ref is the way its height points; for
 // upright legs use [0,0,1], and the two sizes are then across and front to back. square under 1 flattens its sides.
 function spar(points,col,{n=10,steps=4,ref=[0,1,0],square=1}={}){
  const all=[],q=points,bend=(v,p)=>Math.sign(v)*abs(v)**p;
  for(let i=0;i<q.length-1;i++){const a=q[max(0,i-1)],b=q[i],c=q[i+1],d=q[min(q.length-1,i+2)];
   for(let s=0;s<steps;s++){const t=s/steps;all.push(b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t)))}}
  all.push(q.at(-1));
  loft(all.map((p,i)=>{
   const a=all[max(0,i-1)],b=all[min(all.length-1,i+1)],t=[0,1,2].map(k=>b[k]-a[k]),l=hypot(...t);for(let k=0;k<3;k++)t[k]/=l;
   const x=[t[1]*ref[2]-t[2]*ref[1],t[2]*ref[0]-t[0]*ref[2],t[0]*ref[1]-t[1]*ref[0]],m=hypot(...x);for(let k=0;k<3;k++)x[k]/=m;
   const y=[x[1]*t[2]-x[2]*t[1],x[2]*t[0]-x[0]*t[2],x[0]*t[1]-x[1]*t[0]];
   return [around(n,(c,s)=>[0,1,2].map(k=>p[k]+x[k]*p[3]*bend(c,square)+y[k]*p[4]*bend(s,square)))]}),col);
 }
 // An upholstered pad. mid(a,r) is its middle surface, a going round and r from the center (0) to the edge (1).
 // push(p,d) moves a point off it. up and down say how full each side is.
 function plump(mid,push,up,down,col,n=28,m=7){
  for(const d of [up,-down])sheet((u,v)=>{const r=sin(v*tau/4);return push(mid(u*tau,r),d*sqrt(max(0,1-r**4)))},col,n,m);
 }
 // Wood figure and the like: a texture painted from a function of its own (u,v), both 0..1.
 function figure(w,h,paint){const t=surface(w,h,0);for(let j=0;j<h;j++)for(let i=0;i<w;i++)t.data[j*w+i]=paint((i+.5)/w,(j+.5)/h);return t}
 // A four-sided face whose corners each carry their own [u,v].
 function patch(p,uv,tex){const i=p.map(point);
  for(const [a,b,c] of [[0,1,2],[0,2,3]])faces.push(i[a],i[b],i[c],0,[tex,uv[a][0],uv[a][1],uv[b][0]-uv[a][0],uv[b][1]-uv[a][1],uv[c][0]-uv[a][0],uv[c][1]-uv[a][1]])}
 // Closed rings joined up like a loft, wearing a texture: u goes round, v goes from the first ring to the last.
 function wrap(rings,tex){for(let i=1;i<rings.length;i++)for(let j=0,n=rings[0].length;j<n;j++){const m=(j+1)%n;
  quad(rings[i-1][j],rings[i-1][m],rings[i][m],rings[i][j],0,tex,j/n,(i-1)/(rings.length-1),(j+1)/n,i/(rings.length-1))}}
 // Copy a finished model in, moving every vertex with place([x,y,z]).
 function merge(m,place){
  const base=verts.length;
  for(let i=0;i<m.verts.length;i+=3)verts.push(...place([m.verts[i],m.verts[i+1],m.verts[i+2]]));
  for(let i=0;i<m.faces.length;i+=5)faces.push(m.faces[i]+base,m.faces[i+1]+base,m.faces[i+2]+base,m.faces[i+3],m.faces[i+4]);
 }
 piece.build({merge,part,key,flex,swing,bin,tau,sin,cos,sqrt,abs,min,max,hypot,round,floor,PI:Math.PI,mix,glow,frosted,clear,fine,surface,both,rand,
  ink,black,dark,slate,gray,steel,white,milk,oak,wood,honey,red,coral,gold,sky,blue,navy,teal,aqua,pine,leaf,mint,lime,
  group,figure,patch,wrap,point,quad,front,top,box,loft,around,turn,cyl,ball,soft,rod,path,disc,axle,circle,grain,plank,painted,sheet,tube,spar,plump});
 return finish();
}
