(function(){
  var KEY = 'sl-settings';
  var root = document.documentElement;

  function defaults(){
    return { theme:'system', text:'normal' };
  }

  function load(){
    try{
      var raw = localStorage.getItem(KEY);
      if(!raw) return defaults();
      var o = JSON.parse(raw);
      var theme = o.theme === 'light' || o.theme === 'dark' ? o.theme : 'system';
      var text = o.text === 'large' ? 'large' : 'normal';
      return { theme:theme, text:text };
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
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-text', s.text === 'large' ? 'large' : 'normal');
    var meta = document.getElementById('theme-color-meta');
    if(meta) meta.setAttribute('content', theme === 'dark' ? '#122018' : '#F7F4EF');
    var cs = document.querySelector('meta[name="color-scheme"]');
    if(cs) cs.setAttribute('content', theme === 'dark' ? 'dark' : 'light');
    document.dispatchEvent(new CustomEvent('sl-settings', { detail:s }));
  }

  apply(load());

  try{
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(){
      var s = load();
      if(s.theme === 'system') apply(s);
    });
  }catch(e){}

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

  function radios(name, legendText, options, value, onChange){
    var set = el('fieldset', { className:'settings-row' });
    set.appendChild(el('legend', null, legendText));
    var wrap = el('div', { className:'settings-choices' });
    options.forEach(function(opt){
      var id = name + '-' + opt.value;
      var label = el('label', { className:'settings-choice', for:id });
      var input = el('input', { type:'radio', name:name, id:id, value:opt.value });
      input.checked = opt.value === value;
      input.addEventListener('change', function(){
        if(input.checked) onChange(opt.value);
      });
      label.append(input, document.createTextNode(opt.label));
      wrap.appendChild(label);
    });
    set.appendChild(wrap);
    return set;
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
    var scanLang = document.querySelector('.scan-lang');
    if(scanLang){
      var scanWrap = el('div', { className:'scan-chrome-end' });
      scanLang.replaceWith(scanWrap);
      scanWrap.append(scanLang, btn);
      return;
    }
    var presLang = document.querySelector('.pres-lang');
    if(presLang){
      var presWrap = el('div', { className:'pres-chrome-end' });
      presLang.replaceWith(presWrap);
      presWrap.append(presLang, btn);
      return;
    }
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
    btn.setAttribute('aria-label', 'Settings');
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
    panel.appendChild(el('h2', { id:'settingsTitle' }, 'Settings'));
    panel.appendChild(radios('sl-theme', 'Theme', [
      { value:'light', label:'Light' },
      { value:'dark', label:'Dark' },
      { value:'system', label:'System' }
    ], state.theme, function(value){
      var next = load();
      next.theme = value;
      save(next);
      apply(next);
    }));
    panel.appendChild(radios('sl-text', 'Text size', [
      { value:'normal', label:'Normal' },
      { value:'large', label:'Large' }
    ], state.text, function(value){
      var next = load();
      next.text = value;
      save(next);
      apply(next);
    }));

    if(window.I18N_ENABLED){
      var langRow = el('fieldset', { className:'settings-row', id:'settingsLang' });
      langRow.appendChild(el('legend', null, 'Language'));
      var select = el('select', { id:'settingsLangSelect', className:'settings-select' });
      var langs = [
        { value:'en', label:'English' },
        { value:'fil', label:'Filipino' },
        { value:'es', label:'Spanish' },
        { value:'fr', label:'French' },
        { value:'zh', label:'Chinese' },
        { value:'ko', label:'Korean' },
        { value:'ja', label:'Japanese' }
      ];
      langs.forEach(function(opt){
        select.appendChild(el('option', { value:opt.value }, opt.label));
      });
      select.value = typeof window.pmLang === 'function' ? window.pmLang() : 'en';
      select.addEventListener('change', function(){
        if(typeof window.applyLang === 'function') window.applyLang(select.value);
      });
      langRow.appendChild(select);
      panel.appendChild(langRow);
    }

    panel.appendChild(el('div', { id:'settingsReadAloud', className:'settings-readaloud' }));
    panel.appendChild(el('div', { id:'settingsPwa', className:'settings-pwa' }));

    var reset = el('button', { type:'button', className:'settings-reset' }, 'Reset settings');
    reset.addEventListener('click', function(){
      try{ localStorage.removeItem(KEY); }catch(e){}
      var next = defaults();
      apply(next);
      panel.querySelectorAll('input[name="sl-theme"]').forEach(function(input){
        input.checked = input.value === next.theme;
      });
      panel.querySelectorAll('input[name="sl-text"]').forEach(function(input){
        input.checked = input.value === next.text;
      });
    });
    panel.appendChild(reset);
    document.body.append(backdrop, panel);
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
    backdrop.addEventListener('click', function(){ setOpen(false); });
    document.addEventListener('keydown', function(e){
      if(e.key === 'Escape' && panel.classList.contains('is-open')) setOpen(false);
    });
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
