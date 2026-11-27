/* سَكينة — UI */
(() => {
  const KEY = 'roohzaman.v1';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };

  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  const state = {
    scene: saved.scene && SCENES.some(s => s.id === saved.scene) ? saved.scene : 'rain',
    mode: 'nature',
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
  }

  function goScene(id) {
    if (id === state.scene) return;
    Ambience.stopScene(state.scene);
    state.scene = id; persist();
    renderRail(); renderStage();
  }

  /* ---------- transport ---------- */
  function applyAll() {
    const sc = sceneOf(state.scene), vals = valsOf(sc.id);
    sc.ch.forEach(([, , rec], i) => Ambience.setChannel(sc.id + ':' + i, REC[rec], vals[i]));
  }
  function play() {
    Ambience.unlock(); applyAll();
    state.playing = true; document.body.classList.add('playing');
    $('#playBtn').setAttribute('aria-label', 'إيقاف');
  }
  function pause() {
    Ambience.suspend(); state.playing = false;
    document.body.classList.remove('playing');
    $('#playBtn').setAttribute('aria-label', 'تشغيل');
  }
  $('#playBtn').addEventListener('click', () => { state.playing ? pause() : play(); });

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

  /* ---------- mode ---------- */
  document.querySelectorAll('.switch button').forEach(b => {
    b.addEventListener('click', () => {
      const mode = b.dataset.mode;
      state.mode = mode;
      document.body.dataset.mode = mode;
      document.querySelectorAll('.switch button').forEach(x => x.setAttribute('aria-selected', String(x.dataset.mode === mode)));
      $('#stage').hidden = mode !== 'nature';
      $('#quran').hidden = mode !== 'quran';
      if (mode === 'quran' && state.playing) pause();
    });
  });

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
    qa.src = qSrc();
    $('#qNow').textContent = 'سورة ' + SURAHS[Number(surahSel.value) - 1];
    qState('جاهز');
    if (autoplay) qa.play().then(() => qState('بيشتغل')).catch(() => qState('اضغط تشغيل'));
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
  qa.addEventListener('waiting', () => qState('بيحمّل…'));
  qa.addEventListener('playing', () => qState('بيشتغل'));
  qa.addEventListener('ended', () => qState('خلصت'));
  qa.addEventListener('error', () => qState('مش قادر يجيب التلاوة'));

  /* ---------- deep link ---------- */
  function fromHash() {
    const m = location.hash.match(/s=([a-z]+),([\d,]+)/);
    if (!m) return;
    const sc = sceneOf(m[1]); if (!sc) return;
    const vals = m[2].split(',').map(Number).slice(0, 8);
    while (vals.length < 8) vals.push(0);
    state.vals[sc.id] = vals; state.scene = sc.id;
  }

  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'day' ? 'night' : 'day';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('roohzaman.theme', next); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = next === 'day' ? '#F6F8F5' : '#0C1416';
  });

  fromHash();
  renderRail(); renderStage();
  if (/quran/.test(location.hash)) { const b = document.querySelector('.switch button[data-mode="quran"]'); if (b) b.click(); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
