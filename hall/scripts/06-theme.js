(function(){
  var KEY = 'sl-settings';
  var root = document.documentElement;

  var LANGS = ['en','fil','es','zh'];
  var TEXT_STEPS = [87.5, 100, 112.5, 125, 137.5];

  function textScaleOf(o){
    if(!o) return 100;
    var n = typeof o.textScale === 'number' ? o.textScale : Number(o.textScale);
    if(TEXT_STEPS.indexOf(n) >= 0) return n;
    if(o.text === 'large') return 125;
    if(o.text === 'normal' || o.text == null || o.text === '') return 100;
    n = Number(o.text);
    return TEXT_STEPS.indexOf(n) >= 0 ? n : 100;
  }

  function textToken(scale){
    if(scale === 125) return 'large';
    if(scale === 100) return 'normal';
    return String(scale);
  }

  function defaults(){
    return { theme:'system', text:'normal', textScale:100, voice:'off', voiceRate:'1', lang:'en' };
  }

  function savedLang(v){
    return LANGS.indexOf(v) >= 0 ? v : '';
  }

  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      var o = raw ? JSON.parse(raw) : null;
      if(!o || typeof o !== 'object') o = {};
      var theme = o.theme === 'light' || o.theme === 'dark' ? o.theme : 'system';
      var textScale = textScaleOf(o);
      var text = textToken(textScale);
      var voice = o.voice === 'on' ? 'on' : 'off';
      var voiceRate = o.voiceRate === '0.8' || o.voiceRate === '1.2' ? o.voiceRate : '1';
      var lang = savedLang(o.lang);
      if(!lang){
        try{ lang = savedLang(localStorage.getItem('pm-lang')); }catch(e){}
      }
      if(!lang) lang = 'en';
      return { theme:theme, text:text, textScale:textScale, voice:voice, voiceRate:voiceRate, lang:lang };
    }catch(e){
      return defaults();
    }
  }

  function save(s){
    try{ localStorage.setItem(KEY, JSON.stringify(s)); }catch(e){}
  }

  function resolvedTheme(pref){
    if(pref === 'light' || pref === 'dark') return pref;
    try{
      return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }catch(e){
      return 'light';
    }
  }

  function apply(s){
    var theme = resolvedTheme(s.theme);
    var scale = textScaleOf(s);
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-text', textToken(scale));
    root.style.setProperty('--sl-text', scale + '%');
    var meta = document.getElementById('theme-color-meta');
    if(meta) meta.setAttribute('content', theme === 'dark' ? '#122018' : '#F7F4EF');
    var cs = document.querySelector('meta[name="color-scheme"]');
    if(cs) cs.setAttribute('content', theme === 'dark' ? 'dark' : 'light');
    document.dispatchEvent(new CustomEvent('sl-settings', { detail:s }));
  }

  apply(load());

  var utterance = null;
  var speakQueue = [];
  var stopBtn = null;
  var startBtn = null;
  var pendingSpeak = null;
  var voicesBound = false;
  var speakWatch = 0;
  var voiceStatusEl = null;
  var voiceMissingSticky = false;
  var voiceWaitTimer = null;
  var voiceWaitWatch = 0;

  function speechOk(){
    return 'speechSynthesis' in window;
  }
  function getSynth(){
    try{ return speechOk() ? window.speechSynthesis : null; }catch(e){ return null; }
  }

  function voiceOn(){
    return load().voice === 'on';
  }

  function voiceRateNum(){
    var n = Number(load().voiceRate);
    return n === 0.8 || n === 1.2 ? n : 1;
  }

  function voicesList(){
    var synth = getSynth();
    if(!synth || typeof synth.getVoices !== 'function') return [];
    try{ return synth.getVoices() || []; }catch(e){ return []; }
  }

  function clearVoiceWait(){
    if(voiceWaitTimer){
      try{ window.clearTimeout(voiceWaitTimer); }catch(e){}
      voiceWaitTimer = null;
    }
    voiceWaitWatch = 0;
  }

  function langKeys(preferred){
    var prefer = String(preferred || '').toLowerCase().replace('_', '-');
    var html = String(document.documentElement.lang || 'en').toLowerCase().replace('_', '-');
    var pm = String(typeof window.pmLang === 'function' ? window.pmLang() : '').toLowerCase();
    var base = prefer || html;
    var keys = [prefer, prefer.split('-')[0], html, html.split('-')[0]];
    if(pm){ keys.push(pm, pm.split('-')[0]); }
    if(base.indexOf('fil') === 0 || base.indexOf('tl') === 0 || prefer === 'fil' || prefer.indexOf('fil-') === 0 || prefer.indexOf('tl-') === 0 || html.indexOf('fil') === 0 || pm === 'fil'){
      keys.push('fil-ph', 'tl-ph', 'tl', 'tgl', 'fil');
    }
    if(base.indexOf('es') === 0 || prefer.indexOf('es') === 0){
      keys.push('es-es', 'es-mx', 'es');
    }
    if(base.indexOf('zh') === 0 || prefer === 'zh' || prefer.indexOf('zh-') === 0 || html.indexOf('zh') === 0 || pm === 'zh'){
      keys.push('zh-cn', 'zh-hans', 'cmn', 'zh');
    }
    if(prefer.indexOf('en') === 0) keys.push('en-us', 'en-gb', 'en');
    return keys.filter(Boolean);
  }

  function pickVoice(preferred, strict){
    var synth = getSynth();
    if(!synth || typeof synth.getVoices !== 'function') return null;
    var voices = voicesList();
    if(!voices.length) return null;
    var keys = langKeys(preferred);
    function matchLang(v){
      var vl = String(v.lang || '').toLowerCase().replace('_', '-');
      var i;
      for(i = 0; i < keys.length; i++){
        if(!keys[i]) continue;
        if(vl === keys[i] || vl.indexOf(keys[i] + '-') === 0) return true;
      }
      return false;
    }
    function best(list, localOnly){
      var i, v, hit = null;
      for(i = 0; i < list.length; i++){
        v = list[i];
        if(localOnly && !v.localService) continue;
        if(!hit || (v.localService && !hit.localService)) hit = v;
      }
      return hit;
    }
    var matched = voices.filter(matchLang);
    var hit = best(matched, true) || best(matched, false);
    if(hit) return hit;
    if(strict) return null;
    var i, def = null;
    for(i = 0; i < voices.length; i++){
      if(voices[i] && voices[i].default){ def = voices[i]; break; }
    }
    if(def) return def;
    return best(voices.filter(function(v){ return String(v.lang || '').toLowerCase().indexOf('en') === 0; }), true)
      || best(voices.filter(function(v){ return String(v.lang || '').toLowerCase().indexOf('en') === 0; }), false)
      || best(voices, true)
      || voices[0];
  }

  function speechLangTag(lang){
    var L = String(lang || '').toLowerCase().replace('_', '-');
    if(L.indexOf('fil') === 0 || L.indexOf('tl') === 0 || L.indexOf('tgl') === 0) return 'fil-PH';
    if(L.indexOf('es') === 0) return 'es-ES';
    if(L.indexOf('zh') === 0) return 'zh-CN';
    if(L.indexOf('en') === 0) return 'en-US';
    return L || 'en-US';
  }

  function speakNormalize(s, lang){
    s = String(s || '');
    var L = String(lang || '').toLowerCase().replace('_', '-');
    var title = 'Brother';
    var titles = 'Brothers';
    var doctor = 'Doctor';
    var father = 'Father';
    var saint = 'Saint';
    if(L.indexOf('es') === 0){
      title = 'Hermano';
      titles = 'Hermanos';
      doctor = 'Doctor';
      father = 'Padre';
      saint = 'San';
    }else if(L.indexOf('zh') === 0){
      title = '修士';
      titles = '修士们';
      doctor = '博士';
      father = '神父';
      saint = '圣';
    }
    if(L.indexOf('es') === 0){
      s = s.replace(/\bHnos\.?(?=\s+[A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ])/gi, titles);
      s = s.replace(/\bHno\.?(?=\s|$|[A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ])/gi, title);
      s = s.replace(/\bDra\.(?=\s+[A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ])/gi, 'Doctora');
    }
    s = s.replace(/\bBrs\.?(?=\s+[A-ZÀ-ÖØ-Þ])/g, titles);
    s = s.replace(/\bBro\.?(?=\s+[A-ZÀ-ÖØ-Þ])/g, title);
    s = s.replace(/\bBr\.(?=\s|$)/g, title);
    s = s.replace(/\bBr(?=\s+[A-ZÀ-ÖØ-Þ])/g, title);
    s = s.replace(/\bFr\.(?=\s+[A-ZÀ-ÖØ-Þ])/g, father);
    s = s.replace(/\bSt\.(?=\s+[A-ZÀ-ÖØ-Þ])/g, saint);
    s = s.replace(/\bDr\.(?=\s+[A-ZÀ-ÖØ-Þ])/g, doctor);
    s = s.replace(/\bFSC\b/g, 'F S C');
    s = s.replace(/\bEdD\b/g, 'E D D');
    return s;
  }

  function splitSpeakSentences(text){
    var raw = String(text || '').replace(/\s+/g, ' ').trim();
    if(!raw) return [];
    var protectedText = raw
      .replace(/\bPh\.D\./gi, 'Ph\uE000D\uE000')
      .replace(/\b([A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ])\.(?=\s+(?:[A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ]\.|[A-ZÁÉÍÓÚÑÜÀ-ÖØ-Þ][a-zà-öø-ÿ]{2,}))/g, '$1\uE000')
      .replace(/\b(Br|Bro|Brs|Hno|Hnos|Dra|Dr|Fr|St|Mr|Mrs|Ms|Sr|Sra)\./gi, function(m){
        return m.slice(0, -1) + '\uE000';
      });
    var parts = protectedText.match(/[^。！？.!?]+(?:[。！？.!?]|$)/g) || [protectedText];
    return parts.map(function(p){
      return p.replace(/\uE000/g, '.').trim();
    }).filter(Boolean);
  }

  function guessContentLang(text, fallback){
    var s = String(text || '');
    if(/[\u4e00-\u9fff]/.test(s)) return 'zh';
    if(/[ÁÉÍÓÚÑÜáéíóúñü]/.test(s) || /\b(el|la|los|las|de|del|y|en|como|fue|es)\b/i.test(s)) return 'es';
    if(/\b(ang|ng|sa|mga|si|ni|ay|noong)\b/i.test(s)) return 'fil';
    return fallback || 'en';
  }

  function ensureVoiceStatus(){
    if(voiceStatusEl || !document.body) return voiceStatusEl;
    voiceStatusEl = el('div', {
      id:'slSpeakStatus',
      className:'sl-speak-status',
      role:'status',
      'aria-live':'polite',
      hidden:true
    });
    document.body.appendChild(voiceStatusEl);
    return voiceStatusEl;
  }

  function showVoiceMissing(lang){
    ensureVoiceStatus();
    if(!voiceStatusEl) return;
    var msg = t('settings.voiceMissing', 'No matching voice is installed for this language.');
    voiceStatusEl.textContent = msg + (lang ? ' (' + lang + ')' : '');
    voiceStatusEl.hidden = false;
    voiceMissingSticky = true;
  }

  function showVoiceFallback(lang){
    ensureVoiceStatus();
    if(!voiceStatusEl) return;
    var msg = t('settings.voiceFallback', 'No matching voice is installed for this language; using another voice.');
    voiceStatusEl.textContent = msg + (lang ? ' (' + lang + ')' : '');
    voiceStatusEl.hidden = false;
    voiceMissingSticky = true;
  }

  function hideVoiceStatus(){
    if(voiceMissingSticky) return;
    if(voiceStatusEl) voiceStatusEl.hidden = true;
  }

  function ensureStopBtn(){
    if(stopBtn || !document.body) return stopBtn;
    stopBtn = el('button', {
      type:'button',
      id:'slSpeakStop',
      className:'sl-speak-stop',
      hidden:true
    });
    slI(stopBtn, 'settings.stopReading', 'Stop reading', 'aria-label');
    stopBtn.textContent = t('settings.stopReading', 'Stop reading');
    stopBtn.addEventListener('click', function(e){
      e.preventDefault();
      stopSpeak();
    });
    document.body.appendChild(stopBtn);
    return stopBtn;
  }

  function ensureStartBtn(){
    if(startBtn || !document.body) return startBtn;
    startBtn = el('button', {
      type:'button',
      id:'slSpeakStart',
      className:'sl-speak-stop sl-speak-start',
      hidden:true
    });
    slI(startBtn, 'settings.readAloud', 'Read aloud', 'aria-label');
    startBtn.textContent = t('settings.readAloud', 'Read aloud');
    startBtn.addEventListener('click', function(e){
      e.preventDefault();
      var job = pendingSpeak;
      pendingSpeak = null;
      startBtn.hidden = true;
      if(job && job.chunks && job.chunks.length) speakChunks(job.chunks);
      else if(job && job.text) speak(job.text, job.opts || {});
    });
    document.body.appendChild(startBtn);
    return startBtn;
  }

  function hideSpeakChrome(){
    if(stopBtn) stopBtn.hidden = true;
    if(startBtn) startBtn.hidden = true;
  }

  function stopSpeak(){
    speakWatch += 1;
    utterance = null;
    speakQueue = [];
    pendingSpeak = null;
    clearVoiceWait();
    voiceMissingSticky = false;
    if(voiceStatusEl) voiceStatusEl.hidden = true;
    try{ var s = getSynth(); if(s) s.cancel(); }catch(e){}
    hideSpeakChrome();
  }

  function waitForVoices(watch){
    if(watch !== speakWatch) return;
    if(voiceWaitTimer && voiceWaitWatch === watch) return;
    clearVoiceWait();
    voiceWaitWatch = watch;
    ensureStopBtn();
    if(stopBtn) stopBtn.hidden = false;
    if(startBtn) startBtn.hidden = true;
    var resume = function(){
      if(watch !== speakWatch) return;
      if(!voiceOn()){ stopSpeak(); return; }
      if(voicesList().length){
        clearVoiceWait();
        speakNext(watch);
        return;
      }
      clearVoiceWait();
      voiceWaitWatch = watch;
      try{ voiceWaitTimer = window.setTimeout(resume, 1200); }catch(e){}
    };
    try{ voiceWaitTimer = window.setTimeout(resume, 1200); }catch(e){ resume(); }
  }

  function showStartForChunks(chunks){
    if(!voiceOn()) return;
    pendingSpeak = { chunks: chunks.slice() };
    ensureStartBtn();
    if(startBtn){
      slI(startBtn, 'settings.readAloud', 'Read aloud', 'aria-label');
      startBtn.textContent = t('settings.readAloud', 'Read aloud');
      startBtn.hidden = false;
    }
    if(stopBtn) stopBtn.hidden = true;
  }

  function showStartFor(text, opts){
    if(!voiceOn()) return;
    pendingSpeak = { text:text, opts:opts || {} };
    ensureStartBtn();
    if(startBtn){
      slI(startBtn, 'settings.readAloud', 'Read aloud', 'aria-label');
      startBtn.textContent = t('settings.readAloud', 'Read aloud');
      startBtn.hidden = false;
    }
    if(stopBtn) stopBtn.hidden = true;
  }

  function speakNext(watch){
    if(watch !== speakWatch) return;
    var synth = getSynth();
    if(!synth || !voiceOn()){ stopSpeak(); return; }
    if(!speakQueue.length){
      utterance = null;
      clearVoiceWait();
      hideSpeakChrome();
      return;
    }
    if(!voicesList().length){
      waitForVoices(watch);
      return;
    }
    clearVoiceWait();
    var chunk = speakQueue.shift();
    var prefer = String((chunk && chunk.lang) || '').trim();
    var incoming = String((chunk && chunk.text) || '').replace(/\s+/g, ' ').trim();
    var raw = chunk && chunk.normalized ? incoming : speakNormalize(incoming, prefer);
    if(!raw){
      speakNext(watch);
      return;
    }
    var forceFallback = !!(chunk && chunk.forceFallback);
    var langVoice = (!forceFallback && prefer) ? pickVoice(prefer, true) : null;
    var voice = langVoice || pickVoice(prefer, false);
    if(prefer && !langVoice && voice){
      if(!voiceMissingSticky) showVoiceFallback(prefer);
    }else if(!prefer || langVoice){
      hideVoiceStatus();
    }
    if(prefer && !voice){
      if(!voiceMissingSticky) showVoiceFallback(prefer);
    }
    var held = {
      text: raw,
      lang: prefer,
      normalized: true,
      forceFallback: forceFallback || !langVoice,
      retried: !!(chunk && chunk.retried)
    };
    var u = new SpeechSynthesisUtterance(raw);
    u.rate = voiceRateNum();
    if(voice){
      u.voice = voice;
      u.lang = voice.lang || prefer || document.documentElement.lang || 'en';
    }else{
      u.lang = document.documentElement.lang || 'en';
    }
    u.onend = function(){
      if(watch !== speakWatch || utterance !== u) return;
      utterance = null;
      speakNext(watch);
    };
    u.onerror = function(ev){
      if(watch !== speakWatch || utterance !== u) return;
      utterance = null;
      var err = ev && ev.error;
      if(err === 'not-allowed'){
        showStartForChunks([held].concat(speakQueue));
        speakQueue = [];
        hideSpeakChrome();
        return;
      }
      if(err === 'interrupted' || err === 'canceled' || err === 'language-unavailable' || err === 'voice-unavailable' || err === 'synthesis-failed'){
        if(!held.retried || !held.forceFallback){
          speakQueue.unshift({
            text: held.text,
            lang: held.lang,
            normalized: true,
            forceFallback: true,
            retried: true
          });
          window.setTimeout(function(){
            if(watch !== speakWatch) return;
            speakNext(watch);
          }, 80);
          return;
        }
      }
      speakNext(watch);
    };
    utterance = u;
    ensureStopBtn();
    if(stopBtn) stopBtn.hidden = false;
    if(startBtn) startBtn.hidden = true;
    try{ synth.speak(u); }catch(e){
      showStartForChunks([held].concat(speakQueue));
      speakQueue = [];
      hideSpeakChrome();
      return;
    }
    window.setTimeout(function(){
      if(watch !== speakWatch || utterance !== u) return;
      try{
        if(synth.speaking || synth.pending) return;
      }catch(e){ return; }
      showStartForChunks([held].concat(speakQueue));
      speakQueue = [];
      utterance = null;
    }, 400);
  }

  function speakChunks(chunks){
    var synth = getSynth();
    if(!synth || !voiceOn()) return;
    var list = (Array.isArray(chunks) ? chunks : []).map(function(c){
      if(typeof c === 'string') return { text: c, lang: '', normalized: false };
      return {
        text: String((c && c.text) || ''),
        lang: String((c && c.lang) || ''),
        normalized: !!(c && c.normalized),
        forceFallback: !!(c && c.forceFallback),
        retried: !!(c && c.retried)
      };
    }).filter(function(c){ return c.text && c.text.trim(); });
    if(!list.length) return;
    stopSpeak();
    speakQueue = list.slice();
    pendingSpeak = null;
    var watch = speakWatch;
    window.setTimeout(function(){
      if(watch !== speakWatch) return;
      speakNext(watch);
    }, 60);
  }

  function speak(text, opts){
    opts = opts || {};
    var prefer = String(opts.lang || '').trim();
    var sentences = splitSpeakSentences(speakNormalize(text, prefer));
    if(!sentences.length) return;
    speakChunks(sentences.map(function(s){ return { text: s, lang: prefer, normalized: true }; }));
  }

  function speakArtifact(title, desc){
    var a = String(title || '').trim();
    var b = String(desc || '').trim();
    if(b && a && b.indexOf(a) === 0) speak(b);
    else speak([a, b].filter(Boolean).join('. '));
  }

  function buildPresidentSpeakChunks(info){
    info = info || {};
    var ui = String(info.lang || '').trim() || (typeof window.pmLang === 'function' ? window.pmLang() : '') || 'en';
    var voiceLang = speechLangTag(ui);
    var chunks = [];
    function push(text, lang){
      var tag = lang || voiceLang;
      var s = String(text || '').trim();
      if(!s) return;
      splitSpeakSentences(speakNormalize(s, tag)).forEach(function(part){
        chunks.push({ text: part, lang: tag, normalized: true });
      });
    }
    push(info.name, voiceLang);
    push(info.nickname, voiceLang);
    push(info.years, voiceLang);
    push(info.historyHeading || info.infoHeading, voiceLang);
    push(info.bio, voiceLang);
    push(info.referencesHeading, voiceLang);
    var refs = Array.isArray(info.references) ? info.references : (info.references ? [info.references] : []);
    refs.forEach(function(ref){
      push(ref, 'en-US');
    });
    return chunks;
  }

  function speakPresident(info){
    speakChunks(buildPresidentSpeakChunks(info));
  }

  window.slSpeak = speak;
  window.slSpeakArtifact = speakArtifact;
  window.slSpeakPresident = speakPresident;
  window.slSpeakStop = stopSpeak;
  window.slSpeakOn = voiceOn;
  window.slSpeakNormalize = speakNormalize;
  window.slSplitSpeakSentences = splitSpeakSentences;
  window.slSpeechLangTag = speechLangTag;
  window.slBuildPresidentSpeakChunks = buildPresidentSpeakChunks;
  window.addEventListener('pagehide', stopSpeak);
  window.addEventListener('beforeunload', stopSpeak);
  function bindVoices(){
    if(voicesBound) return;
    var synth = getSynth();
    if(!synth) return;
    voicesBound = true;
    var onVoices = function(){
      if(!voicesList().length) return;
      if(voiceWaitWatch && voiceWaitWatch === speakWatch && speakQueue.length && !utterance){
        clearVoiceWait();
        speakNext(speakWatch);
      }
    };
    try{
      if(typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', onVoices);
      else synth.onvoiceschanged = onVoices;
      if(typeof synth.getVoices === 'function') synth.getVoices();
    }catch(e){}
  }
  bindVoices();

  try{
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(){
      var s = load();
      if(s.theme === 'system') apply(s);
    });
  }catch(e){}

  function t(key, fallback){
    if(typeof window.pmLookup === 'function'){
      var v = window.pmLookup(key);
      if(v != null && String(v)) return String(v);
    }
    return fallback;
  }

  function slI(node, key, fallback, attr){
    if(!node || !key) return;
    node.setAttribute('data-sl-i', key);
    if(attr){
      node.setAttribute('data-sl-i-attr', attr);
      node.setAttribute(attr, t(key, fallback));
    }else{
      node.textContent = t(key, fallback);
    }
  }

  var LANG_LABEL_FALLBACK = {
    en:'English', fil:'Filipino', es:'Spanish', zh:'Chinese'
  };

  function paintSettings(){
    var cur = document.querySelector('[data-sl-lang-current]');
    if(cur){
      var code = typeof window.pmLang === 'function' ? window.pmLang() : load().lang;
      if(LANGS.indexOf(code) < 0) code = load().lang;
      if(LANGS.indexOf(code) < 0) code = 'en';
      slI(cur, 'settings.lang.' + code, LANG_LABEL_FALLBACK[code] || 'English');
      document.querySelectorAll('#sl-lang-list [role="option"]').forEach(function(opt){
        opt.setAttribute('aria-selected', opt.getAttribute('data-value') === code ? 'true' : 'false');
      });
    }
    document.querySelectorAll('[data-sl-i]').forEach(function(node){
      var key = node.getAttribute('data-sl-i');
      var attr = node.getAttribute('data-sl-i-attr');
      var fallback = attr ? (node.getAttribute(attr) || '') : node.textContent;
      var v = t(key, fallback);
      if(attr) node.setAttribute(attr, v);
      if(!attr) node.textContent = v;
      else if(!node.querySelector('svg, img')) node.textContent = v;
    });
    document.querySelectorAll('.settings-text-a').forEach(function(cap){
      cap.textContent = 'Aa';
    });
  }

  function langDropdown(value, onChange){
    var set = el('fieldset', { className:'settings-row settings-lang' });
    var legendEl = el('legend', { id:'slLangLegend' });
    slI(legendEl, 'settings.language', 'Language');
    set.appendChild(legendEl);
    var wrap = el('div', { className:'settings-lang-dd', id:'slLangDd' });
    var btn = el('button', {
      type:'button',
      className:'settings-lang-btn',
      id:'sl-lang-btn',
      'aria-haspopup':'listbox',
      'aria-expanded':'false',
      'aria-controls':'sl-lang-list',
      'aria-labelledby':'slLangLegend sl-lang-btn'
    });
    var btnLabel = el('span', { 'data-sl-lang-current':'' });
    var code = LANGS.indexOf(value) >= 0 ? value : 'en';
    slI(btnLabel, 'settings.lang.' + code, LANG_LABEL_FALLBACK[code] || 'English');
    var chevron = el('span', { className:'settings-lang-chevron', 'aria-hidden':'true' }, '▾');
    btn.append(btnLabel, chevron);
    var list = el('ul', {
      id:'sl-lang-list',
      className:'settings-lang-list',
      role:'listbox',
      tabindex:'-1',
      'aria-labelledby':'slLangLegend',
      hidden:true
    });
    var opts = [
      { value:'en', key:'settings.lang.en', label:'English' },
      { value:'fil', key:'settings.lang.fil', label:'Filipino' },
      { value:'es', key:'settings.lang.es', label:'Spanish' },
      { value:'zh', key:'settings.lang.zh', label:'Chinese' }
    ];
    function close(){
      list.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
    function open(){
      list.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      var selected = list.querySelector('[aria-selected="true"]') || list.querySelector('[role="option"]');
      if(selected && selected.focus) selected.focus();
    }
    function choose(next){
      close();
      onChange(next);
      slI(btnLabel, 'settings.lang.' + next, LANG_LABEL_FALLBACK[next] || 'English');
      list.querySelectorAll('[role="option"]').forEach(function(opt){
        opt.setAttribute('aria-selected', opt.getAttribute('data-value') === next ? 'true' : 'false');
      });
    }
    opts.forEach(function(opt){
      var li = el('li', {
        role:'option',
        tabindex:'-1',
        className:'settings-lang-opt',
        'data-value':opt.value,
        'aria-selected': opt.value === code ? 'true' : 'false'
      });
      var span = el('span');
      slI(span, opt.key, opt.label);
      li.appendChild(span);
      li.addEventListener('click', function(e){
        e.preventDefault();
        e.stopPropagation();
        choose(opt.value);
      });
      list.appendChild(li);
    });
    btn.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      if(list.hidden) open(); else close();
    });
    btn.addEventListener('keydown', function(e){
      if(e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        if(list.hidden) open();
      }else if(e.key === 'Escape'){
        close();
      }
    });
    list.addEventListener('keydown', function(e){
      var items = Array.prototype.slice.call(list.querySelectorAll('[role="option"]'));
      var i = items.indexOf(document.activeElement);
      if(e.key === 'Escape'){
        e.preventDefault();
        close();
        btn.focus();
      }else if(e.key === 'ArrowDown'){
        e.preventDefault();
        if(i < items.length - 1) items[i + 1].focus();
        else if(items[0]) items[0].focus();
      }else if(e.key === 'ArrowUp'){
        e.preventDefault();
        if(i > 0) items[i - 1].focus();
        else if(items.length) items[items.length - 1].focus();
      }else if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        if(i >= 0) choose(items[i].getAttribute('data-value'));
      }else if(e.key === 'Home'){
        e.preventDefault();
        if(items[0]) items[0].focus();
      }else if(e.key === 'End'){
        e.preventDefault();
        if(items.length) items[items.length - 1].focus();
      }
    });
    document.addEventListener('click', function(e){
      if(!wrap.contains(e.target)) close();
    });
    wrap.append(btn, list);
    set.appendChild(wrap);
    return set;
  }

  function el(tag, attrs, text){
    var node = document.createElement(tag);
    if(attrs){
      Object.keys(attrs).forEach(function(k){
        if(attrs[k] == null || attrs[k] === false) return;
        if(k === 'className') node.className = attrs[k];
        else node.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      });
    }
    if(text != null) node.textContent = text;
    return node;
  }

  function radios(name, legend, options, value, onChange){
    var set = el('fieldset', { className:'settings-row' });
    var legendEl = el('legend');
    if(legend && legend.key) slI(legendEl, legend.key, legend.fallback);
    else legendEl.textContent = legend;
    set.appendChild(legendEl);
    var wrap = el('div', { className:'settings-choices' });
    options.forEach(function(opt){
      var id = name + '-' + String(opt.value).replace('.', '-');
      var label = el('label', { className:'settings-choice' });
      var input = el('input', { type:'radio', name:name, id:id, value:String(opt.value) });
      input.checked = String(opt.value) === String(value);
      function select(){
        wrap.querySelectorAll('input').forEach(function(other){
          other.checked = other === input;
        });
        onChange(opt.value);
      }
      label.addEventListener('click', function(e){
        e.preventDefault();
        select();
      });
      if(opt.key){
        var span = el('span');
        slI(span, opt.key, opt.label);
        label.append(input, span);
      }else{
        label.append(input, document.createTextNode(opt.label));
      }
      wrap.appendChild(label);
    });
    set.appendChild(wrap);
    return set;
  }

  function textSizeControl(value, onChange){
    var set = el('fieldset', { className:'settings-row' });
    var legendEl = el('legend', { id:'slTextSizeLegend' });
    slI(legendEl, 'settings.textSize', 'Text size');
    set.appendChild(legendEl);
    var row = el('div', { className:'settings-text-slider' });
    row.appendChild(el('span', { className:'settings-text-a settings-text-a--sm', 'aria-hidden':'true' }, 'Aa'));
    var idx = TEXT_STEPS.indexOf(value);
    if(idx < 0) idx = TEXT_STEPS.indexOf(100);
    var input = el('input', {
      type:'range',
      className:'settings-text-range',
      id:'sl-text',
      name:'sl-text',
      min:'0',
      max:String(TEXT_STEPS.length - 1),
      step:'1',
      value:String(idx),
      'aria-labelledby':'slTextSizeLegend'
    });
    slI(input, 'settings.textSize', 'Text size', 'aria-label');
    function commit(){
      var scale = TEXT_STEPS[Number(input.value)] || 100;
      onChange(scale);
    }
    input.addEventListener('input', commit);
    input.addEventListener('change', commit);
    row.appendChild(input);
    row.appendChild(el('span', { className:'settings-text-a settings-text-a--lg', 'aria-hidden':'true' }, 'Aa'));
    set.appendChild(row);
    return set;
  }

  function voiceSwitch(value, onChange){
    var row = el('div', { className:'settings-row settings-switch-row' });
    var hit = el('label', { className:'settings-switch-hit', for:'sl-voice' });
    var label = el('span', { id:'slVoiceLabel', className:'settings-switch-label' });
    slI(label, 'settings.readAloud', 'Read aloud');
    var sw = el('span', { className:'settings-switch' });
    var input = el('input', {
      type:'checkbox',
      id:'sl-voice',
      name:'sl-voice',
      role:'switch',
      'aria-labelledby':'slVoiceLabel',
      'aria-checked': value === 'on' ? 'true' : 'false'
    });
    input.checked = value === 'on';
    var ui = el('span', { className:'settings-switch-ui', 'aria-hidden':'true' });
    function sync(){
      var on = !!input.checked;
      input.setAttribute('aria-checked', on ? 'true' : 'false');
      onChange(on ? 'on' : 'off');
    }
    input.addEventListener('change', sync);
    sw.append(input, ui);
    hit.append(label, sw);
    row.appendChild(hit);
    return row;
  }

  function placeGear(btn){
    var barRight = document.querySelector('.bar-right');
    if(barRight){
      var menu = document.getElementById('menuBtn');
      if(menu) barRight.insertBefore(btn, menu);
      else barRight.appendChild(btn);
      return;
    }
    var kgEnd = document.querySelector('.kg-chrome-end');
    if(kgEnd){ kgEnd.appendChild(btn); return; }
    var scanEnd = document.querySelector('.scan-chrome-end');
    if(scanEnd){ scanEnd.appendChild(btn); return; }
    var presEnd = document.querySelector('.pres-chrome-end');
    if(presEnd){ presEnd.appendChild(btn); return; }
    var top = document.querySelector('.top');
    if(top){ top.appendChild(btn); return; }
    btn.classList.add('settings-btn--float');
    document.body.appendChild(btn);
  }

  function mount(){
    if(document.getElementById('settingsPanel')) return;
    var state = load();

    var btn = el('button', {
      type:'button',
      className:'settings-btn',
      'aria-expanded':'false',
      'aria-controls':'settingsPanel'
    });
    slI(btn, 'settings.title', 'Settings', 'aria-label');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10.2 2.5h3.6l.32 2.18c.64.2 1.24.5 1.78.88l2.1-.84 1.8 3.12-1.78 1.38c.1.56.16 1.14.16 1.74s-.06 1.18-.16 1.74l1.78 1.38-1.8 3.12-2.1-.84a7.5 7.5 0 0 1-1.78.88l-.32 2.18h-3.6l-.32-2.18a7.5 7.5 0 0 1-1.78-.88l-2.1.84-1.8-3.12 1.78-1.38A7.6 7.6 0 0 1 6.7 12c0-.6.06-1.18.16-1.74L5.08 8.88l1.8-3.12 2.1.84c.54-.38 1.14-.68 1.78-.88l.32-2.18ZM12 9.3A2.7 2.7 0 1 0 12 14.7 2.7 2.7 0 0 0 12 9.3Z"/></svg>';
    placeGear(btn);

    var backdrop = el('div', { className:'settings-backdrop', 'aria-hidden':'true' });
    var panel = el('div', {
      id:'settingsPanel',
      className:'settings-panel',
      role:'dialog',
      'aria-labelledby':'settingsTitle',
      'aria-hidden':'true'
    });
    var head = el('div', { className:'settings-head' });
    var titleEl = el('h2', { id:'settingsTitle' });
    slI(titleEl, 'settings.title', 'Settings');
    head.appendChild(titleEl);
    var closeBtn = el('button', { type:'button', className:'settings-close' });
    slI(closeBtn, 'settings.close', 'Close settings', 'aria-label');
    closeBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12 19 6.4 17.6 5 12 10.6 6.4 5Z"/></svg>';
    head.appendChild(closeBtn);
    panel.appendChild(head);
    panel.appendChild(radios('sl-theme', { key:'settings.theme', fallback:'Theme' }, [
      { value:'light', key:'settings.light', label:'Light' },
      { value:'dark', key:'settings.dark', label:'Dark' },
      { value:'system', key:'settings.system', label:'System' }
    ], state.theme, function(value){
      var next = load();
      next.theme = value;
      save(next);
      apply(next);
    }));
    panel.appendChild(textSizeControl(state.textScale, function(scale){
      var next = load();
      next.textScale = scale;
      next.text = textToken(scale);
      save(next);
      apply(next);
    }));

    if(window.I18N_ENABLED){
      panel.appendChild(langDropdown(state.lang, function(value){
        var next = load();
        next.lang = value;
        save(next);
        apply(next);
        if(typeof window.applyLang === 'function') window.applyLang(value);
        paintSettings();
      }));
    }

    var readSlot = el('div', { id:'settingsReadAloud', className:'settings-readaloud' });
    if(speechOk()){
      bindVoices();
      var speedRow = radios('sl-voice-rate', { key:'settings.speed', fallback:'Speed' }, [
        { value:'0.8', label:'0.8' },
        { value:'1', label:'1' },
        { value:'1.2', label:'1.2' }
      ], state.voiceRate, function(value){
        var next = load();
        next.voiceRate = value;
        save(next);
        apply(next);
      });
      speedRow.classList.add('settings-readaloud-speed');
      function showSpeed(on){
        speedRow.classList.toggle('is-on', on);
        speedRow.setAttribute('aria-hidden', on ? 'false' : 'true');
      }
      readSlot.appendChild(voiceSwitch(state.voice, function(value){
        var next = load();
        next.voice = value;
        save(next);
        apply(next);
        showSpeed(value === 'on');
        if(value !== 'on') stopSpeak();
      }));
      showSpeed(state.voice === 'on');
      readSlot.appendChild(speedRow);
    }else{
      readSlot.hidden = true;
    }
    panel.appendChild(readSlot);
    panel.appendChild(el('div', { id:'settingsPwa', className:'settings-pwa' }));

    var reset = el('button', { type:'button', className:'settings-reset' });
    slI(reset, 'settings.reset', 'Reset settings');
    reset.addEventListener('click', function(){
      try{ localStorage.removeItem(KEY); }catch(e){}
      try{ localStorage.setItem('pm-lang', 'en'); }catch(e){}
      var next = defaults();
      apply(next);
      panel.querySelectorAll('input[name="sl-theme"]').forEach(function(input){
        input.checked = input.value === next.theme;
      });
      var textInput = panel.querySelector('input[name="sl-text"]');
      if(textInput){
        var resetIdx = TEXT_STEPS.indexOf(next.textScale);
        textInput.value = String(resetIdx < 0 ? TEXT_STEPS.indexOf(100) : resetIdx);
      }
      var voiceInput = panel.querySelector('input[name="sl-voice"]');
      if(voiceInput){
        voiceInput.checked = next.voice === 'on';
        voiceInput.setAttribute('aria-checked', next.voice === 'on' ? 'true' : 'false');
      }
      panel.querySelectorAll('input[name="sl-voice-rate"]').forEach(function(input){
        input.checked = input.value === next.voiceRate;
      });
      var langLabel = panel.querySelector('[data-sl-lang-current]');
      if(langLabel){
        slI(langLabel, 'settings.lang.' + next.lang, LANG_LABEL_FALLBACK[next.lang] || 'English');
      }
      panel.querySelectorAll('#sl-lang-list [role="option"]').forEach(function(opt){
        opt.setAttribute('aria-selected', opt.getAttribute('data-value') === next.lang ? 'true' : 'false');
      });
      var langList = panel.querySelector('#sl-lang-list');
      var langBtn = panel.querySelector('#sl-lang-btn');
      if(langList) langList.hidden = true;
      if(langBtn) langBtn.setAttribute('aria-expanded', 'false');
      if(typeof window.applyLang === 'function') window.applyLang(next.lang, true);
      paintSettings();
      var speed = panel.querySelector('.settings-readaloud-speed');
      if(speed){
        speed.classList.toggle('is-on', next.voice === 'on');
        speed.setAttribute('aria-hidden', next.voice === 'on' ? 'false' : 'true');
      }
      stopSpeak();
    });
    panel.appendChild(reset);
    document.body.append(backdrop, panel);
    ensureStopBtn();
    document.dispatchEvent(new CustomEvent('sl-settings-ready'));

    function setOpen(open){
      panel.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-open', open);
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      backdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if(open){
        var title = document.getElementById('settingsTitle');
        if(title) title.setAttribute('tabindex', '-1');
        if(title && title.focus) title.focus();
      }else if(btn.focus){
        btn.focus();
      }
    }

    btn.addEventListener('click', function(e){
      e.preventDefault();
      e.stopPropagation();
      setOpen(!panel.classList.contains('is-open'));
    });
    closeBtn.addEventListener('click', function(){ setOpen(false); });
    backdrop.addEventListener('click', function(){ setOpen(false); });
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && panel.classList.contains('is-open')) setOpen(false);
    });
    document.addEventListener('langchange', paintSettings);
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
