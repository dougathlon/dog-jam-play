const Ensemble = (() => {
  const tapes = [
    {id:'A', title:'The empty chair', basis:'XXX', bpm:85, root:43, demo:4, bars:4,
      note:'One entrance to show. One word to fill in.'},
    {id:'B', title:'Bad wiring', basis:'XYY', bpm:85, root:40, demo:4, bars:4,
      note:'Two entrances to show. Describe both kinds of call.'},
  ];
  const clicksPerCall = 6;
  const auditionRoute = ['A','B'];
  function noteClicks(row, triangle) {
    const parts = row.history || [row.drum, row.bass];
    return [...parts.map((bit,i)=>2*i+bit), triangle == null ? null : 2*parts.length+triangle];
  }
  function playbackClicks(kind, row, playerSlot) {
    if (kind === 'mine') return noteClicks(row, playerSlot);
    const playPip = ['lesson','old','study','sound','probe'].includes(kind);
    return noteClicks(row, playPip ? row.triangle : null);
  }
  function activeClick(position) {
    // The light opens a little before the pulse so a player can anticipate it.
    return Math.floor(position + .15);
  }
  function triangleSlotAt(position, start=4) {
    const click = activeClick(position);
    return click === start || click === start+1 ? click - start : null;
  }
  function chance(basis,drum,bass) {
    const row=ENSEMBLE_READOUTS[basis], call=drum+2*bass;
    return row[call]/(row[call]+row[call+4]);
  }
  function usual(row) { return (row.early ?? chance(row.basis,row.drum,row.bass))>.5?0:1; }
  function openCall(row) {
    return row.open===true;
  }
  function fits(row,slot) { return (slot===0 || slot===1) && (openCall(row) || slot===usual(row)); }
  function judgeTake(rows, taps, strikes, alternateEnding=false) {
    const credited=rows.map((row,i)=>strikes[i]===1 && fits(row,taps[i]));
    const last=credited.length-1;
    if(alternateEnding && last>0 && taps[last]===taps[last-1]) credited[last]=false;
    return {
      perfect:credited.length>0 && credited.every(Boolean),
      hits:credited.filter(Boolean).length, total:credited.length, last:credited[last]===true
    };
  }
  function shuffle(items) {
    const a=items.slice();
    for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  function makeRow(basis,call,teaching) {
    const row={basis,drum:call&1,bass:call>>1};
    row.triangle=teaching?usual(row):+(Math.random()>=chance(basis,row.drum,row.bass));
    return row;
  }
  function makeBars(tape,phase) {
    const demo=phase==='listen';
    if (tape.recording) return DogRack.rows(tape.recording,demo);
    const order=demo?[0,1,3,2]:shuffle([0,1,2,3]);
    return order.map(call=>makeRow(tape.basis,call,demo));
  }
  function comparison(bass) {
    return [0,1].map(drum=>makeRow(tapes[0].basis,drum+2*bass,true));
  }
  function examples(tape) {
    if(tape.recording) return DogRack.rows(tape.recording,true);
    if(tape.id==='A') return [makeRow('XXX',1,true)];
    return [makeRow('XYY',1,true),makeRow('XYY',3,true)];
  }
  function prompts(tape) {
    if(tape.recording) return [
      {label:'On the first two lines, the dog who moves a note is the',choices:['drummer','bassist'],answer:1},
      {label:'On the last two lines, the drummer plays his second note later. Pip comes in',choices:['earlier','later'],answer:0}
    ];
    if(tape.id==='A') {
      const r=makeRow('XXX',1,true);
      return [{label:'When one plays on its first click and the other on its second, I usually ring on my',answer:usual(r)},
        {label:'When both play on the same click in their own turns, I usually ring on my',answer:usual(makeRow('XXX',0,true))}];
    }
    return [[3,'When both play in the same place in their turns, I usually ring on my'],[1,'When they play in different places in their turns, I usually ring on my']].map(([call,label])=>({label,answer:usual(makeRow(tape.basis,call,true))}));
  }
  function validSleeve(tape, note) {
    if(!Array.isArray(note?.demonstrations) || !Array.isArray(note.words)) return false;
    return examples(tape).every((r,i)=>fits(r,note.demonstrations[i])) &&
      prompts(tape).every((q,i)=>note.words[i]===q.answer);
  }
  function verdict(row, slot) {
    if (slot == null) return 'missed';
    if (openCall(row)) return 'either';
    return fits(row,slot) ? 'fits' : 'other';
  }
  function listeningHint(index, rows, parts) {
    if (!index) return 'Follow each part across its two clicks. Where does the triangle ring?';
    const row = rows[index], last = rows[index-1];
    if (row.drum === last.drum && row.bass === last.bass) return 'Both dogs play exactly what they played last time. Listen to the ending.';
    if (row.bass === last.bass) return 'The '+parts[1]+' stays put. The '+parts[0]+' moves. Listen to what Pip does.';
    if (row.drum === last.drum) return 'The '+parts[0]+' stays put. The '+parts[1]+' moves. Listen to what Pip does.';
    return 'Both parts have moved. Where does that leave the triangle?';
  }
  function predictability(basis) {
    // Fresh takes balance the four input pairs. Marginalize the missing partner.
    const p=(d,b)=>chance(basis,d,b);
    const best=early=>Math.max(early,1-early);
    const half=(a,b)=>(a+b)/2;
    const drum=half(best(half(p(0,0),p(0,1))),best(half(p(1,0),p(1,1))));
    const bass=half(best(half(p(0,0),p(1,0))),best(half(p(0,1),p(1,1))));
    const both=(best(p(0,0))+best(p(1,0))+best(p(0,1))+best(p(1,1)))/4;
    return {drum,bass,both};
  }
  function soloFitCount(basis, partner) {
    // For each click on the visible sheet, pick the best single answer across
    // both possible positions on the hidden sheet.
    let total=0;
    for (const seen of [0,1]) {
      const calls=[0,1].map(other=>({basis,drum:partner==='drum'?seen:other,bass:partner==='bass'?seen:other}));
      total+=Math.max(...[0,1].map(slot=>calls.filter(row=>fits(row,slot)).length));
    }
    return total;
  }
  return {tapes,auditionRoute,chance,usual,fits,judgeTake,shuffle,openCall,verdict,predictability,soloFitCount,listeningHint,makeBars,comparison,examples,prompts,validSleeve,clicksPerCall,noteClicks,playbackClicks,activeClick,triangleSlotAt};
})();
