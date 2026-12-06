/* The game and the earlier instrument study share one Web Audio transport. */
class RehearsalSound {
  constructor() {
    this.ctx = null;
    this.output = null;
    this.bus = null;
    this.noise = null;
    this.strings = new Map();
    this.level = 0.78;
    this.tone = 'dry';
    this.active = true;
  }

  async unlock() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('This browser cannot play the rehearsal audio.');
      this.ctx = new Audio({latencyHint: 'interactive'});
      const ctx = this.ctx;
      this.output = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 3;
      this.output.connect(comp).connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let seed = 359;
      for (let i = 0; i < d.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        d[i] = seed / 2147483648 - 1;
      }
      this.newBus();
      this.volume(this.level);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  volume(value) {
    this.level = value;
    if (this.output) this.output.gain.setTargetAtTime(this.active ? value : 0, this.ctx.currentTime, .012);
  }

  newBus() {
    if (!this.ctx) return;
    const previous = this.bus;
    if (previous) {
      previous.gain.cancelScheduledValues(this.ctx.currentTime);
      previous.gain.setTargetAtTime(0,this.ctx.currentTime,.006);
      setTimeout(() => previous.disconnect(),70);
    }
    this.bus = this.ctx.createGain();
    this.bus.connect(this.output);
  }

  voice(source, time, length, volume, pan=0, filter=null) {
    const ctx = this.ctx;
    const env = ctx.createGain(), position = ctx.createStereoPanner();
    position.pan.value = pan;
    env.gain.setValueAtTime(.0001,time);
    env.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),time+.003);
    env.gain.exponentialRampToValueAtTime(.0001,time+length);
    if (filter) source.connect(filter).connect(env);
    else source.connect(env);
    env.connect(position).connect(this.bus);
    source.onended = () => {
      source.disconnect();
      if (filter) filter.disconnect();
      env.disconnect();position.disconnect();
    };
    source.start(time);
    source.stop(time+length+.012);
  }

  sine(t,freq,length,amp,pan,end=freq,wave='sine') {
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+length);
    this.voice(osc,t,length,amp,pan);
  }

  hiss(t,length,amp,cut,pan,type='highpass') {
    const src=this.ctx.createBufferSource(), filter=this.ctx.createBiquadFilter();
    src.buffer=this.noise;
    filter.type=type;filter.frequency.value=cut;
    this.voice(src,t,length,amp,pan,filter);
  }

  drum(t,strong) {
    const gain=strong ? .81 : .32;
    this.sine(t,strong?139:106,.26,gain,-.31,48);
    this.sine(t,174,.105,gain*.35,-.32,92,'triangle');
    this.hiss(t,.035,strong ? .34 : .08,1900,-.32);
  }

  knock(t,gain=.26,low=false) {
    this.sine(t,low?350:1120,.076,gain,0,low?245:930,'triangle');
    this.hiss(t,.038,gain*.4,2800,0);
  }

  bass(t,midi,strong,duration) {
    const ctx=this.ctx;
    const key=midi+'-'+this.tone;
    if (!this.strings.has(key)) {
      const hz=440*2**((midi-69)/12), delay=Math.round(ctx.sampleRate/hz);
      const buf=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*1.2),ctx.sampleRate);
      const data=buf.getChannelData(0);const ring=new Float32Array(delay);
      for(let i=0;i<delay;i++){
        const phase=i/delay;
        ring[i]=.6*Math.sin(2*Math.PI*phase)+.21*Math.sin(4*Math.PI*phase)+
          .22*Math.sin(6*Math.PI*phase)+.13*Math.sin(10*Math.PI*phase)+.1*this.noise.getChannelData(0)[i];
      }
      const dirty=this.tone==='amp';
      for(let i=0;i<data.length;i++){
        const j=i%delay, sample=ring[j];
        ring[j]=.998*(.55*sample+.45*ring[(j+1)%delay]);
        data[i]=dirty?Math.tanh(3*sample)*.9:sample;
      }
      this.strings.set(key,buf);
    }
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    src.buffer=this.strings.get(key);
    filter.type='lowpass';filter.frequency.value=strong?2600:790;
    this.voice(src,t,duration,strong ? .82 : .30,.12,filter);
    if(strong) this.hiss(t,.023,.12,2500,.12);
  }

  triangle(t,soft=false) {
    const strength=soft ? .61 : 1;
    [[1574,.28,.64],[2359,.22,.82],[3242,.12,.58],[4511,.065,.46]].forEach(([hz,g,decay])=>{
      this.sine(t,hz,decay,g*strength,.48);
    });
    this.hiss(t,.019,.17*strength,4000,.48);
  }

  pulse(time) {
    this.sine(time,280,.040,.105,0,175,'triangle');
  }

  woodblock(time) {
    this.sine(time,730,.085,.57,-.31,695);
    this.sine(time,1180,.048,.22,-.31);
    this.hiss(time,.016,.16,2200,-.31);
  }

  toyPiano(time) {
    this.sine(time,392,.34,.45,.12,391);
    this.sine(time,787,.19,.21,.12);
    this.sine(time,1650,.09,.12,.12);
  }

  phrase(clicks,start,beat,cupboard=false) {
    for(let i=0;i<clicks.length*2;i++) this.pulse(start + i*beat);
    clicks.slice(0,-1).forEach((click,i)=>{
      const time=start+click*beat;
      if (i%2===0) cupboard ? this.woodblock(time) : this.drum(time,true);
      else cupboard ? this.toyPiano(time) : this.bass(time,50,true,.36);
    });
    const triangle=clicks[clicks.length-1];
    if(triangle!=null) this.triangle(start+triangle*beat);
  }
}
