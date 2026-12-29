'use strict';
// Reverse exactly the Drina physical-river addition before earlier source-pinned proofs.
// No route, coast, relief or ownership fields are discarded.
function preDrinaAtlas(atlas){
 const old=require('./russian-hydro-compat.cjs').preRussianHydroAtlas(atlas);
 if(!old.hydrography.riverSourceOverrides?.Drina)return old;
 delete old.hydrography.rivers.Drina;
 delete old.hydrography.riverSourceOverrides.Drina;
 if(!Object.keys(old.hydrography.riverSourceOverrides).length)delete old.hydrography.riverSourceOverrides;
 delete old.sources.naturalEarthDrina10m;
 old.hydrography.note='23 selected long-established natural rivers; reservoir centerlines and canals omitted; modern generalized river geometry approximate, not exact 1780 channel.';
 return old;
}
module.exports={preDrinaAtlas};
