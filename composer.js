/* One bit per musical event, q0 at the right of each returned count key. */
const DogRack=(()=>{
  // The two teaching pairs were checked against an independent repeat of this job.
  const lessonsByJob = {
    'e5ae7db2-16b2-4da1-b9a1-ef7f66c116e5': ['0001','0101','0100','0110']
  };
  function groups(tape) {
    const map=new Map();
    for(const [word,count] of Object.entries(tape.counts)) {
      if(!count) continue;
      const bits=Array.from(word,Number).reverse(), ending=bits.pop(), key=bits.join('');
      if(!map.has(key)) map.set(key,{history:bits,counts:[0,0]});
      map.get(key).counts[ending]+=count;
    }
    return [...map.values()].sort((a,b)=>a.history.join('').localeCompare(b.history.join('')));
  }
  function rows(tape,teaching) {
    const all=groups(tape);
    let order=[...all];
    const lesson=(lessonsByJob[tape.job] || []).map(key=>all.find(row=>row.history.join('')===key));
    if(lesson.length && lesson.every(Boolean)) {
      const rest=all.filter(row=>!lesson.includes(row));
      order=teaching ? lesson : Ensemble.shuffle([...lesson,...Ensemble.shuffle(rest).slice(0,4)]);
    } else if(teaching && tape.comparison?.histories?.length) {
      const pair=tape.comparison.histories[0].map(key=>all.find(row=>row.history.join('')===key));
      if(pair.every(Boolean)) order=[...pair,...all.filter(row=>!pair.includes(row))];
    } else if(teaching && tape.width===5) {
      const pairs=[];
      for(const a of all) for(const b of all) {
        if(a===b || a.history.slice(-2).join('')!==b.history.slice(-2).join('')) continue;
        const share=r=>r.counts[0]/(r.counts[0]+r.counts[1]);
        pairs.push({a,b,gap:share(a)-share(b)});
      }
      pairs.sort((a,b)=>b.gap-a.gap);
      if(pairs.length) order=[pairs[0].a,pairs[0].b,...all.filter(r=>r!==pairs[0].a && r!==pairs[0].b)];
    } else if(!teaching) {
      order=Ensemble.shuffle(order);
    }
    return order.slice(0,teaching?4:8).map(({history,counts})=>{
      const total=counts[0]+counts[1],early=counts[0]/total;
      const open=total<20 || Math.min(early,1-early)>=.35;
      const triangle=teaching && !open ? Number(early<.5) : Number(Math.random()>=early);
      return {history,early,open,triangle,drum:history[0],bass:history[1]};
    });
  }
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function api(path='',options={}) {
    const response=await fetch('/api/tapes'+path,{cache:'no-store',...options});
    if(!(response.headers.get('content-type')||'').includes('application/json')) throw Error('Open the local tape desk to record.');
    const result=await response.json();
    if(!response.ok) throw Error(result.error || 'Could not read the tape rack.');
    return result;
  }
  let timer=0,visit=0;
  function close(){visit++;clearTimeout(timer);}
  async function desk(el,play) {
    close();
    const ticket=visit;
    el.innerHTML='<h3>Record with the band</h3><p>Give the other dogs an instruction. Leave the triangle part blank. Listen to the recording to hear where the triangle falls alongside their parts. A recording may offer a useful pattern to learn, or give the triangle player very little to go on.</p><div id="rack-body">Loading the rack…</div>';
    const area=el.querySelector('#rack-body');
    let list;
    try {list=await api();} catch {if(ticket===visit) area.innerHTML='<p>The saved tapes play here. Open <a href="http://127.0.0.1:8771/">the local tape desk</a> to record. On a Mac, start it with Play Ensemble.command.</p>';return;}
    if(ticket!==visit) return;
    area.innerHTML='<label class="field">Passage <select id="length"><option value="3">One exchange</option><option value="5">Two bars</option></select></label><label class="field">Start from <select id="base"></select></label><label class="field">Partner events <select id="pair"></select></label><label class="field">Target setting <select id="axis">'+['ZZ','XX','YY','XY','XZ','YX','YZ','ZX','ZY'].map(v=>'<option>'+v+'</option>').join('')+'</select></label><label class="field">Agreement <select id="agree">'+['Strongly apart','Often apart','Even','Often together','Strongly together'].map((v,i)=>'<option value="'+(10+i*20)+'" '+(i===4?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
      (list.connected?'<p>Connected to Moth’s simulator.</p>':'<p><a href="/connect.html">Connect this desk to Moth</a> to record.</p>')+
      '<button class="btn primary" id="make" '+(list.connected?'':'disabled')+'>Record a tape</button><p id="rack-message" role="status"></p><div id="shelf"></div>';
    const field=id=>el.querySelector('#'+id);
    const tapes=list.tapes.filter(t=>!studyName(t));
    let lastSubmitted=null;
    const refreshBases=()=>{
      const width=Number(field('length').value);
      const base=field('base'), current=base.value;
      base.innerHTML='<option value="">House preparation</option>'+tapes.filter(t=>t.status==='completed' && t.width===width).map(t=>'<option value="'+esc(t.id)+'">'+esc(name(t))+'</option>').join('');
      if(Array.from(base.options).some(option=>option.value===current)) base.value=current;
    };
    const pairs=()=>{
      refreshBases();
      field('pair').innerHTML=(field('length').value==='3'?['0,1']:['0,1','2,3','0,2','1,3','1,2','0,3']).map(v=>'<option value="'+v+'">'+v.split(',').map(n=>['Drum I','Bass I','Drum II','Bass II'][n]).join(' + ')+'</option>').join('');};
    pairs();field('length').onchange=pairs;
    function show(){
      const shelf=field('shelf');
      let yours='';
      tapes.forEach((t,i)=>{
        const item='<article class="rack-item"><strong>'+esc(name(t))+'</strong> · '+esc(t.status)+
        (t.status==='completed'?'<div class="actions"><button class="btn" data-hear="'+i+'">'+(t.id===DOG_JAM_LONG_REEL?.id?'Hear Pip':'Hear the recording')+'</button><button class="btn primary" data-play="'+i+'">Give me the triangle</button></div>':
        t.error?'<p>'+esc(t.error)+'</p>'+(t.status==='failed'?'<button class="btn" data-retry="'+i+'">Retry this setup</button>':''):'')+'</article>';
        yours+=item;
      });
      shelf.innerHTML=yours?'<h3>Your recordings</h3>'+yours:'';
      for(const b of field('shelf').querySelectorAll('[data-retry]')) b.onclick=()=>submit(tapes[Number(b.dataset.retry)].settings);
      for(const b of field('shelf').querySelectorAll('[data-hear],[data-play]')) b.onclick=()=>play(tapes[Number(b.dataset.hear??b.dataset.play)],b.dataset.hear!=null);
    }
    async function poll(){
      if(ticket!==visit) return;
      try{
        for(const t of tapes.filter(t=>['queued','running','submitting'].includes(t.status))) {
          const u=await api('/'+t.id);if(ticket!==visit)return;Object.assign(t,u);
          if(t.status==='completed') refreshBases();
          if(t.id===lastSubmitted && (t.status==='completed' || t.error)) {
            field('rack-message').textContent=t.error || 'Your tape is ready. Play it here or use it to start another.';
          }
        }
        show();
      }catch(e){if(ticket===visit)field('rack-message').textContent=e.message;}
      if(ticket===visit && tapes.some(t=>['queued','running','submitting'].includes(t.status))) timer=setTimeout(poll,3500);
    }
    field('make').onclick=()=>submit({width:Number(field('length').value),pair:field('pair').value.split(',').map(Number),base:field('base').value,axis:field('axis').value,agreement:Number(field('agree').value)});
    async function submit(settings){
      const btn=field('make');if(btn.disabled)return;btn.disabled=true;
      const payload=JSON.stringify({id:crypto.randomUUID(),settings});
      field('rack-message').textContent='Sending the band to Moth…';
      try{const t=await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:payload});
        if(ticket!==visit)return;
        tapes.unshift(t);lastSubmitted=t.id;
        field('rack-message').textContent=t.error || (t.status==='completed'?'Your tape is ready. Play it here or use it to start another.':'Tape in the rack. You can rehearse while it records.');
        if(t.status==='completed') refreshBases();
        show();clearTimeout(timer);timer=setTimeout(poll,2500);
      }catch(e){if(ticket===visit)field('rack-message').textContent=e.message+' Reopen the rack to check its receipt.';}
      finally{if(ticket===visit)btn.disabled=false;}
    };
    show();if(tapes.some(t=>['queued','running','submitting'].includes(t.status))) timer=setTimeout(poll,1200);
  }
  function studyName(t){return DOG_JAM_LONG_REEL?.comparison?.study_jobs?.[t.job];}
  function name(t){
    if(t.id===DOG_JAM_LONG_REEL?.id) return 'Tape C · Two bars';
    return studyName(t) || 'Reel '+String(t.id).slice(0,6)+' · '+(t.width===5?'two bars':'one exchange');
  }
  function sleeve(t){
    const labels=t.width===5?'drum I, bass I, drum II, bass II':'drum, bass';
    const featured=Boolean(lessonsByJob[t.job]);
    const description=featured ? `
      <h3>Listen to the bassist’s first note</h3>
      <p>The drummer gets two clicks to play one note. Then the bassist gets two clicks. They go round once more before you ring the triangle. Here are two passages from Pip’s tape.</p>
      <table class="timing-score"><thead><tr><th>Whose turn?</th><th>First passage</th><th>Next passage</th></tr></thead><tbody>
      <tr><td>Drum</td><td>Click 1</td><td>Click 1</td></tr>
      <tr><td>Bass</td><td><strong>Click 1</strong></td><td><strong>Click 2</strong></td></tr>
      <tr><td>Drum again</td><td>Click 1</td><td>Click 1</td></tr>
      <tr><td>Bass again</td><td>Click 2</td><td>Click 2</td></tr>
      <tr><th>Pip usually rings on</th><td><strong>Click 1</strong></td><td><strong>Click 2</strong></td></tr></tbody></table>
      <p>If you walked in halfway through, you’d hear the same two notes both times. To find your entrance here, remember where the bassist played the first time round.</p>
      <h3>Why does that entrance fit?</h3>
      <p>Moth’s hosted Aer simulator ran the circuit 8,192 times. Each run gave us five results together. We play them in order as drum, bass, drum, bass and triangle. A zero puts that instrument on its first click. A one puts it on its second.</p>
      <p>Look just at the runs where the band played the first passage. The triangle landed on click 1 <b>187 times</b> and click 2 <b>28 times</b>. When the bassist waited that extra click in the next passage, the counts were <b>127</b> and <b>402</b>. That’s why the game accepts an early ring for the first passage and a late one for the next.</p>
      <details><summary>What did we ask QDrive to do?</summary>
      <p>All five events, including the triangle, already had a place in the starting circuit. Our final target concerned just the two drum events. We asked for 70% agreement if those two qubits were measured along X (target ⟨XX⟩ = 0.4 on qubits 0 and 2). QDrive adjusted the circuit toward that target. To make the tape we measured all five qubits along Z, a different measurement setting.</p>
      <p>We gave QDrive no instruction about when the triangle should ring in either passage. We found this contrast in the returned counts, checked that the usual entrances recurred in a repeat run, and chose it for the lesson. In another pair on Tape C, it’s a change in the drummer’s part that matters.</p></details>` : '';
    const table='<p>The partner columns are '+labels+'. Each row collects all the runs with those partner entrances. The last two columns count where the triangle landed. 1 and 2 are clicks in each instrument’s turn.</p><table class="timing-score"><tr><th>Partners</th><th>Triangle 1</th><th>Triangle 2</th></tr>'+
      groups(t).map(g=>'<tr><td>'+g.history.map(b=>b+1).join(' · ')+'</td><td>'+g.counts[0]+'</td><td>'+g.counts[1]+'</td></tr>').join('')+'</table>';
    const practice=featured?'Each take includes the four teaching passages and four other passages, all shuffled.':'Practice rotates through supported partner passages.';
    const scoring='<p>'+practice+' The game accepts either click when both have at least 35% of the counts in that row, or the row contains fewer than 20 runs. Otherwise the more frequent entrance earns the nod.</p>';
    return description+(featured?'<details><summary>All 16 passages and how the game scores them</summary>'+table+scoring+'</details>':'<p>Moth hosted Aer · Z readout · 8,192 shots.</p>'+table+scoring)+
      '<details><summary>Submitted target and receipt</summary><pre>'+esc(JSON.stringify({request:t.request,job:t.job,circuit:t.asset},null,2))+'</pre></details>';
  }
  return {desk,close,rows,groups,name,sleeve};
})();
