'use strict';
(() => {
  const get = id => document.getElementById(id);
  const localDesk = ['localhost', '127.0.0.1'].includes(location.hostname);
  get('composer-menu').hidden = !localDesk;
  const work = get('work');
  const dialog = get('dialog');
  const sound = new RehearsalSound();
  const playable = ['record','lesson','band'];
  const slots = ['first', 'second'];
  const key = 'ensemble-timing-v1';
  const defaults = {completed:[], notes:{}, volume:.78, speed:1};
  let prefs = {...defaults};
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && typeof saved === 'object') {
      for (const id of Array.isArray(saved.completed) ? saved.completed : []) {
        const model = id===DOG_JAM_LONG_REEL?.id ? recordingTape(DOG_JAM_LONG_REEL) : Ensemble.tapes.find(t=>t.id===id);
        const item = saved.notes?.[id];
        if (model && Ensemble.validSleeve(model,item) && !prefs.completed.includes(id)) {
          prefs.completed.push(id);
          prefs.notes[id]=item;
        }
      }
    }
    const settings = saved || JSON.parse(localStorage.getItem('ensemble-rehearsal-v1'));
    prefs.volume = Number.isFinite(settings?.volume) ? Math.max(0, Math.min(1, settings.volume)) : .78;
    prefs.speed = settings?.speed === .8 ? .8 : 1;
  } catch (_) { /* Browser storage is optional. */ }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(prefs)); }
    catch (_) { get('saved').textContent = 'This session only'; }
  }
  sound.volume(prefs.volume);

  const query = new URLSearchParams(location.search);
  let tape = Ensemble.tapes.find(t=>t.id===query.get('tape')) || Ensemble.tapes[0];
  let stage = tape.id==='A' && query.get('listen') === 'timing' ? 'lesson' : 'intro';
  if((query.get('listen')==='two-bars' || query.get('tape')==='C') && DOG_JAM_LONG_REEL){
    tape=recordingTape(DOG_JAM_LONG_REEL);
    stage='trial';
  }
  function requiredTape(id) {
    const route=['A','B',DOG_JAM_LONG_REEL?.id];
    return route.slice(0,Math.max(0,route.indexOf(id))).find(prior=>!prefs.notes[prior]);
  }
  const prerequisite=requiredTape(tape.id);
  if(prerequisite){
    tape=Ensemble.tapes.find(t=>t.id===prerequisite);
    stage='intro';
  }
  let session = newSession();
  function newSession() {
    return {lesson:Ensemble.makeBars(tape,'listen'),result:null};
  }
  let demonstrations = (prefs.notes[tape.id]?.demonstrations || []).slice();
  let words = (prefs.notes[tape.id]?.words || []).slice();
  let advice = prefs.notes[tape.id]?.advice || '';
  let noteFeedback = '';
  let run = null;
  let paused = null;
  let loading = 0;
  let manualStrike = -10;
  let lastDrawing = '';
  const stageProgress = {};

  function partNames() { return ['Drum','Bass']; }
  function partSounds() { return ['thump','pluck','ring']; }
  const band = get('band');
  const dogs = [
    {left:0, width:283, cels:[0,2,3]},
    {left:283, width:235, cels:[0,5,6]},
    {left:518, width:246, cels:[0,7,8]}
  ];
  const ctx = band.getContext('2d');
  const players = get('rehearsal-sheet');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function say(message) { get('status').textContent = message; }
  function button(action, text, primary=false, attr='') {
    return '<button type="button" class="btn' + (primary ? ' primary' : '') + '" data-action="' + action + '" ' + attr + '>' + text + '</button>';
  }
  function strikeButton() {
    return '<button type="button" class="btn strike" data-action="strike" aria-label="Strike the triangle">△ Strike <kbd>Space</kbd></button>';
  }
  function beats() {
    const partners=tape.recording?.width===5 ? [...partNames(),...partNames()] : partNames();
    const names=[...partners,'Triangle'];
    const sounds=partSounds();
    return '<div class="beats" aria-label="'+names.join(', ')+'">'+names.map((name,i)=>
      '<div class="beat-pair"><strong>'+name+'</strong>'+[1,2].map(n=>'<span class="beat">'+n+'<small>'+(i===names.length-1?'ring':sounds[i%2])+'</small></span>').join('')+'</div>').join('')+'</div>';
  }
  function slotSelect(attr, value, choices=['first click','second click']) {
    return '<select ' + attr + '><option value="">Choose…</option>' + choices.map((name, i) =>
      '<option value="' + i + '"' + (value === i ? ' selected' : '') + '>' + name + '</option>').join('') + '</select>';
  }
  function spoken(who,text){return '<p class="blurb"><strong>'+who+'</strong> '+text+'</p>';}
  function deskTape(){return tape.recording && !isFeatured();}
  function listenLabel(replay=false){return deskTape()?(replay?'Hear the recording again':'Listen to the recording'):(replay?'Hear Pip again':'Listen to Pip');}
  function page(speaker, heading, body, controls) {
    work.innerHTML = '<p class="speaker">'+speaker+'</p><h2>'+heading+'</h2>'+body+
      '<div class="actions">'+controls+'</div>';
  }
  function line(copy) { return '<p class="blurb">'+copy+'</p>'; }
  function pairText(row) {
    const [first,second]=partNames();
    if(row.history?.length===4) return row.history.map((bit,i)=>(i%2?second:first)+' on '+(bit+1)).join(', ')+'.';
    return first+' on '+(row.drum+1)+', '+second.toLowerCase()+' on '+(row.bass+1)+'.';
  }
  function sourceTapeName(){ return deskTape() ? 'this reel' : 'Tape '+(isFeatured() ? 'C' : tape.id); }
  function sourceTitle(name){ return 'How QDrive sets '+name; }
  function render() {
    get('source-tape-name').textContent=sourceTapeName();
    const instruments=partNames(), sounds=partSounds();
    band.setAttribute('aria-label','A long dog plays the '+instruments[0].toLowerCase()+' with its tail, a floppy-eared dog licks the bass strings, and the triangle player holds the beater in its teeth.');
    document.querySelectorAll('.labels span').forEach((el,i)=>{if(i<2) el.textContent=instruments[i].toLowerCase();});
    get('tape-name').textContent = tape.recording ? tape.title : ('Tape '+tape.id)+' · '+tape.title;
    const pages = {intro:'The audition',past:'The audition',missing:'The missing part',sheets:'The two parts',trial:'The two-bar tape',lesson:'Pip’s recording',listening:'Pip’s recording',ready:'Your turn',notes:'The tape sleeve',done:'The tape sleeve'};
    if(stage!=='recap') band.classList.remove('encore');
    get('paper-tag').textContent = pages[stage] || (stage==='recap'?'End of side':'Band rehearsal');
    get('index-mark').textContent = tape.recording ? (tape.recording.id===DOG_JAM_LONG_REEL?.id?'Tape C':'Recorded reel') : 'Tape '+tape.id;
    get('saved').textContent = prefs.completed.length ? prefs.completed.length+' filed' : '';
    if(stage==='trial'){
      page("Bassist","“From the top, this time.”",
        line("I had asked whether we could start where Pip came in. The bassist kept the rewind button down. The drummer tucked his tail under his chair and waited."),
        button('sheets','Unfold the parts',true));
    } else if (stage==='listening' || stage==='performance') renderPerformance(stage==='listening');
    else if(stage==='ready') renderHandoff();
    else if(stage==='recap') renderRecap();
    else if (stage==='intro') {
      const savedButton=prefs.notes[tape.id]?button('read-note','Read your sleeve note'):'';
      switch(tape.id){
      case 'A': page("Bassist","“You’re here about the triangle?”",
        line("I had answered a notice in the butcher’s window. There were two dogs and three chairs. On the empty chair lay a triangle and a tobacco tin marked PIP. I sat on the floor."),
        button('meet-drummer','“Are we waiting for Pip?”',true)+savedButton); break;
      case 'B': page("Bassist","“Try this one.”",
        line("She took out Thursday’s tape. I got up to fetch Thursday’s sheets.")+
        spoken("Bassist","“Where are you going?”")+
        line("She put Monday’s sheets back on my stand."),
        button('sheets','Take the two sheets',true)+savedButton); break;
      }
    } else if(stage==='past'){
      page("Drummer","“He died in March.”",
        line("I stayed where I was.")+
        spoken("Bassist","“You can have the chair.”")+
        spoken("Drummer","“We’ve had six dogs in since. The last one watched my tail the whole time. I liked him.”")+
        spoken("Bassist","“He asked me to move.”")+
        spoken("Drummer","“He couldn’t see.”")+
        line("The bassist pushed the triangle towards me. The tin stayed on the chair."),
        button('missing','“I’ll need his part.”',true)+button('intro','Back'));
    } else if(stage==='missing'){
      page("Bassist","“There isn’t one.”",
        line("The drummer pushed the tin towards me. The bassist drew it back, opened it and passed me two folded sheets. I turned them over. The backs were blank.")+
        spoken("Drummer","“He said he’d write it down.”")+
        spoken("Bassist","“He said he’d try.”")+
        line("She put the lid back on and set the tin beside the tape machine.")+
        spoken("Bassist","“These are ours. We’ve got him on tape. When you can play it, leave a note on the sleeve. I’d like a Sunday off.”"),
        button('sheets','Unfold the parts',true)+button('meet-drummer','Back'));
    } else if (stage==='sheets') {
      const twice=tape.recording?.width===5;
      const triangle=deskTape()?'the recorded triangle':'Pip’s triangle';
      page(deskTape()?'Recording desk':'Bassist',deskTape()?'The recorded parts':twice?'“We go round twice.”':'“Keep them together.”',
        (!twice && !deskTape()?line('I laid the sheets side by side. The drummer kept a paw on the corner of his.'):'')+
        line(twice?'Listen for <b>drum, bass, drum, bass, then '+triangle+'</b>. Each instrument gets two clicks every time it comes round. The triangle rings once, after both passages.':'Each instrument gets two steady clicks: <b>one, two</b>.')+
        (twice?'':line('The '+instruments[0].toLowerCase()+' plays once in its two clicks. Then the '+instruments[1].toLowerCase()+' gets two clicks and plays once. Then '+(deskTape()?'the recorded triangle gets two clicks.':'Pip gets two clicks for his triangle.')))+
        line('A dot on a sheet means no note on that click. Follow the same row on both sheets, then listen for the ring. You don’t play during this recording.')+partSheets(session.lesson),
        button('listen',listenLabel(),true)+(tape.recording ? (isFeatured()?button('trial','Back'):'') : button(tape.id==='A'?'missing':'intro','Back')));
    } else if (stage==='lesson') renderLesson();
    else if (stage==='notes') renderNotes();
    else if(isFeatured()){
      page('Drummer','“You’ve got the chair.”',
        localDesk ? line('I filed the sleeve. The bassist took a fresh tape out of its wrapper.')+
        spoken('Bassist','“Make one with us? You tell us what to play. We’ll see where you come in.”') : line('I filed the sleeve and sat down.'),
        (localDesk ? button('compose','Make a tape with the band',true) : '')+button('read-note','Read your note')+button('tape-box','Open the tape box'));
    } else {
      page('Bassist','“In with the tape.”',line('The bassist held the sleeve open.')+line('Your entrances and your instructions are filed with '+(isFeatured()?'Tape C':'Tape '+tape.id)+'.'),
        (onwardButton() || button('tape-box','Open the tape box',true))+
        button('read-note','Read your note')+button('ready','Play a new take'));
    }
    transport();
  }
  function nextTape() {
    const route=Ensemble.auditionRoute, index=route.indexOf(tape.id);
    return index>=0 ? route[index+1] : null;
  }
  function onwardButton() {
    const next=nextTape();
    if(next) return button('next-tape','Turn over to tape '+next,true);
    if(tape.id==='B' && DOG_JAM_LONG_REEL) return button('long-trial','Turn over to tape C',true);
    return '';
  }
  function renderPerformance(listening) {
    work.innerHTML='<div class="jam-head"><p class="speaker" id="play-role">'+(listening?'On tape':'Your take')+'</p><span class="call-count" id="call-count"></span></div><h2 id="jam-cue">'+(listening?(deskTape()?'Listen to the recorded triangle.':'Pip has the triangle.'):'Listen to the band.')+'</h2>'+beats()+
      (listening?line('Listen for which of its two clicks the triangle takes. You’ll play after the recording.'):'<div class="actions">'+strikeButton()+'<span id="feedback" role="status"></span></div>');
  }
  function partSheets(rows) {
    const twoBars=tape.recording?.width===5;
    const sheets=partNames().map((name,player)=>{
      const sound=partSounds()[player];
      const head='<th>Click 1</th><th>Click 2</th>';
      const bars=twoBars?'<tr><th></th><th colspan="2">Bar 1</th><th colspan="2">Bar 2</th></tr>':'';
      const body=rows.map((r,i)=>{
        const events=r.history || [r.drum,r.bass];
        const clicks=events.filter((_,j)=>j%2===player).map(bit=>
          '<td>'+(bit===0?sound:'·')+'</td><td>'+(bit===1?sound:'·')+'</td>').join('');
        return '<tr><th scope="row">'+(i+1)+'</th>'+clicks+'</tr>';
      }).join('');
      return '<section class="part-sheet"><h3>'+name+' part</h3><table><thead>'+bars+'<tr><th>Turn</th>'+head+(twoBars?head:'')+'</tr></thead><tbody>'+body+'</tbody></table></section>';
    });
    return '<div class="part-sheets">'+sheets.join('')+'</div>';
  }
  function isFeatured(){ return tape.id===DOG_JAM_LONG_REEL?.id; }
  function hasSleeve(){ return !tape.recording || isFeatured(); }
  function renderHandoff(){
    const [first,second]=partNames().map(n=>n.toLowerCase());
    const twoBars=tape.recording?.width===5;
    session.take ??= freshTake();
    const again=session.hasPlayed;
    const parts=twoBars?'drum, bass, drum, bass':first+', then '+second;
    const instruction=deskTape()?'Choose an entrance based on what you heard in the recording.':'Ring where you think Pip would ring.';
    page(again?'Your take':deskTape()?'Recording desk':'Drummer',again?'The parts for this take':deskTape()?'Ready to play?':'“Shall I count you in?”',
      (!again && !deskTape()?(twoBars?line('The beater lay beside the sheets. I kept a paw on it while I read.'):
        line('The drummer nudged the chair towards me with a hind foot. I took the beater in my teeth. He was still waiting. I put it down again.')):'')+
      (!again?line('These are the parts for this take, in playing order. You’ll hear '+parts+'. On your two clicks, press <b>Space</b> or tap <b>Strike</b> once. '+instruction)+
        (isFeatured()?line('Some turns leave room for either entrance.'):''):'')+
      partSheets(session.take),button('start-take','Count me in',true)+button('sheets',listenLabel(true)));

  }
  function renderRecap() {
    const {perfect,hits,total,last}=session.result;
    band.classList.toggle('encore',perfect);
    let controls=hasSleeve()?button('go-notes','Fill out the tape sleeve',true):'';
    controls+=button('ready','Play another take',!hasSleeve())+button('sheets',listenLabel(true));
    if(!hasSleeve()) controls+=button('compose','Back to the recording desk');
    let remark='The drummer rested his chin on the drum. “Shall we go round again?”';
    if(perfect) remark='The drummer got up and stretched. The bassist took her paw off the rewind button.';
    else if(hits===total-1 && !last) remark='“You had us until that last one.” She reached for the tape.';
    else if(hits===1 && last) remark='“There you are. I could’ve used you a little earlier.”';
    page(perfect?'Band':hits===total-1 && !last?'Bassist': 'Drummer',perfect?'“Hurrah!”':'The reels run out.',line(remark),controls);
  }
  function listenToPip() {
    stage='listening';render();
    begin('lesson',session.lesson);
  }
  function freshTake() {
    let live=Ensemble.makeBars(tape,'fresh');
    return live;
  }
  function playTake() {
    const live=session.take;
    if(!live) return go('ready');
    session.hasPlayed=true;
    session.take=null;
    session.result=null;
    stage='performance';render();
    begin('band',live);
  }
  function renderLesson(){page('At the deck','First, listen to Pip.',line('You’ll hear drum, then bass, then Pip’s triangle. Each gets two clicks. Listen for which click Pip takes. You’ll play after the tape stops.'),button('sheets','Unfold the parts',true));}
  function renderNotes() {
    const clips = Ensemble.examples(tape);
    work.innerHTML = '<p class="speaker">Inside the tape case</p><h2>Leave a note for the next player.</h2><p class="blurb"><strong>Bassist</strong> “There’s room on the sleeve.”</p><p class="blurb">She flattened it under a paw and waited.</p><p class="blurb">Show where you’d come in. Play an entrance with Space, or choose it from the list. Then finish the sentences. Complete the sleeve to move on.</p><div class="note-grid"><section><h3>Show it</h3>' +
      clips.map((r,i) => '<div class="clip"><strong>'+pairText(r)+'</strong>' +
        button('record','▶ Play &amp; tap',false,'data-i="' + i + '"') +
        slotSelect('aria-label="Demonstration for call ' + (i+1) + '" data-demo="' + i + '"',demonstrations[i]) +
        button('hear-demo','Hear my entrance',false,'data-i="' + i + '" ' + (demonstrations[i] == null ? 'disabled' : '')) + '</div>').join('') +
      (run?.kind === 'record' || paused?.kind === 'record' ? beats() + strikeButton() : '') +
      '</section><section><h3>Say it</h3>' + Ensemble.prompts(tape).map((q,i) => '<label class="sentence">' + q.label + ' ' +
        slotSelect('data-word="' + i + '"',words[i],q.choices) + '.</label>').join('') +
      '</section></div><details><summary>Read the two parts again</summary>'+partSheets(session.lesson)+'</details><div class="actions">' + button('file-note','File the rehearsal note',true) + button('study','Hear the old player again') + '</div><p id="note-feedback" class="report" aria-live="polite">' + noteFeedback + '</p>';
    if (get('advice')) get('advice').value = advice;
  }

  function clearTransport() {
    loading++;
    run = null; paused = null; manualStrike = -10;
    if (sound.ctx) sound.newBus();
    transport();
  }
  function transport() {
    const current = run || paused;
    document.body.dataset.playing = !!run;
    get('pause').hidden = !current || !playable.includes(current.kind);
    get('pause').textContent = paused ? '▶' : 'Ⅱ';
    get('pause').setAttribute('aria-label', paused ? 'Resume playback' : 'Pause playback');
    get('deck-state').textContent = paused ? 'PAUSED' : run ? 'PLAY' : 'STOP';
    if (!current) get('track-fill').style.width = '0';
  }
  function selectTape(i) {
    if(!Ensemble.tapes[i] || requiredTape(Ensemble.tapes[i].id)){openDialog('tapes');return;}
    clearTransport();
    stageProgress[tape.id] = {session, demonstrations, words, advice};
    tape = Ensemble.tapes[i];
    const prev = stageProgress[tape.id];
    session = prev?.session || newSession();
    demonstrations = prev?.demonstrations || (prefs.notes[tape.id]?.demonstrations || []).slice();
    words = prev?.words || (prefs.notes[tape.id]?.words || []).slice();
    const savedAdvice = prev?.advice ?? prefs.notes[tape.id]?.advice;
    advice = typeof savedAdvice === 'string' ? savedAdvice : '';
    stage = 'intro';
    noteFeedback = '';
    say('Tape ' + tape.id + ' is in the deck.');
    render();
  }
  function go(s) {
    clearTransport();
    stage = s;
    noteFeedback = '';
    render();
    say(s === 'notes' ? 'The band is ready for your note.' : 'Ready.');
  }
  async function begin(kind, rows, options={}) {
    clearTransport();
    const request = loading;
    try { await sound.unlock(); }
    catch (error) {
      if (request === loading){
        if(kind==='lesson' || kind==='band') go('ready');
        say(error.message);
      }
      return;
    }
    if (request !== loading || (['sound','probe'].includes(kind) && !dialog.open)) return;
    const beat = 60 / (tape.bpm * prefs.speed);
    const now = sound.ctx.currentTime;
    const from = options.from || 0;

    const length=2*((rows[0].history?.length || 2)+1);
    const spacing = length * beat;
    const first = now + .10 + 2 * beat;
    const starts = rows.map((_,i) => first + (i-from) * spacing);
    const taps = options.taps || Array(rows.length).fill(null);
    const strikes = options.strikes || Array(rows.length).fill(0);
    const clicks = rows.map((row,i) => Ensemble.playbackClicks(kind,row,options.slots?.[i]));
    run = {kind, rows, taps, strikes, clicks, beat, starts, from, first, options, now, at:from,
      length,end:starts[rows.length-1]+length*beat, previous:''};
    for (let i=from; i<rows.length; i++) {
      const start=starts[i];
      if (i === from) {
        sound.pulse(start - 2*beat);
        sound.pulse(start - beat);
      }
      sound.phrase(clicks[i], start, beat);
    }
    if (stage === kind || kind==='record') render();
    if (kind==='band') work.querySelector('[data-action="strike"]')?.focus({preventScroll:true});
    transport();
    say(kind === 'record' ? 'Two clicks to count in. Tap once in the triangle’s turn.' : 'Two quiet clicks to count in.');
  }
  function togglePause() {
    if (paused) {
      const p = paused;
      begin(p.kind,p.rows,{...p.options,from:p.at,taps:p.taps,strikes:p.strikes});
      return;
    }
    if (!run || !playable.includes(run.kind)) return;
    const p = run;
    const index = locate(p,sound.ctx.currentTime);
    // Resume from the top of the interrupted call. Keep completed takes.
    p.at = Math.max(p.from,index);
    p.taps[p.at] = null;
    p.strikes[p.at] = 0;
    paused = p;
    run = null;
    sound.newBus();
    manualStrike = -10;
    transport(); say('Paused. Resume replays this call from the count in.');
  }
  function locate(r,now) {
    let i=r.from;
    while (i+1<r.rows.length && now>=r.starts[i+1]) i++;
    return i;
  }
  function endRun(r) {
    run = null;
    if(r.kind==='lesson'){
      stage='ready';render();say('The tape has stopped. The drummer waits for you.');
      const heading=work.querySelector('h2');
      heading.tabIndex=-1;heading.focus({preventScroll:true});
    } else if(r.kind==='band'){
      session.result=Ensemble.judgeTake(r.rows,r.taps,r.strikes);
      stage='recap';render();say('End of side.');
    } else if (r.kind === 'record') {
      if (r.taps[0] == null) noteFeedback = 'This turn has no entrance yet. Play it again, or choose an entrance from the list.';
      render(); say('Demonstration finished.');
    } else {
      transport(); say('Playback finished.');
    }
  }
  function strike() {
    const r=run;
    if (!r || !['record','band'].includes(r.kind)) return;
    const now = sound.ctx.currentTime;
    const i = locate(r,now);
    const t = (now-r.starts[i])/r.beat;
    if(r.kind==='band' && (now<r.starts[i] || now>=r.end)) return;
    r.strikes[i]++;
    const slot = Ensemble.triangleSlotAt(t,r.length-2);
    sound.triangle(now+.006);
    manualStrike=now;
    let message;
    if (r.kind==='band' && r.strikes[i]>1) message = 'Two rings. Play once on your turn.';
    else if (slot == null) message = 'That tap fell outside your two clicks.';
    else if (r.taps[i] != null) message = 'One ring per turn. Only your first is recorded.';
    else {
      r.taps[i]=slot;
      const hit=work.querySelectorAll('.beat')[r.length-2+slot];
      if (hit) hit.classList.add('sounded');
      message='You played on your ' + slots[slot] + ' click.';
      if(r.kind==='band') {
        const fits=Ensemble.fits(r.rows[i],slot);
        message=fits?'The drummer nods.':'The band plays on.';
        if(fits && !reduced.matches) band.animate([{transform:'translateY(0)'},{transform:'translateY(-4px)'},{transform:'translateY(0)'}],{duration:210});
      }
      if (r.kind === 'record') {
        demonstrations[r.options.index]=slot;
        noteFeedback=message;
        renderNotes();
      }
    }
    if (r.kind === 'record') get('note-feedback').textContent=message;
    else if (get('feedback')) get('feedback').textContent=message;
  }
  function draw(poses) {
    const sheet=players;
    const sig=tape.id+poses.join(',');
    if (sig === lastDrawing || !sheet.naturalWidth) return;
    lastDrawing=sig;
    const {width,height} = band;
    dogs.forEach(({left,width:partWidth,cels},i) => {
      const cell = cels[poses[i]];
      ctx.drawImage(sheet,(cell%3)*width+left,Math.floor(cell/3)*height,partWidth,height,left,0,partWidth,height);
    });
  }
  function poseAt(delta) {
    if (delta >= 0 && delta < .21) return 2;
    return !reduced.matches && delta >= -.13 && delta < 0 ? 1 : 0;
  }
  function frame() {
    const poses=[0,0,0], r=run;
    if (sound.ctx) {
      const now=sound.ctx.currentTime;
      if (r && now >= r.end) endRun(r);
      else if (r) {
        const i=locate(r,now), time=now-r.starts[i];
        const beatIndex=Ensemble.activeClick(time/r.beat);
        const display=beatIndex<0 ? 'count' : beatIndex>=r.length ? 'next' : String(beatIndex);
        const sig=i+'/'+display;
        if (sig !== r.previous) {
          r.previous=sig; r.at=i;
          const count=get('call-count');
          work.querySelectorAll('.beat').forEach((el,j) => el.classList.toggle('current', j===beatIndex));
          const pip=r.kind==='lesson';
          const names=r.length===10?[...partNames(),...partNames()]:partNames();
          names.push(pip && !deskTape()?'Pip':'Triangle');
          if(count) count.textContent=display==='count'?'One, two…':display==='next'?'':names[Math.floor(beatIndex/2)]+' · '+(beatIndex%2+1);
          const cue=get('jam-cue');
          if(cue && (pip || r.kind==='band')){
            cue.textContent=pip?(deskTape()?'Listen to the recorded triangle.':'Pip has the triangle.'):beatIndex<r.length-2?'Listen to the band.':'Your triangle.';
            if(r.shownRow!==i){
              get('play-role').textContent=(pip?'On tape':'Your take')+' · '+(i+1)+' of '+r.rows.length;
              if(!pip) get('feedback').textContent='';
              r.shownRow=i;
            }
          }
          const markers=work.querySelectorAll('.beat');
          const sounded=[...r.clicks[i]];
          if(r.taps[i]!=null) sounded.push(r.length-2+r.taps[i]);
          markers.forEach((el,j)=>el.classList.toggle('sounded',sounded.includes(j) && beatIndex>=j));
        }
        get('track-fill').style.width = Math.max(0,Math.min(100,100*(now-r.now)/(r.end-r.now)))+'%';
        r.clicks[i].forEach((click,player) => { if (click!=null) poses[player===r.clicks[i].length-1?2:player%2]=Math.max(poses[player===r.clicks[i].length-1?2:player%2],poseAt(time-click*r.beat)); });
      }
      if (now-manualStrike>=0 && now-manualStrike<.22) poses[2]=2;
    }
    draw(poses);
    requestAnimationFrame(frame);
  }
  function fileNote() {
    clearTransport();
    const clips=Ensemble.examples(tape), prompts=Ensemble.prompts(tape);
    const missing=clips.some((_,i)=>demonstrations[i]==null) || prompts.some((_,i)=>words[i]==null);
    if (missing) noteFeedback='There are still empty spaces. Add an entrance for every turn and finish each sentence.';
    else {
      const badClip = clips.findIndex((r,i) => !Ensemble.fits(r,demonstrations[i]));
      const badWord = prompts.findIndex((q,i) => words[i]!==q.answer);
      if (badClip>=0) noteFeedback='Play turn ' + (badClip+1) + ' again. Listen for Pip’s usual entrance, then try yours.';
      else if (badWord>=0) noteFeedback='Your entrances fit. Check sentence ' + (badWord+1) + ' against what you hear on the tape.';
      else {
        if (!prefs.completed.includes(tape.id)) prefs.completed.push(tape.id);
        prefs.notes[tape.id] = {demonstrations:demonstrations.slice(), words:words.slice(), advice};
        save();
        stage='done';
        say('Rehearsal note filed for '+(isFeatured()?'Tape C':'Tape '+tape.id)+'.');
      }
    }
    render();
  }
  function renderProbe() {
    const selected=get('probe-tape').value;
    const config=Ensemble.tapes.find(t=>t.id===selected);
    get('dialog-heading').textContent=sourceTitle('Tape '+selected);
    const bits=Number(get('probe-pair').value);
    const row={basis:config.basis,drum:bits&1,bass:bits>>1};
    const early=100*Ensemble.chance(row.basis,row.drum,row.bass);
    const settings={
      A:'QDrive prepared one circuit from targets on drum–bass and then bass–triangle. Both pair targets asked for agreement in Z. Play tape A by measuring all three bits along X (XXX). The three-part timing pattern shows up in that readout.',
      B:'Same QDrive preparation as A. Keep the drum in X and measure bass and triangle in Y (XYY). You can hear the same two entrances lead to a different third.',
    };
    const accuracy=Ensemble.predictability(config.basis);
    const pct=value=>(100*value).toFixed(1)+'%';
    get('probe-detail').innerHTML='<p>'+settings[selected]+'</p><p class="probe-odds"><strong>Triangle on click 1</strong> '+early.toFixed(1)+'%<br><strong>Triangle on click 2</strong> '+(100-early).toFixed(1)+'%</p>'+
      '<p>'+(config.job?'Moth’s hosted Aer simulator returned 8,192 measurements for this preparation. These percentages use only the measurements with your chosen drum and bass.':
      'Moth prepared the circuit on its hosted Aer simulator. We calculated these measurement probabilities locally from its exported gates.')+'</p>'+
      '<p><b>Can one sheet get you through?</b> A rule using only the current drum click fits at most '+Ensemble.soloFitCount(config.basis,'drum')+' of the four pairs. A rule using only the current bass click fits at most '+Ensemble.soloFitCount(config.basis,'bass')+' out of 4. With both sheets and the learned relationship you can earn all 4.</p>'+
      '<details><summary>Predicting a single recorded ending</summary><p>With all four pairs given equal turns, the best guess based on the drum alone matches a sampled triangle '+pct(accuracy.drum)+' of the time. Bass alone gives '+pct(accuracy.bass)+'. Both together give '+pct(accuracy.both)+'. The audition credits the usual entrance even if that particular ending varies.</p></details>'+
      '<details><summary>All four pairs and job ID</summary><table class="timing-score"><thead><tr><th>Drum</th><th>Bass</th><th>Triangle on 1</th></tr></thead><tbody>'+
      [0,1,2,3].map(n=>'<tr><td>'+((n&1)+1)+'</td><td>'+((n>>1)+1)+'</td><td>'+(100*Ensemble.chance(config.basis,n&1,n>>1)).toFixed(1)+'%</td></tr>').join('')+
      '</tbody></table><p class="receipt">'+(config.job || '5507b4f7-d2a5-4ce2-aac9-33ee662cf273')+'</p></details>';
    return row;
  }
  function recordingTape(recording){
    if(recording.id===DOG_JAM_LONG_REEL?.id) recording=DOG_JAM_LONG_REEL;
    return {id:recording.id,title:DogRack.name(recording),bpm:85,recording};
  }
  function loadRecording(recording){
    modalParked=null;shutDialog();clearTransport();
    stageProgress[tape.id]={session,demonstrations,words,advice};
    tape=recordingTape(recording);
    const prev=stageProgress[tape.id] || prefs.notes[tape.id];
    session=newSession();demonstrations=(prev?.demonstrations || []).slice();words=(prev?.words || []).slice();advice='';noteFeedback='';
  }
  function playRecording(recording,hear){
    if(requiredTape(recording.id)){ openDialog('tapes');return; }
    loadRecording(recording);
    go(hear?'sheets':'ready');
  }
  function tapeLock(id) {
    const prior=requiredTape(id);
    if(!prior) return '';
    if(id===DOG_JAM_LONG_REEL?.id && prior==='A' && !prefs.notes.B) return 'File the sleeves for tapes A and B to unlock this tape.';
    return 'File the sleeve for tape '+prior+' to unlock this tape.';
  }
  function tapeCard(mark,title,copy,action,attr=''){
    return '<button type="button" class="tape-card" data-action="'+action+'" '+attr+'><span class="tape-letter" aria-hidden="true">'+mark+'</span><span><strong>'+title+'</strong><small>'+copy+'</small></span></button>';
  }
  function openDialog(which) {
    if (which==='composer' && !localDesk) return;
    if (run && playable.includes(run.kind)) togglePause();
    else if (!paused) clearTransport();
    const content=get('dialog-content');
    DogRack.close();
    get('dialog-heading').textContent={composer:'Make a tape',tapes:'Tape box',sound:'Sound desk',source:sourceTitle(sourceTapeName()),help:'How to sit in'}[which];
    if(which==='composer'){
      DogRack.desk(content,playRecording);
    } else if(which==='source' && tape.recording){
      content.innerHTML=DogRack.sleeve(tape.recording);
    } else if (which==='tapes') {
      const teaching=Ensemble.auditionRoute.map((id,index)=>{
        const i=Ensemble.tapes.findIndex(t=>t.id===id), t=Ensemble.tapes[i];
        const copy=id==='A'?'Meet the band. They have two sheets of music and a chair to fill.':'Thursday’s rehearsal. Same two sheets, a different triangle part.';
        return tapeCard(index+1,'Tape '+id+' · '+t.title+(prefs.completed.includes(id)?' · filed':''),tapeLock(id) || copy,'choose-tape','data-i="'+i+'" '+(requiredTape(id)?'disabled':''));
      }).join('');
      const longer=DOG_JAM_LONG_REEL ? tapeCard('3',DogRack.name(DOG_JAM_LONG_REEL)+(prefs.notes[DOG_JAM_LONG_REEL.id]?' · filed':''),tapeLock(DOG_JAM_LONG_REEL.id) || 'The dogs go round twice before Pip comes in. Listen from the beginning.','long-trial',requiredTape(DOG_JAM_LONG_REEL.id)?'disabled':'') : '';
      content.innerHTML='<h3>Play with the band</h3><div class="tape-list">'+teaching+longer+'</div>'+(localDesk ? '<h3>Recording desk</h3><div class="tape-list">'+
        tapeCard('●','Make a tape','Set a relationship for the other dogs. Record with Moth’s simulator, or play a saved reel.','compose')+'</div>' : '');
    } else if (which==='sound') {
      content.innerHTML='<label class="field">Tempo <select id="speed"><option value="1">Original</option><option value=".8">Slower rehearsal</option></select></label><label class="field">Volume <input id="volume" type="range" min="0" max="100"></label>'+button('test-sound','▶ Hear the three instruments')+'<p id="sound-msg" class="feedback" role="status"></p>';
      get('speed').value=String(prefs.speed===1?'1':'.8'); get('volume').value=Math.round(prefs.volume*100);
    } else if (which==='source') {
      content.innerHTML='<p>In these jobs we give QDrive targets for how pairs of qubits should behave together. It builds a circuit that approaches them. Reading three bits together gives us odds for eight possible timings. We assign the bits to drum, bass and triangle. For every dog, 0 means the first click and 1 means the second.</p>'+
        '<p>This desk always uses drum and bass so you can compare the timing directly. Keep both fixed and switch from A to B. Listen for the triangle. These are saved setups. You can try each one without submitting a job.</p>'+
        '<label class="field">Setup <select id="probe-tape">'+Ensemble.tapes.filter(t=>t.basis).map(t=>'<option value="'+t.id+'">'+(t.job?'Study · '+t.title:'Tape '+t.id+' · '+t.title)+'</option>').join('')+'</select></label>'+
        '<label class="field">Keep these parts <select id="probe-pair">'+[0,1,2,3].map(n=>'<option value="'+n+'">Drum '+((n&1)+1)+' / Bass '+((n>>1)+1)+'</option>').join('')+'</select></label>'+
        '<div id="probe-detail"></div><div class="actions">'+button('probe','Hear the most likely ending',true)+button('use-setup','Audition with this tape')+'</div>'+
        '<p class="method-foot">In play, the band gives all four pairs equal turns. The teaching clips demonstrate typical endings. In a fresh take the reference ending is drawn from the odds for that pair. The player earns credit for a usual entrance.</p>';
      get('probe-tape').value=tape.basis?tape.id:'A';
      renderProbe();
    } else {
      content.innerHTML='<p>You’re sitting in for Pip, the band’s old triangle player. Listen to a tape of all three dogs. Each dog has two clicks and plays on one of them. On Tape C the drum and bass go round twice before the triangle.</p><p>The tape stops. Hear Pip again if you like. Choose <b>Count me in</b> when you’re ready. During your two clicks, press <b>Space</b> or tap <b>Strike</b> once, where Pip would usually ring. The band carries on if you miss a turn.</p><p>Read both parts before each take. After you play, fill out the sleeve for the next dog. File it to open the next audition tape.</p>';
    }
    if (!dialog.open) dialog.showModal();
  }
  let modalParked = null;
  function shutDialog() { if (dialog.open) dialog.close(); }
  dialog.addEventListener('close',()=>{
    DogRack.close();
    if (run?.kind==='sound' || run?.kind==='probe') clearTransport();
    if (modalParked) { paused=modalParked; modalParked=null; transport(); }
  });
  function handleAction(action,el) {
    const i=Number(el?.dataset.i);
    switch(action) {
      case 'listen': listenToPip(); break;
      case 'ready': go('ready'); break;
      case 'start-take': playTake(); break;
      case 'intro': case 'sheets': case 'trial': case 'lesson': go(action); break;
      case 'meet-drummer': go('past'); break;
      case 'missing': go('missing'); break;
      case 'go-notes': case 'read-note': go('notes'); break;
      case 'strike': strike(); break;
      case 'record': begin('record',[Ensemble.examples(tape)[i]],{index:i}); break;
      case 'hear-demo': begin('mine',[Ensemble.examples(tape)[i]],{slots:[demonstrations[i]]}); break;
      case 'study': begin('study',session.lesson); break;
      case 'file-note': fileNote(); break;
      case 'next-tape': selectTape(Ensemble.tapes.findIndex(t=>t.id===nextTape())); break;
      case 'long-trial': if(DOG_JAM_LONG_REEL && !requiredTape(DOG_JAM_LONG_REEL.id)){loadRecording(DOG_JAM_LONG_REEL);go('trial');} break;
      case 'compose': openDialog('composer'); break;
      case 'tape-box': openDialog('tapes'); break;
      case 'choose-tape': modalParked=null; shutDialog(); selectTape(i); break;
      case 'probe': {
        if (paused) modalParked=paused;
        const row=renderProbe();
        row.triangle=Ensemble.usual(row);
        begin('probe',[row]);
        break;
      }
      case 'use-setup': {
        const id=get('probe-tape').value;
        modalParked=null;
        shutDialog();
        selectTape(Ensemble.tapes.findIndex(t=>t.id===id));
        break;
      }
      case 'test-sound':
        if (paused) modalParked=paused;
        get('sound-msg').textContent='The quiet clicks keep time. Listen for a drum thump, then a bass pluck, then a triangle ring.';
        begin('sound',[tape.recording?Ensemble.makeBars(tape,'listen')[0]:Ensemble.examples(tape)[0]]);
        break;
    }
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if (!el || el.disabled) return;
    if (el.dataset.dialog) openDialog(el.dataset.dialog);
    else if (el.id==='pause') togglePause();
    else if (el.id==='close-dialog') shutDialog();
    else if (el.dataset.action) {
      if (el.dataset.action==='strike' && e.detail>0) return;
      handleAction(el.dataset.action,el);
    }
  });
  document.addEventListener('pointerdown',e=>{
    if (e.button===0 && e.target.closest('[data-action="strike"]')) {e.preventDefault();strike();}
  });
  document.addEventListener('keydown',e=>{
    if (e.code!=='Space' || dialog.open || e.target.closest('select,input,textarea') || !['record','band'].includes(run?.kind)) return;
    e.preventDefault();
    if (!e.repeat) strike();
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if (el.dataset.demo != null || el.dataset.word != null) {
      const demo=el.dataset.demo!=null;
      const index=Number(demo?el.dataset.demo:el.dataset.word);
      (demo?demonstrations:words)[index]=el.value===''?null:Number(el.value);
      if (demo) work.querySelector('[data-action="hear-demo"][data-i="'+index+'"]').disabled=el.value==='';
      noteFeedback=''; if (get('note-feedback')) get('note-feedback').textContent='';
    } else if (el.id==='probe-tape' || el.id==='probe-pair') {
      if (run?.kind==='probe') clearTransport();
      renderProbe();
    } else if (el.id==='speed') {
      if (run?.kind==='sound') clearTransport();
      prefs.speed=Number(el.value);
      save();
    }
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='volume') {prefs.volume=Number(e.target.value)/100;sound.volume(prefs.volume);save();}
    if(e.target.id==='advice') advice=e.target.value;
  });
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && run && playable.includes(run.kind)) togglePause();
  });
  render();
  if(query.get('open')==='tapes') openDialog('tapes');
  requestAnimationFrame(frame);
})();
