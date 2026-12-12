// Print the actual design first, not the tracing guide behind it.
export function patternPaths(design,mode,guide){
 if(mode==='designer')return design.templatePaths ?? [];
 const dust=(design.dust ?? []).flatMap(layer=>{
  const t=(layer.rotation||0)*Math.PI/180,c=Math.cos(t),s=Math.sin(t),z=layer.scale||1;
  const apply=(p,fill)=>({...p,kind:'stencil',fill,width:(p.width||.06)*z,
    points:p.points.map(({x,y})=>({x:(layer.x||0)+z*(c*x-s*y),y:(layer.y||0)+z*(s*x+c*y)}))});
  return [...(layer.fills??[]).map(p=>apply(p,true)),...(layer.paths??[]).map(p=>apply(p,false))];
 });
 const actual=[...dust,...(design.cuts ?? []),...(design.strings ?? []).map(p=>({...p,kind:'string'}))];
 return actual.length?actual:guide?.paths ?? [];
}
export function patternSvg(shape,paths){
 const oval=shape==='oval',cx=306,cy=358,rx=oval?157:207,ry=oval?246:224;
 const svgPaths=paths.filter(p=>p.points?.length>1).map(p=>{
  const d=p.points.map(({x,y},i)=>(i?'L':'M')+(cx+x*rx).toFixed(2)+' '+(cy+y*ry).toFixed(2)).join(' ');
  const style=p.kind==='expansion'?'stroke-width="2.8"':p.kind==='stencil'?'stroke-width="'+Math.max(1,Number(p.width||.06)*rx).toFixed(2)+'"':p.kind==='string'?'stroke-width="1.1" stroke-dasharray="1 4"':'stroke-width="1.25" stroke-dasharray="5 3"';
  return '<path d="'+d+(p.fill?' Z':'')+'" '+style+(p.fill?' fill="#ddd"':'')+'/>';
 }).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" width="8.5in" height="11in" viewBox="0 0 612 792"><title>LoneSlice print pattern</title><rect width="612" height="792" fill="#fff"/><g font-family="sans-serif" fill="#222"><text x="48" y="54" font-size="23">LoneSlice • Score &amp; Bake</text><text x="48" y="80" font-size="14">Top view · '+(oval?'Oval loaf':'Round loaf')+'</text><text x="48" y="681" font-size="13">Solid: expansion cut · Dashed: decorative · Dotted: string</text><text x="48" y="705" font-size="13">Bold stencil lines mark openings; keep the surrounding sheet.</text><text x="48" y="729" font-size="11">This is a placement guide. Scale to fit your loaf before using it.</text></g><ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" stroke="#aaa" fill="none"/><defs><clipPath id="loaf"><ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'"/></clipPath></defs><g clip-path="url(#loaf)" fill="none" stroke="#222" stroke-linecap="round" stroke-linejoin="round">'+svgPaths+'</g></svg>';
}
