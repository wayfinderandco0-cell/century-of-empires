'use strict';
const ATTRIBUTES=Object.freeze(['military','naval','tactics','logistics','administration','economics','diplomacy','charisma','loyalty','prestige']);
function normalizeAttributes(input={}){
return Object.fromEntries(ATTRIBUTES.map(k=>{const v=input[k];if(v==null)return [k,null];if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>100)throw new RangeError('Invalid attribute: '+k);return [k,v];}));
}
function combinedModifier(values=[]){
if(!Array.isArray(values)||values.some(v=>typeof v!=='number'||!Number.isFinite(v)))throw new TypeError('Invalid modifiers');
return Math.max(-.25,Math.min(.25,values.reduce((a,b)=>a+b,0)));
}
function attributeModifier(value,maximum=.10){
if(value==null)return 0;
if(!Number.isFinite(value)||value<0||value>100||!Number.isFinite(maximum)||maximum<0||maximum>.25)throw new RangeError('Invalid rating or maximum');
return (value-50)/50*maximum;
}
module.exports={ATTRIBUTES,normalizeAttributes,combinedModifier,attributeModifier};
