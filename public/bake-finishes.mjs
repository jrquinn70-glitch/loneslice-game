// Ten material finishes, all sampled from the existing photographic crust.
// A saved loaf carries its finish and seed; viewing it never randomizes it.
export const BAKE_FINISHES=[
 {name:'Golden hearth',tint:[1.06,.99,.89],toast:.03,mottle:.09,scale:1.04},
 {name:'Honey bronze',tint:[1.13,1.03,.83],toast:.00,mottle:.13,scale:1.28},
 {name:'Deep chestnut',tint:[.96,.82,.69],toast:.16,mottle:.17,scale:.91},
 {name:'Copper crust',tint:[1.12,.88,.74],toast:.07,mottle:.11,scale:1.17},
 {name:'Light country',tint:[1.18,1.13,1.00],toast:-.06,mottle:.06,scale:1.39},
 {name:'Toasted amber',tint:[1.04,.92,.73],toast:.10,mottle:.19,scale:.98},
 {name:'Rustic walnut',tint:[.99,.88,.78],toast:.12,mottle:.23,scale:1.31},
 {name:'Warm wheat',tint:[1.14,1.08,.94],toast:-.02,mottle:.12,scale:1.11},
 {name:'Burnished gold',tint:[1.09,.99,.78],toast:.05,mottle:.16,scale:1.47},
 {name:'Dark hearth',tint:[.89,.77,.68],toast:.20,mottle:.14,scale:1.23}
];
export function finishFor(design){return BAKE_FINISHES[design.bakeStyle]||BAKE_FINISHES[0]}
export function makeFinishPicker(random=Math.random){let bag=[],last=-1;return()=>{if(!bag.length){bag=BAKE_FINISHES.map((_,i)=>i);for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}if(bag.at(-1)===last)[bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]]}last=bag.pop();return last}}
