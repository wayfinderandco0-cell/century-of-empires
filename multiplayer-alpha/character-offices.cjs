'use strict';
const {attributeModifier,combinedModifier}=require('./character-attributes.cjs');
const OFFICES=Object.freeze({administration:['administration'],treasury:['economics'],foreign_affairs:['diplomacy','charisma']});
function eligibleForOffice(person,nation,date){
if(!person||person.nation!==nation||!/^\d{4}-\d{2}-\d{2}$/.test(person.birth||'')||!/^\d{4}-\d{2}-\d{2}$/.test(person.death||''))return false;
const adult=String(Number(person.birth.slice(0,4))+18)+person.birth.slice(4);
return date>=adult&&date<person.death&&(!person.officeEntry||date>=person.officeEntry)&&person.officeEligible===true;
}
function officeModifier(office,person,nation,date){
if(!Object.hasOwn(OFFICES,office)||!eligibleForOffice(person,nation,date)||person.attribute_rating_status!=='approved')return 0;
return combinedModifier(OFFICES[office].map(k=>attributeModifier(person.attributes?.[k],.05)));
}
module.exports={OFFICES,eligibleForOffice,officeModifier};
