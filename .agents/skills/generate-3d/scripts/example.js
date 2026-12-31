// A worked example: a small oak stool. 1 unit is 1 cm. Y is up, +Z is the front, the floor is y=0, and x and z are centered on 0.
// tilt is how far the usual view looks down and yaw how far it turns, both in radians. mount is floor, wall or ceiling.
// For something that hangs: a short cord, axis:true to turn it about the cord, and a tilt below 0 to look up at it.
// For something that moves, draw it open and wrap each moving part: part(()=>{...draw...},o=>[0,0,-30*(1-o)]). o goes from 0 (closed) to 1 (open).
// Return a slide [x,y,z], or a function ([x,y,z])=>[x,y,z] for anything else. swing(x,z,angle) is a door hinge, but for a door drawn closed: flex(draw,swing(...)).
// For steps that overlap: step=(o,a,b)=>{const t=max(0,min(1,(o-a)/(b-a)));return t*t*(3-2*t)}. Add pull:2.7 beside tilt for something heavy; 4.6 is normal.
// That speed already starts quickly and settles slowly, so give the last steps a shorter share of o.
piece({id:'example',tilt:.34,yaw:-.62,mount:'floor',build(k){
 // Most used: box, soft (rounded box), plank, cyl, turn (lathe), rod, tube, spar (carved bar), loft, sheet, group (move and turn).
 // For wood grain and other patterns: figure with patch or wrap. For a lamp: glow(color) on what shines, and lamp:{off:color} above.
 const {both,plank,rod,oak}=k;
 plank(0,42,0,60,3,40,oak); // center x,y,z, then width, height, depth
 for(const a of both)for(const b of both)rod([a*25,41,b*15],[a*28,.1,b*18],1.8,oak,16,1.2); // both is [-1,1], for mirrored parts
}});
