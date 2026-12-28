'use strict';
// Verified historical Savoy dynasty only. No invented spouses, non-dynastic courts or automatic interfaith/close-kin offers.
const SAVOY_CANDIDATES=Object.freeze([
 Object.freeze(['sa_victor_emmanuel','SA','Victor Emmanuel, Duke of Aosta','1759-07-24','1824-01-10','1789-04-23','M','Son of Victor Amadeus III; unmarried in 1780. Alternate-history Catholic dynastic match before his historical marriage by proxy.','1777-07-24']),
 Object.freeze(['sa_carlo_felice','SA','Carlo Felice, Duke of Genevois','1765-04-06','1831-04-27','1807-04-06','M','Son of Victor Amadeus III; unmarried until 1807. Adult-only eligibility from 1783.','1783-04-06'])
]);
const documentedPairs=Object.freeze([Object.freeze(['sa_victor_emmanuel','fr_louise_adelaide'])]);
function dynasticPolity(nation,isPlayable){return isPlayable(nation)||nation==='SA';}
function dynasticPairAllowed(a,b){
 if(!a||!b||a[1]===b[1]||a[6]===b[6])return false;
 if(a[1]!=='SA'&&b[1]!=='SA')return true;
 return documentedPairs.some(pair=>pair.includes(a[0])&&pair.includes(b[0]));
}
module.exports={SAVOY_CANDIDATES,documentedPairs,dynasticPolity,dynasticPairAllowed};
