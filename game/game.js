'use strict';
(()=>{
const $=id=>document.getElementById(id),PI=window.PI;
if($('game-version'))$('game-version').textContent='v0.34';
const gremlins=[['Gizmo','The troublemaker. Slowly restores a removed attraction on a square he visits.'],['Derp','The wanderer. His movement is hard to predict.'],['Glitch','The prankster. Swaps the words in a square he crosses and another square.'],['Bonk','The chaser. He pursues Jimmy.'],['Ruckus','The saboteur. Shuffles the entire board once when he arrives.']];
const difficultyRules={easy:{seconds:80,step:2050,min:1750,slow:25,swap:24,rebuildMax:1},normal:{seconds:60,step:1550,min:1300,slow:22,swap:20,rebuildMax:1},hard:{seconds:50,step:1350,min:1050,slow:18,swap:16,rebuildMax:2}};
const level=()=>difficultyRules[difficulty]||difficultyRules.normal;
const bonusMs=5000,bonusVisibleMs=6000;
let roster=[],waitingForMove=true,roundTimeLeft=0,roundDeadline=0,roundTimedOut=false,shuffleUsed=false,pendingShuffleAt=0,shuffleUntil=0,rebuildCount=0,swapCount=0,nextRebuild=0,nextSwap=0,superUntil=0,changes=new Map(),scorePulseTimer=null;
function assignmentText(){return 'Sweep away anything that does not belong in '+(PI.PARKS[rounds[index].park]||rounds[index].park)+'.'}
function chooseRoster(i){return i===0?[0]:i===1?[0,1]:PI.shuffle([0,1,2,3,4]).slice(0,2+Math.floor(Math.random()*3))}
function updateDifficulty(){const name=$('difficulty').value,r=difficultyRules[name]||difficultyRules.normal;const description={easy:'Slower Gremlins · Less sabotage',normal:'Medium-speed Gremlins · Moderate sabotage',hard:'Faster Gremlins · More sabotage'};$('difficulty-info').textContent=r.seconds+'s per board · '+(description[name]||description.normal)}
function clockLeft(now=Date.now()){return Math.max(0,roundDeadline?roundDeadline-now:roundTimeLeft)}
function holdClock(){roundTimeLeft=clockLeft();roundDeadline=0}
function timeBonus(){return roundTimedOut?0:Math.max(0,Math.min(500,Math.floor(500*clockLeft()/(level().seconds*1000))))}
function drawClock(){const seconds=Math.ceil(clockLeft()/1000),el=$('clock');el.textContent='OPENS IN '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');el.className='clock'+(seconds<=10?' urgent':'')}
function awardPoints(n){if(!n)return;score+=n;const el=$('score-delta');el.textContent='+'+n.toLocaleString();el.className='';void el.offsetWidth;el.className='score-pop';$('score').className='score-bump';clearTimeout(scorePulseTimer);scorePulseTimer=setTimeout(()=>{el.className='';el.textContent='';$('score').className=''},950)}
function flashCells(indices){const until=Date.now()+850;for(const i of indices)changes.set(i,until)}
function shuffleBoard(){
 if(shuffleUsed)return;shuffleUsed=true;pendingShuffleAt=0;shuffleUntil=Date.now()+850;
 // Sattolo shuffle: every distinct tile object moves to a different position.
 for(let i=board.length-1;i>0;i--){const j=Math.floor(Math.random()*i);[board[i],board[j]]=[board[j],board[i]]}
 flashCells(board.map((_,i)=>i));say('RUCKUS! Every square has been scrambled!');fx('power');draw();
}
const powerNames={coffee:'Coffee Break',super:'Super Broom',appeal:'Employee Appeal',double:'Double Pay',vest:'Safety Vest'};
// Normal difficulty: a 40% Employee Appeal chance at two reprimands.
function choosePowerType(reprimands,difficultyName,random=Math.random){
 const other=Object.keys(powerNames).filter(k=>k!=='appeal');
 if(reprimands<=0)return PI.shuffle(other,random)[0];
 if(difficultyName==='normal'&&reprimands===2){
  if(random()<0.4)return 'appeal';
  return PI.shuffle(other,random)[0];
 }
 return PI.shuffle(Object.keys(powerNames),random)[0];
}

const duration=()=>bonusMs/1000;
function powerDescription(type){return {
 coffee:'Freeze Gremlins for '+duration('coffee')+'s.',
 super:'For 5s, press Sweep on an out-of-park item to also remove adjacent out-of-park items.',
 appeal:'Remove one reprimand.',
 double:'Earn double sweep points for '+duration('double')+'s.',
 vest:'Block one Gremlin collision within 5s.'
}[type]}
function powerIcon(type){return '<span class="power-icon power-'+type+'" aria-hidden="true"></span>'}
function showHelp(){
 show('HOW TO PLAY','Swipe, tap an adjacent tile, or use the arrow keys to move Jimmy. Press Sweep or the space bar only on items that do not belong in the selected park. Sweeping an attraction that belongs earns a reprimand. Finish before the park opens! A timeout or collision earns a reprimand. Three reprimands and you’re fired. Clear all '+(settings?.rounds??10)+' assignments to win. Finish quickly to earn up to 500 time bonus points per board. On a keyboard, use Tab to move between menu controls and Enter or Space to select.','GOT IT',hide);
 const guide=$('power-guide');guide.innerHTML='<h3>POWER-UPS</h3><p>Icons disappear after 6 seconds. Walk onto one to collect it; Super Broom still requires a Sweep press.</p>'+Object.keys(powerNames).map(type=>'<div class="power-guide-row">'+powerIcon(type)+'<div><strong>'+powerNames[type]+'</strong><span>'+powerDescription(type)+'</span></div></div>').join('');guide.hidden=false;
}
function drawEffects(){
 const now=state==='paused'?pausedAt:Date.now(),items=[];
 const timer=(type,end)=>{if(end>now)items.push('<span class="effect-chip">'+powerIcon(type)+powerNames[type]+' '+Math.ceil((end-now)/1000)+'s</span>')};
 timer('coffee',freeze);timer('double',double);
 timer('vest',vest);timer('super',superUntil);
 if(power)items.push('<span class="effect-pending">'+powerIcon(power.type)+'<span><strong>'+powerNames[power.type]+' · '+Math.max(0,Math.ceil((power.expires-now)/1000))+'s:</strong> '+powerDescription(power.type)+'</span></span>');
 const el=$('effect'),html=items.join('');if(el.innerHTML!==html)el.innerHTML=html;el.hidden=!items.length;
}
let audioNeedsReset=false;
let scoreTable=[],scoreRecorded=false,scoreFinish=null,audioAttemptAt=-Infinity,audioInterruptedAt=null,audioObservedAt=0,audioObservedTime=-1,audioObservedContext=null;
let data,settings,rounds=[],index=0,score=0,warning=0,roundWarnings=0,incidents=0,board=[],player=0,enemies=[],state='memo',loop=null,deathTimer=null,grace=0,nextEntry=0,nextEnemy=0,nextPower=0,power=null,freeze=0,double=0,vest=false,walk=-1,sweep=-1,caught=-1,modalAction=null,modalOther=null,volume=0.5,ctx,masterGain,musicTimer=null,high=0,difficulty='normal',pausedAt=0,stats={swept:0,completed:0};
try{high=Number(localStorage.getItem('park-invaders-high')||0);const v=localStorage.getItem('park-invaders-sound');if(v!==null)volume=v==='off'?0:0.5;else if(localStorage.getItem('park-invaders-volume')==='0')volume=0}catch{}
try{const rows=JSON.parse(localStorage.getItem('park-invaders-scores-v1')||'[]');if(Array.isArray(rows))scoreTable=rows.filter(r=>r&&/^[A-Z0-9]{3}$/.test(r.name)&&Number.isFinite(r.score)&&r.score>=0).sort((a,b)=>b.score-a.score).slice(0,10)}catch{}
const tiles=[];for(let i=0;i<PI.SIZE;i++){const b=document.createElement('button');b.className='tile';b.type='button';b.dataset.cell=i;b.innerHTML='<span class="label"></span><span class="power"></span><span class="fx"></span>';$('board').append(b);tiles.push(b)}
// Persistent foreground actors move independently of tile text and board repainting.
const actorLayer=document.createElement('div');actorLayer.className='actor-layer';actorLayer.setAttribute('aria-hidden','true');$('board').append(actorLayer);
const actors=new Map();
function resetActors(){for(const a of actors.values())clearTimeout(a.timer);actors.clear();actorLayer.replaceChildren()}
function drawActors(){
 const wanted=[{key:'waldo',pos:player,hero:true},...enemies.map(e=>({key:'g'+e.id,pos:e.pos,hero:false,arriving:e.arriving}))];
 const keys=new Set(wanted.map(w=>w.key));
 for(const [key,a] of actors){if(!keys.has(key)){clearTimeout(a.timer);a.node.remove();actors.delete(key)}}
 for(const w of wanted){
  const tile=tiles[w.pos];if(!tile)continue;
  let a=actors.get(w.key);const fresh=!a;
  if(fresh){
   const node=document.createElement('span'),sprite=document.createElement('span');node.append(sprite);
   a={node,sprite,pos:w.pos,x:null,y:null,dir:1,walking:false,timer:null};actors.set(w.key,a);
  }
  const moved=!fresh&&a.pos!==w.pos;
  if(moved){
   if(w.pos%PI.COLS>a.pos%PI.COLS)a.dir=1;
   else if(w.pos%PI.COLS<a.pos%PI.COLS)a.dir=-1;
   a.walking=true;clearTimeout(a.timer);
   a.timer=setTimeout(()=>{a.walking=false;a.node.classList.remove('walking')},210);
  }
  const shared=w.hero?enemies.some(e=>e.pos===w.pos):player===w.pos;
  const caughtHere=caught===w.pos,protectedHero=w.hero&&(waitingForMove||Date.now()<grace);
  a.node.className='actor '+(w.hero?'hero-actor':'gremlin-actor')+(a.walking?' walking':'')+(shared?' shared':'')+(caughtHere?' actor-caught':'')+(protectedHero?' actor-protected':'')+(w.hero&&vest>Date.now()?' actor-vest':'')+(w.arriving>Date.now()?' arriving':'')+(w.hero&&sweep===w.pos?' actor-sweeping':'');
  a.sprite.className='actor-art '+(w.hero?'waldo':'gremlin '+w.key);
  a.node.style.setProperty('--facing',String(a.dir));a.node.style.setProperty('--entry-x',w.pos%PI.COLS>=PI.COLS/2?'100%':'-100%');
  const x=tile.offsetLeft,y=tile.offsetTop;
  a.node.style.width=tile.offsetWidth+'px';a.node.style.height=tile.offsetHeight+'px';
  // Foreground artwork has its own class and is sized from the actual tile.
  const spriteSide=Math.max(1,Math.round(Math.min(tile.offsetHeight*(shared ? .86 : 1.10),tile.offsetWidth*(shared ? .49 : .97))));
  const spriteHeight=spriteSide,spriteWidth=spriteSide;
  a.sprite.style.setProperty('width',spriteWidth+'px','important');
  a.sprite.style.setProperty('height',spriteHeight+'px','important');
  // A resize is not a step; only actual tile changes get a walking transition.
  if(!moved&&(a.x!==x||a.y!==y))a.node.style.transition='none';
  else if(moved)a.node.style.transition='';
  a.node.style.transform='translate3d('+x+'px,'+y+'px,0)';
  a.pos=w.pos;a.x=x;a.y=y;
  if(fresh)actorLayer.append(a.node);
 }
}
// Fit only words that are wider than the tile; normal multi-word wrapping stays intact.
const textMetrics=document.createElement('canvas').getContext('2d');
const fittedLabels=new WeakMap();
function fitTileLabel(tile){
 const label=tile.querySelector('.label'),text=label.textContent;
 if(!text){label.style.fontSize='';fittedLabels.delete(tile);return}
 if(!textMetrics||!tile.clientWidth)return;
 const css=getComputedStyle(tile);
 const width=tile.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-1;
 const base=parseFloat(css.fontSize);
 if(width<=0||!base)return;
 const font=css.fontStyle+' '+css.fontWeight+' '+base+'px '+css.fontFamily;
 const key=JSON.stringify([text,width,font]);
 if(fittedLabels.get(tile)===key)return;
 fittedLabels.set(tile,key);
 textMetrics.font=font;
 const longest=Math.max(...text.trim().split(/\s+/).map(word=>textMetrics.measureText(word).width));
 label.style.fontSize=longest>width?Math.max(1,Math.floor(base*width/longest*10)/10)+'px':'';
}
function fitBoardLabels(){for(const tile of tiles)fitTileLabel(tile)}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(!$('play').hidden&&board.length){fitBoardLabels();drawActors()}}).observe($('board'));
window.addEventListener('resize',()=>{if(!$('play').hidden&&board.length)fitBoardLabels()});
function say(s){$('message').textContent=s}
function discardAudio(){
 const old=ctx;ctx=null;
 if(masterGain){try{masterGain.gain.value=0;masterGain.disconnect?.()}catch{}}
 masterGain=null;audioObservedContext=null;audioAttemptAt=-Infinity;audioInterruptedAt=null;
 if(old){try{old.onstatechange=null;old.close()?.catch(()=>{})}catch{}}
}
function markAudioReset(){audioNeedsReset=true;if(masterGain){try{masterGain.gain.value=0}catch{}}}
function audio(gesture=false){
 if(volume<=0)return;
 if(audioNeedsReset){if(!gesture)return;audioNeedsReset=false;discardAudio()}
 try{
  const now=Date.now();
  // Safari can report "interrupted" after calls, lock screen or audio-route changes.
  // Also detect a context claiming to run whose audio clock has stopped advancing.
  if(ctx?.state==='running'){
   audioInterruptedAt=null;
   if(audioObservedContext!==ctx||ctx.currentTime!==audioObservedTime){audioObservedContext=ctx;audioObservedTime=ctx.currentTime;audioObservedAt=now}
   else if(gesture&&now-audioObservedAt>1500){const old=ctx;ctx=null;masterGain=null;try{old.close()?.catch(()=>{})}catch{}}
  }
  if(ctx&&ctx.state!=='running'&&ctx.state!=='closed'){
   if(audioInterruptedAt===null)audioInterruptedAt=now;
   if(gesture&&now-audioInterruptedAt>2500){const old=ctx;ctx=null;masterGain=null;try{old.close()?.catch(()=>{})}catch{}}
  }
  if(!ctx||ctx.state==='closed'){
   const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
   ctx=new A();masterGain=ctx.createGain();masterGain.gain.value=volume;masterGain.connect(ctx.destination);
   audioObservedContext=ctx;audioObservedTime=ctx.currentTime;audioObservedAt=now;audioAttemptAt=-Infinity;audioInterruptedAt=ctx.state==='running'?null:now;
   const current=ctx;
   current.onstatechange=()=>{if(ctx===current&&current.state==='running'&&masterGain)masterGain.gain.value=volume};
  }
  if(ctx.state!=='running'&&(gesture||now-audioAttemptAt>=750)){
   audioAttemptAt=now;const current=ctx;
   try{const pending=current.resume();pending?.then(()=>{if(ctx===current&&masterGain)masterGain.gain.value=volume}).catch(()=>{})}catch{}
  }
 }catch{}
}
function tone(f,d=.09,when=0,type='square',vol=.028){if(volume<=0)return;if(ctx?.state!=='running'||!masterGain){audio();return}try{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+when;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(masterGain);o.start(t);o.stop(t+d+.01)}catch{}}
function fx(n){if(volume<=0)return;audio();if(n==='move')tone(190,.035,0,'triangle',.012);if(n==='sweep'){tone(350,.07);tone(740,.12,.065)}if(n==='bad'){tone(220,.12);tone(120,.2,.12)}if(n==='eat'){tone(160,.12,0,'sawtooth');tone(75,.35,.16,'triangle')}if(n==='clear')[523,659,784,1047].forEach((v,i)=>tone(v,.13,i*.12));if(n==='power'){tone(660,.12);tone(880,.2,.1)}if(n==='entry')tone(300,.14)}
function updateMusic(){clearInterval(musicTimer);musicTimer=null;if(volume>0&&state==='playing'){audio();let n=0;const notes=[262,392,330,392,294,440,349,440];musicTimer=setInterval(()=>tone(notes[n++%notes.length],.13,0,'triangle',.009),280)}}
let previousDialogFocus=null;
const desktopKeyboard=()=>window.matchMedia?.('(hover:hover) and (pointer:fine)').matches;
function dialogControls(){
 return [$('score-entry').hidden?null:$('score-initials'),$('modal-primary'),$('modal-secondary')].filter(el=>el&&!el.hidden&&!el.disabled);
}
function focusDialog(){
 if(!desktopKeyboard())return;
 requestAnimationFrame(()=>{if($('modal').hidden)return;const el=dialogControls()[0]||$('modal');el.focus({preventScroll:true})});
}
function show(title,desc,primary,action,secondary,other,portrait=-1){
 if($('modal').hidden)previousDialogFocus=document.activeElement;$('end-scene').hidden=true;$('end-result').hidden=true;$('modal').classList.remove('shift-win','shift-loss');$('power-guide').hidden=true;$('score-entry').hidden=true;$('score-list').hidden=true;$('modal-primary').disabled=false;$('modal-title').textContent=title;$('modal-text').textContent=desc;$('modal-primary').textContent=primary;modalAction=action;$('modal-secondary').hidden=!secondary;$('modal-secondary').textContent=secondary||'';modalOther=other;$('portrait').hidden=portrait<0;if(portrait>=0)$('portrait').style.backgroundPosition=(portrait*100/3)+'% 50%';$('modal').hidden=false;focusDialog()}
function hide(){$('modal').hidden=true;if(desktopKeyboard()&&previousDialogFocus?.isConnected)previousDialogFocus.focus?.({preventScroll:true});previousDialogFocus=null}
function stop(){clearInterval(loop);loop=null;updateMusic()}
function renderScores(){
 const list=$('score-list');list.replaceChildren();
 const title=document.createElement('h3');title.textContent='TOP 10 · THIS DEVICE';list.append(title);
 if(!scoreTable.length){const p=document.createElement('p');p.textContent='No scores yet. Clock in to set the first record!';list.append(p);return}
 const table=document.createElement('ol');table.className='score-ranks';
 scoreTable.forEach((r,i)=>{const row=document.createElement('li');if(r===scoreFinish)row.className='new-record';const rank=document.createElement('span');rank.className='score-rank';rank.textContent=String(i+1).padStart(2,'0');const name=document.createElement('strong');name.textContent=r.name;const points=document.createElement('span');points.className='score-points';points.textContent=r.score.toLocaleString();row.append(rank,name,points);table.append(row)});list.append(table);
}
function showScores(){show('BEST SCORES','Your highest scores on this device.','BACK',hide);renderScores();$('score-list').hidden=false}
function normalizeInitials(){const input=$('score-initials');input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,3);$('modal-primary').disabled=input.value.length!==3;return input.value}
function finishGame(title,desc,primary,action){
 if(scoreRecorded)return;
 scoreRecorded=true;state='finished';stop();highScore();
 const won=rounds.length>0&&stats.completed===rounds.length;
 const total=score.toLocaleString(),roundSummary=stats.completed+' of '+rounds.length+' rounds cleared';
 const leaderboard=()=>{show('BEST SCORES','Final score: '+total+' · '+roundSummary,primary,action,'MAIN MENU',setup);renderScores();$('score-list').hidden=false};
 const continueToScores=()=>{
  // The result screen is always shown first. Keep the existing top-ten qualification.
  if(scoreTable.length>=10&&score<=scoreTable[scoreTable.length-1].score){leaderboard();return}
  show('HIGH SCORE!','Final score: '+total+'\nEnter your three-character name to record your score.','OK',()=>{
   const name=normalizeInitials();if(name.length!==3)return;
   scoreFinish={name,score};scoreTable.push(scoreFinish);scoreTable.sort((a,b)=>b.score-a.score);scoreTable=scoreTable.slice(0,10);
   try{localStorage.setItem('park-invaders-scores-v1',JSON.stringify(scoreTable))}catch{say('Score saved for this session only.')}
   leaderboard();
  });
  $('score-initials').value='';$('score-entry').hidden=false;normalizeInitials();
 };
 const message=won?'The park is ready to open.':'Your services are no longer required.\n'+desc.split('\n')[0];
 show(won?'SHIFT COMPLETE!':"YOU’RE FIRED!",message,'Continue',continueToScores);
 $('modal').classList.add(won?'shift-win':'shift-loss');
 $('end-score').textContent=total;$('end-rounds').textContent=roundSummary;
 const bonusLine=won?desc.split('\n').find(line=>line.startsWith('Time bonus:')):'';
 $('end-bonus').textContent=bonusLine||'';$('end-bonus').hidden=!bonusLine;
 if(!won)fx('bad');
 $('end-result').hidden=false;$('end-scene').hidden=false;
}
function highScore(){if(score>high){high=score;try{localStorage.setItem('park-invaders-high',String(high))}catch{}}$('high').textContent='PERSONAL BEST · '+high.toLocaleString()}
function theme(park){document.body.dataset.park=Object.hasOwn(PI.PARKS,park)?park:'random'}
function availability(){theme($('park').value);if(!data)return;const n=PI.eligible(data,$('park').value).length;$('start').disabled=n<settings.rounds;$('availability').textContent=n<settings.rounds?'Not enough active boards ('+n+'/'+settings.rounds+'). Choose another park.':n+' boards available · '+settings.rounds+' rounds'}
async function init(){try{const [a,b]=await Promise.all([fetch('data/boards.json',{cache:'no-store'}),fetch('data/settings.json',{cache:'no-store'})]);if(!a.ok||!b.ok)throw Error('Content file unavailable');data=await a.json();settings=await b.json();const v=PI.validate(data);if(v.errors.length)throw Error(v.errors[0]);$('park').append(new Option('Random parks','random'));for(const p of [...new Set(data.boards.map(b=>b.park))])$('park').append(new Option(PI.PARKS[p]||p,p));availability();highScore()}catch(e){$('availability').textContent='Could not load game content: '+e.message}}
function openSetup(){state='setup';$('opening-memo').hidden=true;document.body.classList.remove('memo-open');$('setup').hidden=false;window.scrollTo(0,0);if(desktopKeyboard())$('park').focus({preventScroll:true})}
function setup(){state='setup';resetActors();stop();clearTimeout(deathTimer);hide();$('setup').hidden=false;$('play').hidden=true;highScore();availability()}
function newGame(){clearTimeout(deathTimer);if(volume>0)audio(true);difficulty=$('difficulty').value;rounds=PI.selectRounds(data,$('park').value,settings.rounds);if(rounds.length<settings.rounds)return;score=0;clearTimeout(scorePulseTimer);$('score-delta').className='';$('score').className='';$('score-delta').textContent='';warning=0;incidents=0;index=0;scoreRecorded=false;scoreFinish=null;stats={swept:0,completed:0};$('setup').hidden=true;$('play').hidden=false;newRound()}
function newRound(){
 resetActors();theme(rounds[index].park);board=PI.tiles(rounds[index],Math.random,data?.boards||rounds);player=0;enemies=[];roundWarnings=incidents;power=null;freeze=double=vest=superUntil=0;changes.clear();caught=walk=sweep=-1;state='intro';
 roster=chooseRoster(index);waitingForMove=true;roundTimeLeft=level().seconds*1000;roundDeadline=0;roundTimedOut=false;shuffleUsed=false;pendingShuffleAt=shuffleUntil=0;rebuildCount=swapCount=0;nextRebuild=nextSwap=0;stop();draw();
 const intro=index<2?roster.map(id=>gremlins[id][0]+': '+gremlins[id][1]).join('\n'):'Watch out! '+roster.length+' Gremlins are on their way: '+roster.map(id=>gremlins[id][0]).join(', ')+'.';
 show((PI.PARKS[rounds[index].park]||rounds[index].park).toUpperCase(),'Assignment '+(index+1)+' of '+rounds.length+'\nSweep away anything that doesn’t belong here.\n'+level().seconds+' seconds until opening.\n'+intro,'CLOCK IN',()=>{hide();spawn(true);startRun()},null,null,index<2?index:-1)
}
function entry(){
 if(enemies.length>=roster.length)return;const id=roster[enemies.length],occupied=new Set(enemies.map(e=>e.pos));
 let options=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>!occupied.has(i)&&PI.distance(i,player)>=3);if(!options.length)return;
 options.sort((a,b)=>PI.distance(b,player)-PI.distance(a,player));const now=Date.now();enemies.push({id,pos:options[0],prev:-1,arriving:now+500});
 if(id===4&&!shuffleUsed)pendingShuffleAt=now+500;
 fx('entry');say(gremlins[id][0]+' has entered the park!')
}
function spawn(first=false){
 resetActors();player=0;enemies=[];caught=walk=sweep=-1;waitingForMove=true;const now=Date.now();grace=Infinity;nextEntry=nextEnemy=nextPower=Infinity;pendingShuffleAt=shuffleUntil=0;
 entry();if(!first&&power?.pos===0)power=null;
}
function startRun(){if(volume>0)audio(true);state='playing';roundDeadline=Date.now()+roundTimeLeft;clearInterval(loop);loop=setInterval(tick,100);updateMusic();draw();if(waitingForMove)say('Make your first move to release the Gremlins.')}
function remaining(){return board.filter(t=>t.unauthorized&&!t.cleared).length}
function draw(){
 $('score').textContent=score.toLocaleString();$('round').textContent=(index+1)+'/'+settings.rounds;$('warnings').textContent=warning+'/3';const parkName=PI.PARKS[rounds[index].park]||rounds[index].park;$('zone').textContent=parkName.toUpperCase();$('zone').classList.toggle('park-title-long',parkName.length>22);$('assignment').textContent='Sweep away anything that doesn’t belong here.';drawClock();$('remaining').textContent=remaining()+' UNAUTHORIZED ITEMS REMAIN';
 const now=Date.now();drawEffects();
 tiles.forEach((el,i)=>{const t=board[i],p=i===player,es=enemies.filter(e=>e.pos===i);el.className='tile'+(t.cleared?' cleared':'')+(PI.adjacent(player,i)?' near':'')+(p?' hero':'')+(es.length?' enemy':'')+(p||es.length?' occupied':'')+(p&&(waitingForMove||now<grace)?' protected':'')+(caught===i?' caught':'')+(power?.pos===i?' has-power':'')+(p&&vest>now?' vest-active':'')+(changes.has(i)&&changes.get(i)>now?' changed-cell':'');el.querySelector('.label').textContent=t.cleared?'':t.name;
 const pickup=power?.pos===i?power.type:null,marker=el.querySelector('.power');const icon=pickup?powerIcon(pickup):'';if(marker.innerHTML!==icon)marker.innerHTML=icon;marker.hidden=!pickup;el.setAttribute('aria-label',(t.cleared?'Empty':t.name)+(p?', Jimmy':'')+(p&&vest>now?', protected by Safety Vest':'')+(es.length?', Gremlin':'')+(pickup?', '+powerNames[pickup]+': '+powerDescription(pickup):''));
 });
 fitBoardLabels();
 drawActors();
 $('sweep').disabled=state!=='playing'||now<shuffleUntil;$('pause').disabled=!['playing','paused'].includes(state);
}
function tick(){
 if(state!=='playing')return;const now=Date.now();drawClock();
 if(clockLeft(now)<=0){holdClock();roundTimedOut=true;roundTimeLeft=level().seconds*1000;reprimand('The park opened before you finished! Time reset; removed items stay cleared.',true);return}
 let redraw=false;
 for(const [i,until] of changes){if(now>=until){changes.delete(i);redraw=true}}
 if(power&&now>=power.expires){power=null;redraw=true;say('Bonus expired!')}
 if(vest&&now>=vest){vest=0;redraw=true}
 if(now>=shuffleUntil&&shuffleUntil){shuffleUntil=0;redraw=true}
 if(waitingForMove){if(redraw)draw();drawEffects();return}
 if(now>=nextEntry){entry();nextEntry=now+settings.entryDelayMs;redraw=true}
 if(pendingShuffleAt&&now>=pendingShuffleAt&&now>=freeze){shuffleBoard();return}
 if(now>=nextPower){if(!power){let choices=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>i!==player&&!enemies.some(e=>e.pos===i));if(choices.length){power={pos:PI.shuffle(choices)[0],type:choosePowerType(warning,difficulty),expires:now+bonusVisibleMs};say(powerNames[power.type]+' appeared! Move onto its icon.')}}nextPower=now+settings.powerupIntervalMs;redraw=true}
 if(now>=nextEnemy&&now>=shuffleUntil){nextEnemy=now+Math.max(level().min,level().step-index*35);if(freeze<=now)moveEnemies();redraw=true}
 if(redraw)draw();drawEffects();
}
function ability(e){
 const now=Date.now();if(index<2||waitingForMove||e.arriving>now||state!=='playing')return;
 if(e.id===0&&now>=nextRebuild&&rebuildCount<level().rebuildMax&&e.pos!==player&&board[e.pos].unauthorized&&board[e.pos].cleared){
  board[e.pos].cleared=false;rebuildCount++;nextRebuild=now+level().slow*1000;flashCells([e.pos]);say('Gizmo brought back a removed attraction!');fx('entry')
 }
 if(e.id===2&&now>=nextSwap&&swapCount<2&&e.pos!==player&&!board[e.pos].cleared){
  const options=board.map((t,i)=>!t.cleared&&i!==player&&i!==e.pos?i:-1).filter(i=>i>=0);
  if(options.length){const b=PI.shuffle(options)[0];[board[e.pos],board[b]]=[board[b],board[e.pos]];swapCount++;nextSwap=now+level().swap*1000;flashCells([e.pos,b]);say('Glitch switched two words!');fx('entry')}
 }
}
function moveEnemies(){for(const e of enemies){const now=Date.now();if(e.arriving>now||e.nextStep>now)continue;const saboteur=e.id===0||e.id===2||e.id===4;if(saboteur)e.nextStep=now+(difficulty==='normal'?3000:level().step*1.85);let options=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>PI.adjacent(e.pos,i)&&!enemies.some(o=>o!==e&&o.pos===i)&&!(Date.now()<grace&&i===player));if(!options.length)continue;let f=options.filter(i=>i!==e.prev);if(f.length)options=f;let chase=e.id===3?.9:e.id===1?.05:e.id===0?.24:e.id===4?.12:.4;let next=Math.random()<chase?options.sort((a,b)=>PI.distance(a,player)-PI.distance(b,player))[0]:PI.shuffle(options)[0];e.prev=e.pos;e.pos=next;if(collide())return;ability(e)}}
// Respawn protection prevents enemy-initiated collisions, not a player's own move into an occupied cell.
function collide(playerInitiated=false){if(state!=='playing'||waitingForMove||(!playerInitiated&&Date.now()<grace)||Date.now()<shuffleUntil||!enemies.some(e=>e.pos===player&&(playerInitiated||!(e.arriving>Date.now()))))return false;if(vest>Date.now()){vest=0;grace=Date.now()+1800;say('Safety Vest saved Jimmy!');return false}holdClock();state='eaten';stop();caught=player;fx('eat');say('CRUNCH! A Gremlin caught Jimmy.');draw();deathTimer=setTimeout(()=>{caught=-1;reprimand('Incident report filed. Gremlin collision.');},800);return true}
function reprimand(msg,timeReset=false){if(!timeReset)holdClock();state='reprimand';stop();warning++;incidents++;draw();if(warning>=3){finishGame("YOU’RE FIRED!",msg+'\nFinal score: '+score.toLocaleString()+' · Rounds cleared: '+stats.completed,'REQUEST REINSTATEMENT',newGame)}else{fx('bad');show('REPRIMAND '+warning+'/3',msg,'BACK TO WORK',()=>{hide();spawn();startRun()})}}
function move(i){if(state!=='playing'||Date.now()<shuffleUntil||clockLeft()<=0||!PI.adjacent(player,i))return;if(waitingForMove){const now=Date.now();waitingForMove=false;grace=now+settings.respawnProtectionMs;nextEntry=now+settings.entryDelayMs;nextEnemy=now+level().step;nextPower=now+Math.min(settings.powerupIntervalMs,9000);nextRebuild=Math.max(nextRebuild,now+level().slow*1000);nextSwap=Math.max(nextSwap,now+level().swap*1000)}player=i;sweep=-1;walk=i;fx('move');if(collide(true))return;collect();draw();setTimeout(()=>{if(walk===i){walk=-1;if(state==='playing')draw()}},280)}
function collect(){
 if(power?.pos!==player)return;if(power.expires<=Date.now()){power=null;return}
 const type=power.type;power=null;fx('power');say(powerNames[type]+'! '+powerDescription(type));const now=Date.now();
 if(type==='coffee')freeze=now+bonusMs;if(type==='double')double=now+bonusMs;if(type==='vest')vest=now+bonusMs;if(type==='super')superUntil=now+bonusMs;if(type==='appeal')warning=Math.max(0,warning-1);
}
function clearItem(i){const t=board[i];t.cleared=true;if(t.scored)return 0;t.scored=true;stats.swept++;const award=settings.scoring.sweep*(Date.now()<double?2:1);awardPoints(award);return award}
function doSweep(){
 if(state!=='playing'||Date.now()<shuffleUntil||clockLeft()<=0)return;
 const t=board[player];if(t.cleared){say('Nothing to sweep here.');return}if(!t.unauthorized){reprimand('Careful, Jimmy! That attraction belongs in this park.');return}
 let i=player;sweep=i;let award=clearItem(i),extra=0;
 if(superUntil>Date.now()){superUntil=0;for(let j=0;j<PI.SIZE;j++)if(PI.adjacent(i,j)&&board[j].unauthorized&&!board[j].cleared){award+=clearItem(j);extra++;flashCells([j])}}
 if(award){$('score-delta').textContent='+'+award.toLocaleString()}
 fx('sweep');say(extra?'Super Broom! '+(extra+1)+' items cleared · +'+award:award?'Removed! +'+award:'Removed again!');draw();
 tiles[i].querySelector('.fx').innerHTML='<span class="dust">'+(award?'+'+award:'✦')+'</span>';
 setTimeout(()=>{if(sweep===i)sweep=-1;tiles[i].querySelector('.fx').innerHTML='';if(state==='playing')draw()},650);checkRound()
}
function checkRound(){
 if(remaining()>0)return;
 holdClock();state='clear';stop();stats.completed++;
 const final=index===rounds.length-1,bonus=timeBonus(),base=settings.scoring.round+(incidents===roundWarnings?settings.scoring.perfect:0)+(final?settings.scoring.victory:0);
 awardPoints(base+bonus);draw();fx('clear');highScore();
 const detail='Time bonus: +'+bonus.toLocaleString()+' points'+(roundTimedOut?' (opening deadline missed)':'')+'\n'+(final?'Final score: ':'Score: ')+score.toLocaleString();
 if(final)finishGame('EMPLOYEE OF THE MONTH!','The park is ready for opening.\n'+detail,'PLAY AGAIN',newGame);
 else show('AREA CLEAN!','Assignment complete!\n'+detail,'NEXT ASSIGNMENT',()=>{index++;hide();newRound()},'MAIN MENU',setup)
}
function updateSound(){const enabled=volume>0;$('sound-toggle').setAttribute('aria-checked',String(enabled));$('sound-state').textContent=enabled?'ON':'OFF';if(masterGain)masterGain.gain.value=volume;}
function pause(){if(state!=='playing')return;markAudioReset();holdClock();state='paused';pausedAt=Date.now();stop();draw();show('ON BREAK','Take your time. The Gremlins are frozen.','RESUME',()=>{let dt=Date.now()-pausedAt;grace+=dt;nextEntry+=dt;nextEnemy+=dt;nextPower+=dt;if(freeze>pausedAt)freeze+=dt;if(double>pausedAt)double+=dt;if(vest>pausedAt)vest+=dt;if(superUntil>pausedAt)superUntil+=dt;if(power)power.expires+=dt;if(pendingShuffleAt)pendingShuffleAt+=dt;if(shuffleUntil)shuffleUntil+=dt;if(nextRebuild)nextRebuild+=dt;if(nextSwap)nextSwap+=dt;for(const e of enemies){if(e.arriving>pausedAt)e.arriving+=dt;if(e.nextStep>pausedAt)e.nextStep+=dt;}for(const [i,until] of changes)changes.set(i,until+dt);hide();startRun()},'MAIN MENU',setup)}
// Native touch is the primary phone/tablet path; do not depend on Safari
// delivering a captured pointerup or a synthetic click after a tap.
const boardInput=$('board');
let touchGesture=null,mouseGesture=null,lastTouchHandled=-Infinity,lastTouchCell=null,lastSwipeHandled=-Infinity,lastSwipeCell=null;
function hitCell(target,x,y){
 const hit=target?.closest?.('[data-cell]')||document.elementFromPoint(x,y)?.closest?.('[data-cell]');
 if(!hit||!boardInput.contains(hit))return null;
 const i=Number(hit.dataset.cell);
 return Number.isInteger(i)&&i>=0&&i<PI.SIZE?i:null;
}
function applyGesture(g,x,y){
 const dx=x-g.x,dy=y-g.y;
 if(Math.max(Math.abs(dx),Math.abs(dy))>20){
  move(player+(Math.abs(dx)>Math.abs(dy)?(dx>0?1:-1):(dy>0?4:-4)));
 }else if(g.i!==null)move(g.i);
}
boardInput.addEventListener('touchstart',e=>{
 if(state!=='playing'||e.touches.length!==1){touchGesture=null;return}
 const t=e.changedTouches[0],i=hitCell(e.target,t.clientX,t.clientY);
 if(i===null)return;
 touchGesture={id:t.identifier,x:t.clientX,y:t.clientY,i};
},{passive:true});
boardInput.addEventListener('touchend',e=>{
 if(!touchGesture)return;
 const t=Array.from(e.changedTouches).find(t=>t.identifier===touchGesture.id);
 if(!t)return;
 const g=touchGesture;touchGesture=null;
 if(e.cancelable)e.preventDefault();
 lastTouchHandled=Date.now();lastTouchCell=g.i;
 applyGesture(g,t.clientX,t.clientY);
},{passive:false});
boardInput.addEventListener('touchcancel',()=>{touchGesture=null});
// Mouse/pen swipes use pointer events; ordinary clicks use the native click.
boardInput.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'||state!=='playing'||e.button!==0)return;
 const i=hitCell(e.target,e.clientX,e.clientY);if(i===null)return;
 mouseGesture={id:e.pointerId,x:e.clientX,y:e.clientY,i};
});
boardInput.addEventListener('pointerup',e=>{
 if(e.pointerType==='touch'||!mouseGesture||mouseGesture.id!==e.pointerId)return;
 const g=mouseGesture;mouseGesture=null;
 if(Math.max(Math.abs(e.clientX-g.x),Math.abs(e.clientY-g.y))>20){
  lastSwipeHandled=Date.now();lastSwipeCell=g.i;applyGesture(g,e.clientX,e.clientY);
 }
});
boardInput.addEventListener('pointercancel',()=>{mouseGesture=null});
boardInput.addEventListener('click',e=>{
 if(state!=='playing')return;
 // Suppress a compatibility click only after an already-handled touch/swipe.
 // A native click still works as a fallback if touchend was never delivered.
 const i=hitCell(e.target,e.clientX,e.clientY);if(i===null)return;
 if(e.detail!==0&&((i===lastTouchCell&&Date.now()-lastTouchHandled<500)||(i===lastSwipeCell&&Date.now()-lastSwipeHandled<350)))return;
 move(i);
});
document.addEventListener('keydown',e=>{
 const target=e.target,space=e.code==='Space'||e.key===' '||e.key==='Spacebar';
 const enter=e.key==='Enter',editable=target?.matches?.('input, select, textarea, [contenteditable=true]');
 // Modal choices: select the focused button, or default to the primary
 // action when focus is outside the dialog. Retain native text input.
 if(!$('modal').hidden){
  const controls=dialogControls(),i=controls.indexOf(document.activeElement);
  if(e.key==='Tab'){
   e.preventDefault();
   if(controls.length)controls[(i<0?(e.shiftKey?controls.length-1:0):(i+(e.shiftKey?-1:1)+controls.length)%controls.length)].focus({preventScroll:true});
   return;
  }
  if(editable)return;
  const direction={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key];
  if(direction!==undefined){
   e.preventDefault();if(controls.length)controls[(i<0?0:(i+direction+controls.length)%controls.length)].focus({preventScroll:true});return;
  }
  if(enter||space){
   e.preventDefault();if(e.repeat)return;
   const focused=controls.includes(document.activeElement)?document.activeElement:null;
   if(focused===$('score-initials'))return;
   if(!$('score-entry').hidden&&$('modal-primary').disabled){$('score-initials').focus();return}
   (focused||$('modal-primary')).click();return;
  }
  return;
 }
 if(editable)return;
 if(state==='memo'){
  if((enter||space)&&!target?.closest?.('button, select, input, a')){e.preventDefault();if(!e.repeat)$('clock-in').click()}
  return;
 }
 if(state==='setup'){
  // Native Tab/select/button interactions remain available. Enter or Space
  // starts a shift if no button or selector currently has keyboard focus.
  if((enter||space)&&!target?.closest?.('button, select, input, a')){
   e.preventDefault();if(!e.repeat&&!$('start').disabled)$('start').click();
  }
  return;
 }
 if(state!=='playing')return;
 const n={ArrowUp:-4,ArrowDown:4,ArrowLeft:-1,ArrowRight:1}[e.key];
 if(n!==undefined){e.preventDefault();move(player+n);return}
 if(space){e.preventDefault();if(!e.repeat)doSweep();return}
 if(e.key==='Escape'){e.preventDefault();pause()}
});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){markAudioReset();if(state==='playing')pause()}
 else if(state==='playing'){pause()}
});
// Trusted gestures can unlock an interrupted iOS context even if a background resume failed.
const recoverOnGesture=()=>{if(volume>0&&state!=='setup'&&state!=='memo')audio(true)};
document.addEventListener('pointerup',recoverOnGesture,true);
document.addEventListener('touchend',recoverOnGesture,{capture:true,passive:true});
document.addEventListener('click',recoverOnGesture,true);
document.addEventListener('keydown',recoverOnGesture,true);
window.addEventListener('pagehide',()=>{markAudioReset();if(state==='playing')pause()});
window.addEventListener('pageshow',e=>{if(e.persisted){markAudioReset();if(state==='playing')pause()}});

$('score-initials').addEventListener('input',normalizeInitials);
$('score-initials').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(normalizeInitials().length===3)modalAction?.()}});
$('clock-in').onclick=openSetup;
$('best-scores').onclick=showScores;
$('park').onchange=availability;$('difficulty').onchange=updateDifficulty;updateDifficulty();$('start').onclick=newGame;$('sweep').onclick=doSweep;$('pause').onclick=pause;$('restart').onclick=()=>{if(state==='playing')pause();show('RESTART SHIFT?','This will reset your current game.','RESTART',newGame,'MAIN MENU',setup)};$('sound-toggle').onclick=()=>{volume=volume>0?0:0.5;if(volume>0)audio(true);updateSound();updateMusic();try{localStorage.setItem('park-invaders-sound',volume>0?'on':'off')}catch{}};updateSound();$('modal-primary').onclick=()=>modalAction?.();$('modal-secondary').onclick=()=>modalOther?.();$('help').onclick=showHelp;
init();
})();
