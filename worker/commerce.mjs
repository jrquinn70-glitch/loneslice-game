import {RESERVATION_MS,ENGRAVING_CENTS,cleanEngraving} from '../public/commerce-rules.mjs';
const problem=(message,status)=>{const error=new Error(message);error.status=status;throw error};
function memberIdentity(member){if(!member?.verified||!member.id||member.active!==true)problem('Sign in with an active LoneSlice membership to reserve this piece.',401);return member.id}
const publicHold=row=>({productId:row.product_id,holdId:row.hold_id,reservedAt:row.reserved_at,reservedUntil:row.reserved_until,paidAt:row.paid_at||null});
// Called only by a verified store/member integration. Client bodies and the
// casual-game browser cookie are never accepted as proof of membership.
export async function reserveExclusive(db,member,productId,now=Date.now()){
 const memberId=memberIdentity(member);if(typeof productId!=='string'||!productId||productId.length>120)problem('Choose a valid product.',400);
 const previous=await db.first('SELECT * FROM club_holds WHERE product_id = ?',productId);
 if(previous?.member_id===memberId&&!previous.paid_at&&previous.reserved_until>now)return publicHold(previous);
 const holdId=crypto.randomUUID(),result=await db.first('INSERT INTO club_holds (product_id, member_id, hold_id, reserved_at, reserved_until) VALUES (?, ?, ?, ?, ?) ON CONFLICT(product_id) DO UPDATE SET member_id = excluded.member_id, hold_id = excluded.hold_id, reserved_at = excluded.reserved_at, reserved_until = excluded.reserved_until, order_id = NULL WHERE club_holds.paid_at IS NULL AND club_holds.reserved_until <= ? RETURNING *',productId,memberId,holdId,now,now+RESERVATION_MS,now);
 if(!result)problem('This piece is already reserved or sold. Refresh the collection.',409);return publicHold(result);
}
export async function requireCurrentHold(db,member,holdId,now=Date.now()){
 const memberId=memberIdentity(member),row=await db.first('SELECT * FROM club_holds WHERE hold_id = ? AND member_id = ?',holdId,memberId);
 if(!row||row.paid_at||row.reserved_until<=now)problem('This reservation has ended. Check the collection before checking out.',409);return row;
}
export async function quoteEngraving(db,member,holdId,design,now=Date.now()){
 const hold=await requireCurrentHold(db,member,holdId,now),art=cleanEngraving(design);if(art.productId!==hold.product_id)problem('This engraving belongs to a different product.',400);
 return{productId:hold.product_id,holdId,reservedUntil:hold.reserved_until,engravingCents:art.layers.length?ENGRAVING_CENTS:0,design:art};
}
// The same fixed add-on applies to any store product, including items that do
// not need a Club hold. A cart integration must use this server calculation.
export function quoteStandardEngraving(design){const art=cleanEngraving(design);return{productId:art.productId,engravingCents:art.layers.length?ENGRAVING_CENTS:0,design:art}}
export async function confirmPaid(db,member,holdId,orderId,now=Date.now()){
 const memberId=memberIdentity(member);if(typeof orderId!=='string'||!orderId||orderId.length>120)problem('A verified order is required.',400);
 const existing=await db.first('SELECT * FROM club_holds WHERE hold_id = ? AND member_id = ?',holdId,memberId);if(existing?.paid_at&&existing.order_id===orderId)return publicHold(existing);
 const paid=await db.first('UPDATE club_holds SET paid_at = ?, order_id = ? WHERE hold_id = ? AND member_id = ? AND paid_at IS NULL AND reserved_until > ? RETURNING *',now,orderId,holdId,memberId,now);
 if(!paid)problem('The payment does not match a current reservation.',409);return publicHold(paid);
}
export async function liveState(db,productId,viewer=null,now=Date.now()){
 const row=await db.first('SELECT * FROM club_holds WHERE product_id = ?',productId);
 if(row?.paid_at)return{status:'sold',visible:false,owned:row.member_id===viewer};
 if(row?.reserved_until>now)return{status:'reserved',visible:true,owned:row.member_id===viewer,reservedUntil:row.reserved_until};
 return{status:'available',visible:true,owned:false};
}
// The existing Rewards/WooCommerce identity and inventory contracts have not
// been supplied. Keep these routes inactive instead of creating a second club,
// trusting browser identity, or claiming that a real product is held.
export function commerceConnection(path,method){
 if(path==='/commerce/collection'&&method==='GET')return{ready:false,items:[],engravingCents:ENGRAVING_CENTS,reservationSeconds:RESERVATION_MS/1000};
 problem('Member reservations and checkout are not connected yet. No product has been held or charged.',503);
}
