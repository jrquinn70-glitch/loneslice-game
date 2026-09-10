import {hitCut} from './design.mjs';

// Wait for an actual stroke before deciding to deepen. Merely touching an
// endpoint or starting alongside another incision must not capture a new cut.
export function traceIntent(points,existing,tolerance=.006){
 let distance=0;
 for(let i=1;i<points.length;i++)distance+=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
 if(points.some(p=>!hitCut([existing],p,tolerance)))return 'new';
 if(distance<.032)return 'pending';
 const start=hitCut([existing],points[0],tolerance),end=hitCut([existing],points.at(-1),tolerance);
 if(!start||!end)return 'new';
 // Advancing along the existing path excludes a crossing or an outward branch.
 return Math.hypot(end.x-start.x,end.y-start.y)>.023?'deepen':'new';
}
