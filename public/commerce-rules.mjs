export const RESERVATION_MS=60*60*1000;
export const ENGRAVING_CENTS=800;
export function reservationState(record,now=Date.now()){
 if(record?.paidAt)return{status:'sold',remainingMs:0};
 if(record?.reservedUntil>now)return{status:'reserved',remainingMs:record.reservedUntil-now};
 return{status:'available',remainingMs:0};
}
export function countdown(until,now=Date.now()){const seconds=Math.max(0,Math.ceil((until-now)/1000));return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`}
export function engravingFee(design){return design?.layers?.length?ENGRAVING_CENTS:0}
export const engravingFonts=[{id:'classic',name:'Classic serif',css:'Georgia, serif'},{id:'clean',name:'Clean sans',css:'Arial, sans-serif'},{id:'hand',name:'Handwritten',css:'cursive'},{id:'typewriter',name:'Typewriter',css:'Courier New, monospace'}];
export function cleanEngraving(value){
 if(!value||value.version!==1||!Array.isArray(value.layers)||value.layers.length>12)throw Error('This engraving design is invalid.');
 const layers=value.layers.map(layer=>{if(!['text','png'].includes(layer.type))throw Error('Use text or a PNG logo.');const v={id:String(layer.id).slice(0,60),type:layer.type,x:bounded(layer.x,.02,.98),y:bounded(layer.y,.02,.98),width:bounded(layer.width,.002,.9),rotation:bounded(layer.rotation,-180,180)};
  if(layer.type==='text'){v.text=String(layer.text||'').slice(0,100);if(!v.text.trim())throw Error('Add your name, initials, or wording.');v.font=engravingFonts.some(f=>f.id===layer.font)?layer.font:'classic'}
  else{if(typeof layer.image!=='string'||!layer.image.startsWith('data:image/png;base64,')||layer.image.length>3000000)throw Error('Use a PNG logo under 2 MB.');v.image=layer.image;v.aspect=bounded(layer.aspect,.1,10)}return v;
 });return{version:1,productId:String(value.productId||'').slice(0,120),layers};
}
function bounded(n,min,max){if(!Number.isFinite(n))throw Error('The engraving position is invalid.');return Math.max(min,Math.min(max,n))}
