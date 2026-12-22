'use strict';
(()=>{
const $=id=>document.getElementById(id),PI=window.PI;
const gremlins=[['Gizmo','The builder. He can rebuild swept items.'],['Derp','The wanderer. His movement is hard to predict.'],['Glitch','The prankster. He can swap two items.'],['Bonk','The chaser. He pursues Waldo.']];
const powerNames={coffee:'Coffee Break',super:'Super Broom',appeal:'Employee Appeal',double:'Double Pay',vest:'Safety Vest'};
const duration=type=>Math.ceil((settings?.powerupDurationMs?.[type]??(type==='coffee'?5000:10000))/1000);
function powerDescription(type){return {
 coffee:'Freeze Gremlins for '+duration('coffee')+'s.',
 super:'Clear adjacent unauthorized items.',
 appeal:'Remove one reprimand.',
 double:'Earn double sweep points for '+duration('double')+'s.',
 vest:'Block your next Gremlin collision.'
}[type]}
function powerIcon(type){return '<span class="power-icon power-'+type+'" aria-hidden="true"></span>'}
function showHelp(){
 show('HOW TO PLAY','Swipe or tap an adjacent tile to move Waldo. Sweep only items that do not belong. Avoid the Gremlins. Three reprimands and you’re fired. Clear all '+(settings?.rounds??10)+' assignments to win.','GOT IT',hide);
 const guide=$('power-guide');guide.innerHTML='<h3>POWER-UPS</h3><p>Move onto an icon to collect it automatically. No need to press Sweep.</p>'+Object.keys(powerNames).map(type=>'<div class="power-guide-row">'+powerIcon(type)+'<div><strong>'+powerNames[type]+'</strong><span>'+powerDescription(type)+'</span></div></div>').join('');guide.hidden=false;
}
function drawEffects(){
 const now=state==='paused'?pausedAt:Date.now(),items=[];
 const timer=(type,end)=>{if(end>now)items.push('<span class="effect-chip">'+powerIcon(type)+powerNames[type]+' '+Math.ceil((end-now)/1000)+'s</span>')};
 timer('coffee',freeze);timer('double',double);
 if(vest)items.push('<span class="effect-chip">'+powerIcon('vest')+'Safety Vest ready</span>');
 if(power)items.push('<span class="effect-pending">'+powerIcon(power.type)+'<span><strong>'+powerNames[power.type]+':</strong> '+powerDescription(power.type)+'</span></span>');
 const el=$('effect'),html=items.join('');if(el.innerHTML!==html)el.innerHTML=html;el.hidden=!items.length;
}
let scoreTable=[],scoreRecorded=false,scoreFinish=null,audioAttemptAt=-Infinity,audioInterruptedAt=null,audioObservedAt=0,audioObservedTime=-1,audioObservedContext=null;
let data,settings,rounds=[],index=0,score=0,warning=0,roundWarnings=0,incidents=0,board=[],player=0,enemies=[],state='setup',loop=null,deathTimer=null,gesture=null,grace=0,nextEntry=0,nextEnemy=0,nextPower=0,power=null,freeze=0,double=0,vest=false,walk=-1,sweep=-1,caught=-1,modalAction=null,modalOther=null,volume=0.5,ctx,masterGain,musicTimer=null,high=0,difficulty='normal',pausedAt=0,stats={swept:0,completed:0};
try{high=Number(localStorage.getItem('park-invaders-high')||0);const v=localStorage.getItem('park-invaders-sound');if(v!==null)volume=v==='off'?0:0.5;else if(localStorage.getItem('park-invaders-volume')==='0')volume=0}catch{}
try{const rows=JSON.parse(localStorage.getItem('park-invaders-scores-v1')||'[]');if(Array.isArray(rows))scoreTable=rows.filter(r=>r&&/^[A-Z0-9]{3}$/.test(r.name)&&Number.isFinite(r.score)&&r.score>=0).sort((a,b)=>b.score-a.score).slice(0,10)}catch{}
const tiles=[];for(let i=0;i<PI.SIZE;i++){const b=document.createElement('button');b.className='tile';b.type='button';b.dataset.cell=i;b.innerHTML='<span class="spritebar"></span><span class="label"></span><span class="power"></span><span class="fx"></span>';$('board').append(b);tiles.push(b)}
function say(s){$('message').textContent=s}
function audio(gesture=false){
 if(volume<=0)return;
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
function show(title,desc,primary,action,secondary,other,portrait=-1){$('power-guide').hidden=true;$('score-entry').hidden=true;$('score-list').hidden=true;$('modal-primary').disabled=false;$('modal-title').textContent=title;$('modal-text').textContent=desc;$('modal-primary').textContent=primary;modalAction=action;$('modal-secondary').hidden=!secondary;$('modal-secondary').textContent=secondary||'';modalOther=other;$('portrait').hidden=portrait<0;if(portrait>=0)$('portrait').style.backgroundPosition=(portrait*100/3)+'% 50%';$('modal').hidden=false}
function hide(){$('modal').hidden=true}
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
 scoreRecorded=true;highScore();
 const result=()=>{show(title,desc,primary,action,'MAIN MENU',setup);renderScores();$('score-list').hidden=false};
 if(scoreTable.length>=10&&score<=scoreTable[scoreTable.length-1].score){result();return}
 show('HIGH SCORE!',desc+'\nEnter your three-character name to record your score.','OK',()=>{
  const name=normalizeInitials();if(name.length!==3)return;
  scoreFinish={name,score};scoreTable.push(scoreFinish);scoreTable.sort((a,b)=>b.score-a.score);scoreTable=scoreTable.slice(0,10);
  try{localStorage.setItem('park-invaders-scores-v1',JSON.stringify(scoreTable))}catch{desc+='\nScore saved for this session only.'}
  result();
 });
 $('score-initials').value='';$('score-entry').hidden=false;normalizeInitials();
}
function highScore(){if(score>high){high=score;try{localStorage.setItem('park-invaders-high',String(high))}catch{}}$('high').textContent='PERSONAL BEST · '+high.toLocaleString()}
function theme(park){document.body.dataset.park=Object.hasOwn(PI.PARKS,park)?park:'random'}
function availability(){theme($('park').value);if(!data)return;const n=PI.eligible(data,$('park').value).length;$('start').disabled=n<settings.rounds;$('availability').textContent=n<settings.rounds?'Not enough active boards ('+n+'/'+settings.rounds+'). Choose another park.':n+' boards available · '+settings.rounds+' rounds'}
async function init(){try{const [a,b]=await Promise.all([fetch('data/boards.json',{cache:'no-store'}),fetch('data/settings.json',{cache:'no-store'})]);if(!a.ok||!b.ok)throw Error('Content file unavailable');data=await a.json();settings=await b.json();const v=PI.validate(data);if(v.errors.length)throw Error(v.errors[0]);$('park').append(new Option('Random parks','random'));for(const p of [...new Set(data.boards.map(b=>b.park))])$('park').append(new Option(PI.PARKS[p]||p,p));availability();highScore()}catch(e){$('availability').textContent='Could not load game content: '+e.message}}
function setup(){state='setup';stop();clearTimeout(deathTimer);hide();$('setup').hidden=false;$('play').hidden=true;highScore();availability()}
function newGame(){if(volume>0)audio();difficulty=$('difficulty').value;rounds=PI.shuffle(PI.eligible(data,$('park').value)).slice(0,settings.rounds);if(rounds.length<settings.rounds)return;score=0;warning=0;incidents=0;index=0;scoreRecorded=false;scoreFinish=null;stats={swept:0,completed:0};$('setup').hidden=true;$('play').hidden=false;newRound()}
function newRound(){theme(rounds[index].park);board=PI.tiles(rounds[index]);player=0;enemies=[];roundWarnings=incidents;power=null;freeze=double=0;vest=false;caught=walk=sweep=-1;state='intro';stop();draw();show('ASSIGNMENT '+(index+1),rounds[index].assignment+'\n'+(index===0?'Beware Gizmo, the green builder.':index<4?'A new Gremlin is joining the night shift: '+gremlins[index][0]+'. '+gremlins[index][1]:'The Gremlins are getting faster.'),'CLOCK IN',()=>{hide();spawn(true);startRun()},null,null,index<4?index:-1)}
function entry(){if(enemies.length>=Math.min(index+1,4))return;let occupied=new Set(enemies.map(e=>e.pos));let options=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>!occupied.has(i)&&PI.distance(i,player)>=3);if(!options.length)return;options.sort((a,b)=>PI.distance(b,player)-PI.distance(a,player));let id=enemies.length;enemies.push({id,pos:options[0],prev:-1});fx('entry');say(gremlins[id][0]+' has entered the park!')}
function spawn(first=false){player=0;enemies=[];const now=Date.now();grace=now+settings.respawnProtectionMs;nextEntry=now+settings.entryDelayMs;nextEnemy=now+1000;nextPower=now+settings.powerupIntervalMs;entry();if(!first&&power?.pos===0)power=null}
function startRun(){state='playing';clearInterval(loop);loop=setInterval(tick,100);updateMusic();draw()}
function remaining(){return board.filter(t=>t.unauthorized&&!t.cleared).length}
function draw(){
 $('score').textContent=score.toLocaleString();$('round').textContent=(index+1)+'/'+settings.rounds;$('warnings').textContent='▮ '.repeat(warning)+'▯ '.repeat(3-warning);$('zone').textContent=(PI.PARKS[rounds[index].park]||rounds[index].park).toUpperCase();$('assignment').textContent=rounds[index].assignment;$('remaining').textContent=remaining()+' UNAUTHORIZED ITEMS REMAIN';
 const now=Date.now();drawEffects();
 tiles.forEach((el,i)=>{const t=board[i],p=i===player,es=enemies.filter(e=>e.pos===i);el.className='tile'+(t.cleared?' cleared':'')+(PI.adjacent(player,i)?' near':'')+(p?' hero':'')+(es.length?' enemy':'')+(p||es.length?' occupied':'')+(p&&now<grace?' protected':'')+(caught===i?' caught':'')+(power?.pos===i?' has-power':'')+(p&&vest?' vest-active':'');el.querySelector('.label').textContent=t.cleared?'':t.name;
 let sprites=(p?'<span class="sprite waldo '+(sweep===i?'sweeping':walk===i?'walk':'')+'"></span>':'')+es.map(e=>'<span class="sprite gremlin g'+e.id+'"></span>').join('');const s=el.querySelector('.spritebar');if(s.innerHTML!==sprites)s.innerHTML=sprites;
 const pickup=power?.pos===i?power.type:null,marker=el.querySelector('.power');const icon=pickup?powerIcon(pickup):'';if(marker.innerHTML!==icon)marker.innerHTML=icon;marker.hidden=!pickup;el.setAttribute('aria-label',(t.cleared?'Empty':t.name)+(p?', Waldo':'')+(p&&vest?', protected by Safety Vest':'')+(es.length?', Gremlin':'')+(pickup?', '+powerNames[pickup]+': '+powerDescription(pickup):''));
 });
 $('sweep').disabled=state!=='playing';$('pause').disabled=!['playing','paused'].includes(state);
}
function tick(){if(state!=='playing')return;const now=Date.now();
if(now>=nextEntry){entry();nextEntry=now+settings.entryDelayMs;draw()}
if(now>=nextPower){if(!power){let choices=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>i!==player&&!enemies.some(e=>e.pos===i));if(choices.length){let keys=Object.keys(powerNames).filter(k=>k!=='appeal'||warning>0);power={pos:PI.shuffle(choices)[0],type:PI.shuffle(keys)[0]};say(powerNames[power.type]+' appeared! Move onto its icon.')}}nextPower=now+settings.powerupIntervalMs;draw()}
if(now>=nextEnemy){nextEnemy=now+Math.max(settings.minimumInterval,settings.enemyInterval[difficulty]-index*settings.speedIncreasePerRound);if(freeze<=now)moveEnemies();draw()}
drawEffects();
}
function ability(e){if(Math.random()>settings.abilityFrequency[difficulty])return;
if(e.id===0&&index+1>=settings.abilityUnlockRound.gizmo){const options=board.map((t,i)=>t.unauthorized&&t.cleared&&i!==player?i:-1).filter(i=>i>=0);if(options.length){board[PI.shuffle(options)[0]].cleared=false;say('Gizmo rebuilt an unauthorized item!')}}
if(e.id===2&&index+1>=settings.abilityUnlockRound.glitch){const options=board.map((t,i)=>!t.cleared&&i!==player?i:-1).filter(i=>i>=0);if(options.length>1){let [a,b]=PI.shuffle(options);[board[a],board[b]]=[board[b],board[a]];say('Glitch scrambled two items!')}}
}
function moveEnemies(){for(const e of enemies){let options=Array.from({length:PI.SIZE},(_,i)=>i).filter(i=>PI.adjacent(e.pos,i)&&!enemies.some(o=>o!==e&&o.pos===i)&&!(Date.now()<grace&&i===player));if(!options.length)continue;let f=options.filter(i=>i!==e.prev);if(f.length)options=f;let chase=e.id===3?.9:e.id===1?.05:e.id===0?.24:.4;let next=Math.random()<chase?options.sort((a,b)=>PI.distance(a,player)-PI.distance(b,player))[0]:PI.shuffle(options)[0];e.prev=e.pos;e.pos=next;if(collide())return;ability(e)}}
function collide(){if(state!=='playing'||Date.now()<grace||!enemies.some(e=>e.pos===player))return false;if(vest){vest=false;grace=Date.now()+1800;say('Safety Vest saved Waldo!');return false}state='eaten';stop();caught=player;fx('eat');say('CRUNCH! A Gremlin caught Waldo.');draw();deathTimer=setTimeout(()=>{caught=-1;reprimand('Incident report filed. Gremlin collision.');},800);return true}
function reprimand(msg){state='reprimand';stop();warning++;incidents++;draw();if(warning>=3){finishGame("YOU’RE FIRED!",msg+'\nFinal score: '+score.toLocaleString()+' · Rounds cleared: '+stats.completed,'REQUEST REINSTATEMENT',newGame)}else{fx('bad');show('REPRIMAND '+warning+'/3',msg,'BACK TO WORK',()=>{hide();spawn();startRun()})}}
function move(i){if(state!=='playing'||!PI.adjacent(player,i))return;if(Date.now()<grace&&enemies.some(e=>e.pos===i))return;player=i;walk=i;fx('move');if(collide())return;collect();draw();setTimeout(()=>{if(walk===i){walk=-1;if(state==='playing')draw()}},280)}
function collect(){if(power?.pos!==player)return;let type=power.type;power=null;fx('power');say(powerNames[type]+'! '+powerDescription(type));const now=Date.now();if(type==='coffee')freeze=now+settings.powerupDurationMs.coffee;if(type==='double')double=now+settings.powerupDurationMs.double;if(type==='vest')vest=true;if(type==='appeal')warning=Math.max(0,warning-1);if(type==='super'){let count=0;for(let i=0;i<PI.SIZE;i++)if(PI.adjacent(player,i)&&board[i].unauthorized&&!board[i].cleared){clearItem(i);count++}say('Super Broom! '+(count?count+' neighboring '+(count===1?'item':'items')+' cleared.':'No unauthorized neighbors to clear.'));checkRound()}}
function clearItem(i){const t=board[i];t.cleared=true;if(t.scored)return 0;t.scored=true;stats.swept++;const award=settings.scoring.sweep*(Date.now()<double?2:1);score+=award;return award}
function doSweep(){if(state!=='playing')return;const t=board[player];if(t.cleared){say('Nothing to sweep here.');return}if(!t.unauthorized){reprimand('That was supposed to be there, Waldo!');return}let i=player;sweep=i;const award=clearItem(i);fx('sweep');say(award?'Cleaned up! +'+award:'Rebuilt item cleaned up!');draw();tiles[i].querySelector('.fx').innerHTML='<span class="dust">✦</span>';setTimeout(()=>{sweep=-1;tiles[i].querySelector('.fx').innerHTML='';if(state==='playing')draw()},300);checkRound()}
function checkRound(){if(remaining()>0)return;state='clear';stop();stats.completed++;score+=settings.scoring.round+(incidents===roundWarnings?settings.scoring.perfect:0);const final=index===rounds.length-1;if(final)score+=settings.scoring.victory;draw();fx('clear');highScore();if(final)finishGame('EMPLOYEE OF THE MONTH!','The park is ready for opening. Final score: '+score.toLocaleString(),'PLAY AGAIN',newGame);else show('AREA CLEAN!','Assignment complete! Score: '+score.toLocaleString(),'NEXT ASSIGNMENT',()=>{index++;hide();newRound()},'MAIN MENU',setup)}
function updateSound(){const enabled=volume>0;$('sound-toggle').setAttribute('aria-checked',String(enabled));$('sound-state').textContent=enabled?'ON':'OFF';if(masterGain)masterGain.gain.value=volume;}
function pause(){if(state!=='playing')return;state='paused';pausedAt=Date.now();stop();draw();show('ON BREAK','Take your time. The Gremlins are frozen.','RESUME',()=>{let dt=Date.now()-pausedAt;grace+=dt;nextEntry+=dt;nextEnemy+=dt;nextPower+=dt;if(freeze>pausedAt)freeze+=dt;if(double>pausedAt)double+=dt;hide();startRun()},'MAIN MENU',setup)}
$('board').addEventListener('pointerdown',e=>{if(state!=='playing'||!e.isPrimary||e.button!==0)return;const b=e.target.closest('[data-cell]');if(!b)return;gesture={x:e.clientX,y:e.clientY,id:e.pointerId,i:Number(b.dataset.cell)};$('board').setPointerCapture?.(e.pointerId)});
$('board').addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture;gesture=null;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.max(Math.abs(dx),Math.abs(dy))>20)move(player+(Math.abs(dx)>Math.abs(dy)?(dx>0?1:-1):(dy>0?4:-4)));else move(g.i)});$('board').addEventListener('pointercancel',()=>gesture=null);$('board').addEventListener('click',e=>{if(e.detail===0&&e.target.closest('[data-cell]'))move(Number(e.target.closest('[data-cell]').dataset.cell))});
document.addEventListener('keydown',e=>{if(e.target?.id==='score-initials')return;if(e.target?.id==='sound-toggle'&&(e.code==='Space'||e.key==='Enter'))return;const n={ArrowUp:-4,ArrowDown:4,ArrowLeft:-1,ArrowRight:1}[e.key];if(n!==undefined&&state==='playing'){e.preventDefault();move(player+n)}else if(e.code==='Space'&&state==='playing'){e.preventDefault();doSweep()}else if(e.key==='Escape'&&state==='playing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause();else if(!document.hidden&&state==='playing')audio()});
// Trusted gestures can unlock an interrupted iOS context even if a background resume failed.
const recoverOnGesture=()=>{if(volume>0&&state!=='setup')audio(true)};
document.addEventListener('pointerup',recoverOnGesture,true);
document.addEventListener('touchend',recoverOnGesture,{capture:true,passive:true});
document.addEventListener('click',recoverOnGesture,true);
document.addEventListener('keydown',recoverOnGesture,true);
window.addEventListener('pageshow',()=>{if(state==='playing')audio()});
$('score-initials').addEventListener('input',normalizeInitials);
$('score-initials').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(normalizeInitials().length===3)modalAction?.()}});
$('best-scores').onclick=showScores;
$('park').onchange=availability;$('start').onclick=newGame;$('sweep').onclick=doSweep;$('pause').onclick=pause;$('restart').onclick=()=>{if(state==='playing')pause();show('RESTART SHIFT?','This will reset your current game.','RESTART',newGame,'MAIN MENU',setup)};$('sound-toggle').onclick=()=>{volume=volume>0?0:0.5;if(volume>0)audio(true);updateSound();updateMusic();try{localStorage.setItem('park-invaders-sound',volume>0?'on':'off')}catch{}};updateSound();$('modal-primary').onclick=()=>modalAction?.();$('modal-secondary').onclick=()=>modalOther?.();$('help').onclick=showHelp;
init();
})();
