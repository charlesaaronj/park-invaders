/* Shared game/studio content rules. Works in browser and Node. */
(function(root){
const api={COLS:4,ROWS:5,SIZE:20,LEGITIMATE:13,UNAUTHORIZED:7};
api.PARKS={'magic-kingdom':'Magic Kingdom','epcot':'EPCOT','animal-kingdom':'Animal Kingdom','hollywood-studios':'Hollywood Studios','universal-studios-orlando':'Universal Studios Orlando','islands-of-adventure':'Universal Islands of Adventure','epic-universe':'Universal Epic Universe','dollywood':'Dollywood','silver-dollar-city':'Silver Dollar City','busch-gardens-tampa':'Busch Gardens Tampa','seaworld-orlando':'SeaWorld Orlando'};
api.norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
api.validate=data=>{
let errors=[],warnings=[],ids=new Set();
if(!data||data.schemaVersion!==1||!Array.isArray(data.boards))return {errors:['Expected schemaVersion 1 and a boards array.'],warnings};
for(const [i,b] of data.boards.entries()){
const label=b?.id||'Board '+(i+1),err=s=>errors.push(label+': '+s),warn=s=>warnings.push(label+': '+s);
if(!b||typeof b!=='object'){err('Not a record');continue}
if(!/^[a-z0-9][a-z0-9-]*$/.test(b.id||''))err('ID must contain lowercase letters, numbers and hyphens.');
if(ids.has(b.id))err('Duplicate board ID.');ids.add(b.id);
for(const k of ['park','category','assignment'])if(typeof b[k]!=='string'||!b[k].trim())err('Missing '+k);
if(!['easy','normal','hard'].includes(b.difficulty))err('Invalid difficulty.');
if(typeof b.active!=='boolean')err('Active must be true or false.');
let lists=[];
for(const [key,min] of [['legitimateItems',api.LEGITIMATE],['unauthorizedItems',api.UNAUTHORIZED]]){
const items=b[key];if(!Array.isArray(items)){err('Missing '+key);lists.push([]);continue}
if(items.some(x=>typeof x!=='string'||!x.trim()))err(key+' contains blank or non-text values.');
let n=items.map(api.norm);if(new Set(n).size!==n.length)err('Duplicate items in '+key);
if(new Set(n.filter(Boolean)).size<min)err(key+' needs at least '+min+' unique items.');
if(items.some(x=>String(x).length>40))warn('Long tile label: test mobile readability.');
lists.push(n);
}
if(lists[0].some(x=>lists[1].includes(x)))err('An item appears in both answer lists.');
}
return {errors,warnings};
};
api.shuffle=(a,random=Math.random)=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// Keep legacy editor validation (13+ legitimate / 7+ unauthorized candidates).
// The game prefers seven things to clean and thirteen distractors. Where an
// existing board has fewer distractors, top up from active same-park/category
// boards, excluding known legitimate names. Never duplicate or fabricate tiles.
api.tiles=(b,random=Math.random,allBoards=[])=>{
 const peers=allBoards.filter(x=>x&&x.active&&x.park===b.park&&x.category===b.category&&api.validate({schemaVersion:1,boards:[x]}).errors.length===0);
 const knownLegit=new Set([b,...peers].flatMap(x=>x.legitimateItems).map(api.norm));
 const seen=new Set(),wrong=[];
 const add=(items)=>{for(const name of api.shuffle(items,random)){const key=api.norm(name);if(!knownLegit.has(key)&&!seen.has(key)){seen.add(key);wrong.push(name)}}};
 add(b.unauthorizedItems);add(peers.flatMap(x=>x.unauthorizedItems));
 // Preserve the board's explicitly curated distractors if a conflicting peer
 // would otherwise leave too few candidates to make a full grid.
 if(wrong.length<api.UNAUTHORIZED){for(const name of b.unauthorizedItems){const key=api.norm(name);if(!seen.has(key)){seen.add(key);wrong.push(name)}}}
 const wrongCount=Math.min(13,wrong.length),rightCount=api.SIZE-wrongCount;
 return api.shuffle([...api.shuffle(b.legitimateItems,random).slice(0,rightCount).map(name=>({name,unauthorized:false,cleared:false})),...wrong.slice(0,wrongCount).map(name=>({name,unauthorized:true,cleared:false}))],random);
};
api.eligible=(data,park)=>data.boards.filter(b=>b.active&&(park==='random'||b.park===park)&&api.validate({schemaVersion:1,boards:[b]}).errors.length===0);
// Random mode visits each eligible park before repeating any park, when possible.
api.selectRounds=(data,park,count,random=Math.random)=>{
 const eligible=api.eligible(data,park);
 if(park!=='random')return api.shuffle(eligible,random).slice(0,count);
 const groups=new Map();for(const b of eligible){if(!groups.has(b.park))groups.set(b.park,[]);groups.get(b.park).push(b)}
 for(const [key,items] of groups)groups.set(key,api.shuffle(items,random));
 const result=[];let last=null;
 while(result.length<count){
  let keys=api.shuffle([...groups.keys()].filter(k=>groups.get(k).length),random);
  if(!keys.length)break;
  if(keys.length>1&&keys[0]===last){[keys[0],keys[1]]=[keys[1],keys[0]]}
  for(const key of keys){result.push(groups.get(key).pop());last=key;if(result.length===count)break}
 }
 return result;
};
api.distance=(a,b)=>Math.abs(Math.floor(a/api.COLS)-Math.floor(b/api.COLS))+Math.abs(a%api.COLS-b%api.COLS);
api.adjacent=(a,b)=>Number.isInteger(b)&&b>=0&&b<api.SIZE&&api.distance(a,b)===1;
if(typeof module!=='undefined')module.exports=api;else root.PI=api;
})(typeof globalThis!=='undefined'?globalThis:this);
