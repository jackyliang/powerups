// load('chair.js') runs a model file and returns what it passed to piece(), plus the finished model:
// {id, tilt, yaw, mount, ..., model: {verts, faces, ...}}
//  verts: [x,y,z, ...] in cm.
//  faces: [a,b,c,color,texture, ...], five entries a triangle. a, b and c are where each corner starts in verts.
//  texture: null, or [surface, u,v, du,dv, du,dv]: the first corner, then the steps to the second and third.
import {readFileSync} from 'node:fs';
import {basename,resolve} from 'node:path';
import {compileFunction} from 'node:vm';
const buildPiece=Function(readFileSync(new URL('kit.js',import.meta.url),'utf8')+';return buildPiece')();
export function load(path){
 const filename=resolve(path),name=basename(path,'.js');let piece;
 compileFunction(readFileSync(filename,'utf8'),['piece'],{filename})(p=>{if(!piece||p.id===name)piece=p}); // of several, the one named like the file
 if(typeof piece?.build!=='function')throw Error(`${path} must call piece({id, build(k){...}}). See example.js.`);
 piece={id:name,...piece};
 return {...piece,model:buildPiece(piece)};
}
