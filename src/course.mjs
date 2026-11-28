const sizes=[2.24,1.92,1.68,2.04,1.58,1.85,1.52,1.76];
const gaps=[3.22,3.05,3.48,3.16,3.57,3.28,3.65,3.39];
const turns=[[1,0],[0,-1],[1,0],[1,0],[0,-1],[1,0],[0,-1],[0,-1]];
export const START_PAD={i:0,x:0,z:0,w:sizes[0],h:.56};
export function nextPad(p){
  const k=p.i%turns.length,[dx,dz]=turns[k],i=p.i+1;
  return {i,x:p.x+dx*gaps[k],z:p.z+dz*gaps[k],w:sizes[i%sizes.length],h:.56};
}
// Small edge allowance is avoided: the character's foot center must land on the top.
export const onPad=(p,x,z)=>Math.abs(p.x-x)<=p.w/2-.055&&Math.abs(p.z-z)<=p.w/2-.055;
export function planJump(current,next,x,z,power,classic){
  const distance=Math.hypot(next.x-x,next.z-z)||1,range=classic?.30+4.65*power:0;
  const toX=x+(next.x-x)*range/distance,toZ=z+(next.z-z)*range/distance;
  const hit=classic&&onPad(next,toX,toZ)?'next':onPad(current,toX,toZ)?'stay':'miss';
  return {x,z,toX,toZ,hit,classic};
}
