// node pixel.mjs model.js out.png [angle...]   Draws a model as pixel art, one picture for each angle, side by side.
//  --turn N      a full turn in N pictures, as a sprite sheet: left to right, then down
//  --play N      moving parts opening in N pictures, evenly timed
//  --close N     the same, closing. It isn't the opening backwards: both slow down gently at the end.
//                A model with drifts loops instead, so play it round and round
//  --open 0..1   how far moving parts are open, or how bright a lamp is
//  --size WxH    size of one picture, 360x288 if left out
//  --scale N     enlarge by a whole number
import {readFileSync,writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import {load} from '../../generate-3d/scripts/load.mjs';
const render=Function(readFileSync(new URL('ink.js',import.meta.url),'utf8')+';return render')();

const fail=why=>{console.error(why+'\nUsage: node pixel.mjs model.js out.png [angle...] [--turn N] [--play N] [--close N] [--open 0..1] [--size WxH] [--scale N]');process.exit(1)};
const options={size:'360x288',scale:'1'},rest=[],args=process.argv.slice(2);
while(args.length){
 const a=args.shift();if(!a.startsWith('--')){rest.push(a);continue}
 if(!['--turn','--play','--close','--open','--size','--scale'].includes(a)||!args.length)fail(`Unknown option or missing value: ${a}`);
 options[a.slice(2)]=args.shift();
}
const [file,out,...given]=rest,angles=given.map(Number),scale=+options.scale,turn=+(options.turn??0),closing=options.close!=null,play=+(options.play??options.close??0),open=options.open==null?null:+options.open;
const [,W,H]=(/^(\d+)x(\d+)$/.exec(options.size)??[]).map(Number);
if(!out)fail('Give a model and a picture to write.');
if(!angles.every(Number.isFinite))fail('Angles are numbers, in radians.');
if(!(W>0&&H>0))fail('--size looks like 360x288.');
if(!(Number.isInteger(scale)&&scale>0))fail('--scale is a whole number.');
if(options.turn!=null&&!(Number.isInteger(turn)&&turn>0))fail('--turn is a whole number.');
if((options.play!=null||closing)&&!(Number.isInteger(play)&&play>1))fail('--play and --close take a whole number, 2 or more.');
if(play&&(options.play!=null&&closing||turn||open!==null||angles.length>1))fail('--play or --close takes one angle at most, and none of the others.');
if(turn&&angles.length>1)fail('--turn takes one angle at most, to start from.');
if(open!==null&&!(open>=0&&open<=1))fail('--open goes from 0 to 1.');

const {model,yaw=-.62,assembles,staysOpen,pull=4.6,drifts}=await load(file);
// At rest things are closed and lamps are off, except what comes apart or stays open.
model.pose(open??(assembles||staysOpen?1:0));
if(!angles.length)angles.push(yaw);
if(play&&!model.moves)fail('Nothing in this model moves.');
const frames=turn?fullTurn(angles[0],turn):play?opening(angles[0],play):angles.map(a=>render(model,a,W,H));
const cols=turn||play?Math.ceil(Math.sqrt(turn||play)):frames.length;
const [w,h]=writeSheet(out,frames,cols);
console.log(`${out}: ${w}x${h}, ${frames.length} frame${frames.length>1?'s':''} of ${W*scale}x${H*scale}${turn||play?`, ${cols} across`:''}${play?`, ${Math.round(drifts?1000*drifts/play:1000*length()/(play-1))} ms each`:''}`);

// The renderer remembers the last picture, so tones and highlights hold still. The first round only fills that memory,
// so the last picture runs into the first. Steps over .4 are too far apart for the memory to help.
function fullTurn(start,n){
 const step=2*Math.PI/n,before=step>.4?undefined:{},round=()=>Array.from({length:n},(_,i)=>render(model,start+i*step,W,H,before));
 if(before)round();
 return round();
}

// Like a spring that never bounces: a quick start and a soft stop. pull is how strong it is.
// Moves that start later run on the same curve, each from its own start.
function length(){return 7/pull+Math.max(0,...(model.starts??[]).map(s=>s[closing?1:0]))}
function opening(yaw,n){
 const before={};
 if(drifts)return Array.from({length:n},(_,i)=>{model.pose(i/n);return render(model,yaw,W,H,before)});
 return Array.from({length:n},(_,i)=>{
  const t=length()*i/(n-1),end=closing?0:1,at=start=>{const x=Math.max(0,pull*(t-start)),gone=1-(1+x)*Math.exp(-x);return closing?1-gone:gone};
  if(i===n-1)model.pose(end);else if(model.starts)model.pose(at(0),null,null,model.starts.map(s=>({x:at(s[closing?1:0])})));else model.pose(at(0));
  return render(model,yaw,W,H,before)});
}

function writeSheet(out,frames,cols){
 const w=cols*W*scale,h=Math.ceil(frames.length/cols)*H*scale,line=w*4+1,raw=Buffer.alloc(line*h); // each line starts with a 0: no filter
 frames.forEach((px,n)=>{
  const left=n%cols*W*scale,top=Math.floor(n/cols)*H*scale;
  for(let y=0;y<H*scale;y++)for(let x=0;x<W*scale;x++)raw.writeUInt32LE(px[Math.floor(y/scale)*W+Math.floor(x/scale)],(top+y)*line+1+(left+x)*4);
 });
 const uint=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
 const chunk=(type,data)=>{const b=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([uint(data.length),b,uint(crc32(b))])};
 const header=Buffer.concat([uint(w),uint(h),Buffer.from([8,6,0,0,0])]); // 8 bits for each of red, green, blue and alpha
 writeFileSync(out,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
 return [w,h];
}
