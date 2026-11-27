/* سَكينة — procedural ambience engine (original, no bundled audio files) */
const Ambience = (() => {
  let ctx = null, master = null, buffers = {};
  const live = new Map();

  function makeNoise(kind, seconds = 2.5) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (kind === 'white') {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    }
    return buf;
  }

  function init() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);
    buffers = { white: makeNoise('white'), pink: makeNoise('pink'), brown: makeNoise('brown') };
    return ctx;
  }

  const rand = (a, b) => a + Math.random() * (b - a);

  /* one-shot event voices */
  function voice(type, out, t) {
    const g = ctx.createGain(); g.connect(out);
    const o = (f, dur, peak, shape = 'sine') => {
      const osc = ctx.createOscillator(); osc.type = shape;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + dur * 0.15);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      osc.connect(g); osc.start(t); osc.stop(t + dur + 0.05);
      return osc;
    };
    const n = (color, dur, peak, f0, f1, q = 1) => {
      const src = ctx.createBufferSource(); src.buffer = buffers[color]; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f0, t);
      if (f1) bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + dur * 0.1);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      src.connect(bp); bp.connect(g); src.start(t); src.stop(t + dur + 0.05);
    };

    switch (type) {
      case 'thunder': {
        const d = rand(2.2, 4.5);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = rand(90, 160);
        const src = ctx.createBufferSource(); src.buffer = buffers.brown; src.loop = true;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(rand(0.5, 0.9), t + 0.35);
        g.gain.exponentialRampToValueAtTime(0.0006, t + d);
        src.connect(lp); lp.connect(g); src.start(t); src.stop(t + d + 0.1);
        break;
      }
      case 'drip': {
        const f = rand(900, 1700);
        const osc = o(f, 0.13, rand(0.06, 0.16));
        osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.11);
        break;
      }
      case 'crackle': n('white', rand(0.03, 0.09), rand(0.05, 0.22), rand(900, 3200), null, 1.6); break;
      case 'knock': n('white', 0.06, rand(0.12, 0.26), rand(160, 320), null, 4); break;
      case 'chirp': {
        const base = rand(2200, 3600), notes = Math.floor(rand(2, 5));
        for (let i = 0; i < notes; i++) {
          const tt = t + i * rand(0.09, 0.16);
          const osc = ctx.createOscillator(); osc.type = 'sine';
          const gg = ctx.createGain(); gg.connect(out);
          osc.frequency.setValueAtTime(base * rand(0.9, 1.2), tt);
          osc.frequency.exponentialRampToValueAtTime(base * rand(1.3, 1.7), tt + 0.05);
          gg.gain.setValueAtTime(0, tt);
          gg.gain.linearRampToValueAtTime(rand(0.02, 0.06), tt + 0.02);
          gg.gain.exponentialRampToValueAtTime(0.0004, tt + 0.1);
          osc.connect(gg); osc.start(tt); osc.stop(tt + 0.13);
        }
        break;
      }
      case 'cricket': {
        for (let i = 0; i < 14; i++) {
          const tt = t + i * 0.055;
          const osc = ctx.createOscillator(); osc.type = 'sine';
          osc.frequency.value = rand(4200, 4800);
          const gg = ctx.createGain(); gg.connect(out);
          gg.gain.setValueAtTime(0, tt);
          gg.gain.linearRampToValueAtTime(0.03, tt + 0.01);
          gg.gain.exponentialRampToValueAtTime(0.0003, tt + 0.035);
          osc.connect(gg); osc.start(tt); osc.stop(tt + 0.05);
        }
        break;
      }
      case 'bell': {
        const f = rand(900, 1500);
        o(f, 1.4, 0.05); o(f * 2.02, 1.1, 0.022);
        break;
      }
      case 'horn': {
        const osc = o(rand(95, 135), 1.6, 0.10, 'triangle');
        osc.frequency.linearRampToValueAtTime(rand(85, 120), t + 1.4);
        break;
      }
      case 'croak': {
        for (let i = 0; i < 3; i++) {
          const tt = t + i * 0.18;
          const osc = ctx.createOscillator(); osc.type = 'square';
          osc.frequency.value = rand(150, 240);
          const gg = ctx.createGain(); gg.connect(out);
          gg.gain.setValueAtTime(0, tt);
          gg.gain.linearRampToValueAtTime(0.05, tt + 0.03);
          gg.gain.exponentialRampToValueAtTime(0.0005, tt + 0.13);
          osc.connect(gg); osc.start(tt); osc.stop(tt + 0.15);
        }
        break;
      }
      case 'bark': { n('white', 0.16, 0.14, rand(400, 700), rand(200, 320), 2.5); break; }
      case 'siren': {
        const osc = o(rand(500, 700), 2.6, 0.03);
        osc.frequency.linearRampToValueAtTime(rand(900, 1100), t + 1.2);
        osc.frequency.linearRampToValueAtTime(rand(500, 700), t + 2.5);
        break;
      }
      case 'tick': n('white', 0.02, 0.10, 2600, null, 6); break;
      case 'clink': o(rand(1800, 2600), 0.35, 0.04); break;
      case 'thump': n('brown', 0.12, 0.18, 120, null, 1.2); break;
      case 'rustle': n('white', rand(0.25, 0.6), rand(0.05, 0.12), rand(1800, 4200), null, 0.9); break;
      case 'scratch': n('white', rand(0.08, 0.18), 0.05, rand(2500, 5000), null, 1.4); break;
      case 'rumble': {
        const d = rand(1.2, 2.4);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
        const src = ctx.createBufferSource(); src.buffer = buffers.brown; src.loop = true;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0006, t + d);
        src.connect(lp); lp.connect(g); src.start(t); src.stop(t + d + 0.1);
        break;
      }
      case 'heartbeat': { o(58, 0.22, 0.16); break; }
    }
  }

  function schedule(key, events, out) {
    let alive = true;
    const loop = () => {
      if (!alive) return;
      voice(events.type, out, ctx.currentTime + 0.05);
      const gap = rand(events.every[0], events.every[1]);
      const id = setTimeout(loop, gap * 1000);
      const rec = live.get(key); if (rec) rec.timers.push(id);
    };
    const id = setTimeout(loop, rand(0.2, 1.6) * 1000);
    const rec = live.get(key); if (rec) rec.timers.push(id);
    return () => { alive = false; };
  }

  function buildChannel(recipe, out) {
    const nodes = [];
    if (recipe.noise) {
      const r = recipe.noise;
      const src = ctx.createBufferSource();
      src.buffer = buffers[r.color || 'pink']; src.loop = true;
      let tail = src;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = r.hp || 20; tail.connect(hp); tail = hp;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = r.lp || 12000; tail.connect(lp); tail = lp;
      if (r.bp) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = r.bp; bp.Q.value = r.q || 0.8;
        tail.connect(bp); tail = bp;
      }
      const ng = ctx.createGain(); ng.gain.value = r.level == null ? 0.5 : r.level;
      tail.connect(ng); ng.connect(out);
      if (r.lfo) {
        const lfo = ctx.createOscillator(); lfo.frequency.value = r.lfo.rate || 0.15;
        const lg = ctx.createGain(); lg.gain.value = r.lfo.depth || 0.2;
        lfo.connect(lg); lg.connect(ng.gain);
        if (r.lfo.filter) { const lf = ctx.createGain(); lf.gain.value = r.lfo.filter; lfo.connect(lf); lf.connect(lp.frequency); }
        lfo.start();
        nodes.push(lfo);
      }
      src.start();
      nodes.push(src);
    }
    return nodes;
  }

  function setChannel(key, recipe, level) {
    init();
    const target = Math.pow(Math.max(0, Math.min(100, level)) / 100, 1.5) * (recipe.gain || 0.32);
    let rec = live.get(key);
    if (!rec) {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
      live.set(key, { out, nodes: [], timers: [], recipe });
      rec = live.get(key);
      rec.nodes = buildChannel(recipe, out);
      if (recipe.events) schedule(key, recipe.events, out);
    }
    const t = ctx.currentTime;
    rec.out.gain.cancelScheduledValues(t);
    rec.out.gain.setTargetAtTime(target, t, 0.35);
    if (recipe.events && level > 0 && !rec.eventOn) rec.eventOn = true;
    return target;
  }

  function stopScene(sceneId) {
    if (!ctx) return;
    for (const [key, rec] of [...live.entries()]) {
      if (!key.startsWith(sceneId + ':')) continue;
      rec.timers.forEach(clearTimeout);
      const t = ctx.currentTime;
      rec.out.gain.cancelScheduledValues(t);
      rec.out.gain.setTargetAtTime(0, t, 0.25);
      setTimeout(() => {
        try { rec.nodes.forEach(n => n.stop && n.stop()); } catch (e) {}
        try { rec.out.disconnect(); } catch (e) {}
        live.delete(key);
      }, 900);
    }
  }

  return {
    stopScene,
    unlock() { init(); if (ctx.state === 'suspended') ctx.resume(); },
    setChannel,
    setMaster(v) { init(); master.gain.setTargetAtTime(v, ctx.currentTime, 0.2); },
    suspend() { if (ctx) ctx.suspend(); },
    resume() { if (ctx) ctx.resume(); },
    get running() { return !!ctx && ctx.state === 'running'; }
  };
})();
