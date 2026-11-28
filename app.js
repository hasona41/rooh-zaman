/* روح زمان — UI v4 (single page: Quran first, Sounds below) */
(() => {
  const KEY = 'roohzaman.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };

  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const state = {
    scene: saved.scene && SCENES.some(s => s.id === saved.scene) ? saved.scene : 'rain',
    vals: saved.vals || {},
    favs: saved.favs || [],
    playing: false,
    timer: 0
  };
  const sceneOf = id => SCENES.find(s => s.id === id);
  const valsOf = id => {
    if (!state.vals[id]) state.vals[id] = new Array(8).fill(0);
    return state.vals[id];
  };
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ scene: state.scene, vals: state.vals, favs: state.favs })); } catch (e) {} };

  const arNum = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k] || ICONS.drop}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  /* ---------- toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------- rail ---------- */
  function renderRail() {
    const rail = $('#rail'); rail.innerHTML = '';
    SCENES.forEach(s => {
      const b = el('button', '', s.name);
      b.type = 'button';
      if (s.id === state.scene) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => goScene(s.id));
      rail.appendChild(b);
    });
  }

  /* ---------- faders ---------- */
  function renderStage() {
    const sc = sceneOf(state.scene);
    document.body.dataset.scene = sc.id;
    document.documentElement.style.setProperty('--acc', sc.accent);
    $('#ghost').textContent = sc.name;
    $('#line').textContent = sc.line;

    const wrap = $('#faders'); wrap.innerHTML = '';
    const vals = valsOf(sc.id);
    sc.ch.forEach(([label, ic, rec], i) => {
      const f = el('div', 'fader');
      f.innerHTML = `
        <button class="heart" type="button" aria-label="احفظ ${label} في الركن">${icon('heart')}</button>
        <div class="track" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${vals[i]}">
          <div class="fill"></div><div class="thumb"></div>
        </div>
        <div class="val">${vals[i]}</div>
        <div class="lbl">${icon(ic)}<span>${label}</span></div>`;
      const track = $('.track', f), fill = $('.fill', f), thumb = $('.thumb', f), val = $('.val', f), heart = $('.heart', f);
      const paint = v => {
        fill.style.height = v + '%';
        thumb.style.bottom = v + '%';
        val.textContent = v;
        track.setAttribute('aria-valuenow', v);
        f.classList.toggle('live', v > 0);
        if (state.favs.some(x => x.scene === sc.id && x.ch === i)) heart.classList.add('on');
      };
      paint(vals[i]);
      const put = v => {
        vals[i] = v; paint(v); persist();
        if (state.playing) Ambience.setChannel(sc.id + ':' + i, REC[rec], v);
        else if (v > 0) beginPlaying();   /* touching a fader starts the sound */
      };
      const fromY = y => {
        const r = track.getBoundingClientRect();
        return Math.round(Math.max(0, Math.min(1, 1 - (y - r.top) / r.height)) * 100);
      };
      track.addEventListener('pointerdown', e => { track.setPointerCapture(e.pointerId); Ambience.unlock(); put(fromY(e.clientY)); });
      track.addEventListener('pointermove', e => { if (track.hasPointerCapture(e.pointerId)) put(fromY(e.clientY)); });
      track.addEventListener('keydown', e => {
        const step = e.shiftKey ? 10 : 5;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { put(Math.min(100, vals[i] + step)); e.preventDefault(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { put(Math.max(0, vals[i] - step)); e.preventDefault(); }
      });
      heart.addEventListener('click', () => {
        const at = state.favs.findIndex(x => x.scene === sc.id && x.ch === i);
        if (at >= 0) { state.favs.splice(at, 1); heart.classList.remove('on'); toast('اتشال من الركن'); }
        else { state.favs.push({ scene: sc.id, ch: i, v: vals[i], label }); heart.classList.add('on'); toast('اتحفظ في الركن'); }
        persist();
      });
      wrap.appendChild(f);
    });

    const pv = $('#presets'); pv.innerHTML = '';
    sc.presets.forEach(([name, levels]) => {
      const b = el('button', 'chip', `<b>${name}</b><i>${levels.filter(v => v > 0).length} أصوات</i>`);
      b.type = 'button';
      b.addEventListener('click', () => { applyLevels(levels); toast('المزيج: ' + name); });
      pv.appendChild(b);
    });
    const r = el('button', 'chip reset', '<b>تصفير</b>');
    r.type = 'button';
    r.addEventListener('click', () => { applyLevels(new Array(8).fill(0)); toast('اتصفّر'); });
    pv.appendChild(r);
  }

  function applyLevels(levels) {
    const sc = sceneOf(state.scene), vals = valsOf(sc.id);
    levels.forEach((v, i) => { vals[i] = v; });
    persist();
    renderStage();
    if (state.playing) sc.ch.forEach(([, , rec], i) => Ambience.setChannel(sc.id + ':' + i, REC[rec], vals[i]));
    else if (vals.some(v => v > 0)) beginPlaying();
  }

  function goScene(id) {
    if (id === state.scene) return;
    Ambience.stopScene(state.scene);
    state.scene = id; persist();
    const sc = sceneOf(id), vals = valsOf(id);
    /* an untouched scene opens on its signature preset, never on silence */
    if (!vals.some(v => v > 0)) { sc.presets[0][1].forEach((v, i) => { vals[i] = v; }); persist(); }
    renderRail(); renderStage();
    if (state.playing) { Ambience.prefetch(sc.ch.map(c => REC[c[2]])); applyAll(); }
  }

  /* ---------- transport ---------- */
  function beginPlaying() {
    Ambience.unlock(); applyAll();
    state.playing = true; document.body.classList.add('playing');
    $('#playBtn').setAttribute('aria-label', 'إيقاف');
  }
  function applyAll() {
    const sc = sceneOf(state.scene), vals = valsOf(sc.id);
    sc.ch.forEach(([, , rec], i) => Ambience.setChannel(sc.id + ':' + i, REC[rec], vals[i]));
  }
  function play() {
    const sc = sceneOf(state.scene), vals = valsOf(sc.id);
    /* an empty mix is silence: start from the scene's signature preset so the
       play button always makes sound, even on a first visit with no mix set */
    if (!vals.some(v => v > 0)) {
      sc.presets[0][1].forEach((v, i) => { vals[i] = v; });
      persist(); renderStage();
      toast('شغّلت مزيج ' + sc.presets[0][0]);
    }
    beginPlaying();
    setTimeout(() => { if (state.playing && Ambience.blocked) Ambience.resume(); }, 500);
    setTimeout(() => {
      if (state.playing && Ambience.blocked) toast('المتصفح مانع الصوت — اضغط تشغيل تاني');
    }, 1500);
  }
  function pause() {
    Ambience.suspend(); state.playing = false;
    document.body.classList.remove('playing');
    $('#playBtn').setAttribute('aria-label', 'تشغيل أصوات الطبيعة');
  }
  $('#playBtn').addEventListener('click', () => { state.playing ? pause() : play(); });

  /* keep the ambience alive: Android suspends the AudioContext on lock/background;
     resume it whenever we meant to be playing */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.playing) Ambience.resume();
  });
  setInterval(() => { if (state.playing && !Ambience.running) Ambience.resume(); }, 4000);

  /* first gesture anywhere unlocks audio (Android Chrome) and warms the scene's sounds */
  const warm = () => {
    Ambience.unlock();
    if (state.playing) Ambience.resume();
    Ambience.prefetch(sceneOf(state.scene).ch.map(c => REC[c[2]]));
    window.removeEventListener('pointerdown', warm, true);
    window.removeEventListener('touchstart', warm, true);
    window.removeEventListener('keydown', warm, true);
  };
  window.addEventListener('pointerdown', warm, true);
  window.addEventListener('touchstart', warm, true);
  window.addEventListener('keydown', warm, true);

  /* ---------- timer ---------- */
  let timerLeft = 0, timerInt = null;
  $('#timerBtn').addEventListener('click', () => {
    const seq = [0, 15, 30, 60];
    const next = seq[(seq.indexOf(state.timer) + 1) % seq.length];
    state.timer = next; timerLeft = next * 60;
    clearInterval(timerInt);
    const btn = $('#timerBtn');
    if (!next) { btn.classList.remove('on'); $('#timerVal').textContent = 'مؤقت'; return; }
    btn.classList.add('on');
    const paintT = () => {
      const m = Math.floor(timerLeft / 60), s = timerLeft % 60;
      $('#timerVal').textContent = m + ':' + String(s).padStart(2, '0');
    };
    paintT();
    timerInt = setInterval(() => {
      timerLeft--;
      if (timerLeft <= 0) { clearInterval(timerInt); state.timer = 0; btn.classList.remove('on'); $('#timerVal').textContent = 'مؤقت'; if (state.playing) pause(); toast('خلص الوقت'); return; }
      paintT();
    }, 1000);
  });

  /* ---------- share / fav / install ---------- */
  $('#shareBtn').addEventListener('click', async () => {
    const sc = sceneOf(state.scene), vals = valsOf(sc.id);
    const url = location.origin + location.pathname + '#s=' + sc.id + ',' + vals.join(',');
    try { await navigator.clipboard.writeText(url); toast('اتنسخ لينك المزيج'); }
    catch (e) { toast(url); }
  });
  $('#favBtn').addEventListener('click', () => {
    const sc = sceneOf(state.scene);
    state.favs = state.favs.filter(x => !(x.scene === sc.id && x.ch === -1));
    state.favs.push({ scene: sc.id, ch: -1, v: valsOf(sc.id).slice(), label: sc.name });
    persist(); toast('المزيج اتحفظ في الركن');
  });
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('#installBtn').hidden = false; });
  $('#installBtn').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#installBtn').hidden = true;
  });

  /* ---------- section navigation (single page) ---------- */
  const segBtns = Array.from(document.querySelectorAll('[data-goto]'));
  function markSection(id) {
    segBtns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.goto === id)));
  }
  segBtns.forEach(b => {
    b.addEventListener('click', () => {
      const target = document.getElementById(b.dataset.goto);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      markSection(b.dataset.goto);
    });
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting) markSection(en.target.id);
      });
    }, { rootMargin: '-30% 0px -55% 0px' });
    io.observe($('#quran')); io.observe($('#sounds'));
  }

  /* ---------- quran ---------- */
  const qa = $('#qa');
  const recSel = $('#reciter'), surahSel = $('#surah');
  RECITERS.forEach((r, i) => recSel.appendChild(new Option(r.name, i)));
  SURAHS.forEach((n, i) => surahSel.appendChild(new Option(arNum(i + 1) + ' · ' + n, i + 1)));
  surahSel.value = 55;
  const qState = s => { $('#qState').textContent = s; };
  function qSrc() {
    const r = RECITERS[Number(recSel.value)] || RECITERS[0];
    const n = String(surahSel.value).padStart(3, '0');
    return r.server + n + '.mp3';
  }
  function qLoad(autoplay) {
    recovers = 0; lastPos = 0; recovering = false;
    qa.src = qSrc();
    $('#qNow').textContent = 'سورة ' + SURAHS[Number(surahSel.value) - 1];
    qState('جاهز');
    qMediaSession();
    paintSave();
    if (autoplay) qa.play().then(() => qState('بيشتغل')).catch(() => qState('اضغط تشغيل'));
  }
  /* lock-screen / notification controls so Android keeps the stream alive */
  function qMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const r = RECITERS[Number(recSel.value)] || RECITERS[0];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'سورة ' + SURAHS[Number(surahSel.value) - 1],
        artist: r.name,
        album: 'روح زمان'
      });
      navigator.mediaSession.setActionHandler('play', () => qa.play());
      navigator.mediaSession.setActionHandler('pause', () => qa.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => { surahSel.value = Math.max(1, Number(surahSel.value) - 1); qLoad(true); });
      navigator.mediaSession.setActionHandler('nexttrack', () => { surahSel.value = Math.min(114, Number(surahSel.value) + 1); qLoad(true); });
    } catch (e) {}
  }
  /* stall watchdog: if the stream drops, reconnect and continue from the same spot */
  let lastPos = 0, recovering = false, recovers = 0, stallT = null;
  function qRecover() {
    if (recovering || !qa.src || qa.paused || qa.ended) return;
    if (recovers >= 3) { qState('النت ضعيف — جرّب تاني'); return; }
    recovering = true; recovers++;
    const pos = lastPos;
    qState('النت اتقطع… بنكمل من نفس المكان');
    clearTimeout(stallT);
    setTimeout(() => {
      const onMeta = () => {
        qa.removeEventListener('loadedmetadata', onMeta);
        try { qa.currentTime = pos; } catch (e) {}
        qa.play().catch(() => {});
        recovering = false;
      };
      qa.addEventListener('loadedmetadata', onMeta);
      qa.src = qSrc();
      qa.load();
    }, 1500);
  }
  function armStall(ms) {
    clearTimeout(stallT);
    stallT = setTimeout(() => { if (!qa.paused && !qa.ended && qa.src) qRecover(); }, ms);
  }
  recSel.addEventListener('change', () => qLoad(!qa.paused));
  surahSel.addEventListener('change', () => qLoad(!qa.paused));
  $('#qVol').addEventListener('input', e => { qa.volume = Number(e.target.value) / 100; });
  qa.volume = 0.8;
  $('#qPlay').addEventListener('click', () => {
    if (!qa.src) { qLoad(true); return; }
    if (qa.paused) { qa.play().then(() => qState('بيشتغل')).catch(() => qState('مش قادر يشغّل')); }
    else { qa.pause(); qState('متوقف'); }
  });
  qa.addEventListener('timeupdate', () => { lastPos = qa.currentTime; });
  qa.addEventListener('progress', () => clearTimeout(stallT));
  qa.addEventListener('waiting', () => { qState('بيحمّل…'); armStall(10000); });
  qa.addEventListener('stalled', () => armStall(8000));
  qa.addEventListener('playing', () => {
    qState('بيشتغل'); recovers = 0; clearTimeout(stallT);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    if (state.playing) pause();
  });
  qa.addEventListener('pause', () => { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
  qa.addEventListener('ended', () => { qState('خلصت'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; });
  qa.addEventListener('error', () => {
    if (!qa.src) return;
    qState('مش قادر يجيب التلاوة');
    if (lastPos > 0) qRecover();
  });

  /* offline: save the chosen surah (this reciter) into the media cache */
  const MEDIA_CACHE = 'roohzaman-media-v1';
  async function savedHit() {
    try { const c = await caches.open(MEDIA_CACHE); return await c.match(qSrc()); } catch (e) { return null; }
  }
  async function paintSave() {
    const btn = $('#qSave'), st = $('#qSaveState');
    if (!btn) return;
    const hit = await savedHit();
    btn.classList.toggle('on', !!hit);
    $('b', btn).textContent = hit ? 'محفوظة عندك — امسحها' : 'احفظ السورة بدون نت';
    if (st && hit) st.textContent = 'بتشتغل حتى لو النت مقطوع';
    if (st && !hit) st.textContent = '';
  }
  $('#qSave').addEventListener('click', async () => {
    if (!('caches' in window)) { toast('المتصفح مش بيدعم الحفظ'); return; }
    const st = $('#qSaveState');
    try {
      const c = await caches.open(MEDIA_CACHE);
      const hit = await c.match(qSrc());
      if (hit) { await c.delete(qSrc()); paintSave(); toast('اتمسحت من المحفوظات'); return; }
      st.textContent = 'بيتحمّل للحفظ…';
      const res = await fetch(qSrc());
      if (!res.ok) throw new Error('bad');
      const mb = Number(res.headers.get('content-length') || 0) / 1048576;
      await c.put(qSrc(), res);
      paintSave();
      toast('اتحفظت' + (mb ? ' (' + mb.toFixed(1) + ' ميجا)' : '') + ' — متاحة بدون نت');
    } catch (e) {
      if (st) st.textContent = '';
      toast('مش قادر يحفظ دلوقتي — اتأكد من النت');
    }
  });
  paintSave();

  /* ---------- nasheeds (official sources only) ---------- */
  const nashWrap = $('#nash');
  const playSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 6.2v11.6c0 .9 1 1.5 1.8 1L19 13a1.2 1.2 0 0 0 0-2l-8.8-5.8c-.8-.5-1.8.1-1.8 1z" fill="currentColor"/></svg>';
  NASHEEDS.forEach(n => {
    const card = el('div', 'ncard');
    const face = el('button', 'nface');
    face.type = 'button';
    face.setAttribute('aria-label', 'شغّل نشيد ' + n.title);
    face.innerHTML = `
      <span class="nicon">${playSvg}</span>
      <span class="nmeta"><b>${n.title}</b><span>${n.artist}</span><i>${n.srcName}</i></span>`;
    face.addEventListener('click', () => {
      if (state.playing) pause();
      if (!qa.paused) { qa.pause(); qState('متوقف'); }
      const ifr = document.createElement('iframe');
      ifr.src = 'https://www.youtube-nocookie.com/embed/' + n.yt + '?autoplay=1&rel=0';
      ifr.title = n.title + ' — ' + n.artist;
      ifr.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      ifr.allowFullscreen = true;
      ifr.loading = 'lazy';
      card.innerHTML = '';
      card.appendChild(ifr);
    });
    card.appendChild(face);
    nashWrap.appendChild(card);
  });

  /* ---------- deep link ---------- */
  function fromHash() {
    const m = location.hash.match(/s=([a-z]+),([\d,]+)/);
    if (!m) return false;
    const sc = sceneOf(m[1]); if (!sc) return false;
    const vals = m[2].split(',').map(Number).slice(0, 8);
    while (vals.length < 8) vals.push(0);
    state.vals[sc.id] = vals; state.scene = sc.id;
    return true;
  }

  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'day' ? 'night' : 'day';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('roohzaman.theme', next); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = next === 'day' ? '#F6F8F5' : '#0C1416';
  });

  const linkedMix = fromHash();
  renderRail(); renderStage();
  if (linkedMix) {
    requestAnimationFrame(() => {
      const s = $('#sounds');
      if (s) s.scrollIntoView({ behavior: 'auto', block: 'start' });
      markSection('sounds');
    });
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js?v=9').then(reg => { reg.update().catch(() => {}); }).catch(() => {});
    // A newer service worker took over: reload once so nobody stays on a stale cached page.
    if (navigator.serviceWorker.controller) {
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swReloaded) return;
        swReloaded = true;
        location.reload();
      });
    }
  }
})();
