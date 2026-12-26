import { heightBeside } from '../src/game/world/land.ts';
import { waterBeside } from '../src/game/world/forms.ts';
import { obstacleOf } from '../src/game/world/obstacles.ts';
let worst=0,at=0,wo=0,bend=0,ba=0,deep=0; const bad:string[]=[]; const fords:string[]=[]; let wet=false;
const calm=(s:number,d:number)=>{let h=0;for(let k=-3;k<=3;k++)h+=heightBeside(s+k,d);return h/7;};
for(let s=0;s<6300;s++){for(const d of [-3,0,3]){const g=Math.abs(calm(s+4,d)-calm(s-4,d))/8;if(g>worst)[worst,at]=[g,s];if(g>.12&&d===0)bad.push(s+':'+g.toFixed(3));
 const c=Math.abs(calm(s+4,d)+calm(s-4,d)-2*calm(s,d))/16;if(c>bend)[bend,ba]=[c,s];
 const w=waterBeside(s,d)-heightBeside(s,d);if(s%2100<1200||s%2100>1740)deep=Math.max(deep,w);
 if(d===0&&(w>0.02)!==wet&&(s%2100<1200||s%2100>1740)){wet=!wet;fords.push(s+(wet?' in':' out'))}}}
for(let i=1;i<44;i++){const o=obstacleOf(i);for(let k=-8;k<8;k+=2)wo=Math.max(wo,Math.abs(calm(o.s+k+1,o.d)-calm(o.s+k-1,o.d))/2)}
console.log({worst,at,wo,bend,ba,deep},bad.length,bad.slice(0,30).join(' '),fords.join(', '));
