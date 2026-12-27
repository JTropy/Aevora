// The plan is laid out on straight axes. On the ground the walls and streets
// follow it with the slight turn and sway of a city that grew by hand.
// Shared by the meshes, the painted streets, the labels and picking.
const T=-.045,C=Math.cos(T),S=Math.sin(T)
export function warp(x,y){
  const u=x+15*Math.sin(y/390+.6)+9*Math.sin(x/520+y/740),v=y+13*Math.sin(x/430+1.1)+8*Math.sin(y/600-x/800)
  return [u*C-v*S,u*S+v*C]
}
export function unwarp(x,y){
  let u=x,v=y
  for(let i=0;i<7;i++){const q=warp(u,v);u+=x-q[0];v+=y-q[1]}
  return [u,v]
}
export const WARP=`
vec2 warp(vec2 p){
 vec2 q=p+vec2(15.*sin(p.y/390.+.6)+9.*sin(p.x/520.+p.y/740.),13.*sin(p.x/430.+1.1)+8.*sin(p.y/600.-p.x/800.));
 return vec2(q.x*${C.toFixed(7)}-q.y*(${S.toFixed(7)}),q.x*(${S.toFixed(7)})+q.y*${C.toFixed(7)});
}`
