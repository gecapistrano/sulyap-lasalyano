/* President profile — catalog-backed by ?id= / /presidents/:slug / #hash */
import { createModelStage, prefetchCatalogModel } from './scan/model-stage.js?v=26';
import { catalogModelSrc, hasVendoredCatalogModel } from './catalog-models.js?v=9';
import { loadCatalog as loadCatalogFile } from './catalog-data.mjs?v=2';
import { relatedGroups, paintOwnerYear, renderRelatedSection, compareModelFirst } from './related-panel.js?v=13';
import {
  cachedCatalogTranslation,
  localizePresidentName,
  translateCatalogText,
} from './catalog-translate.mjs?v=3';

(function () {
  var FALLBACK = '/';
  var PHOTO_V = '3';
  var MAX_LIVE_STAGES = 6;

  var KNOWN_SLUGS = {
    'br. rafael s. donato, fsc': 'br-donato',
    'br. rafael s. donato fsc': 'br-donato',
    'br. gus boquer, fsc': 'br-gus',
    'br. gus boquer fsc': 'br-gus',
    'br. augustine l. boquer, fsc, edd': 'br-gus',
    'br. augustine l. boquer fsc, edd': 'br-gus',
    'br. augustine l. boquer fsc edd': 'br-gus',
    'br. andrew b. gonzalez, fsc': 'br-andrew',
    'br. andrew b. gonzalez fsc': 'br-andrew',
    'br. andrew b. gonzales, fsc': 'br-andrew',
    'br. andrew b. gonzales fsc': 'br-andrew',
    'br. rolando v. dizon, fsc': 'br-rolly',
    'br. rolando v. dizon fsc': 'br-rolly',
    'br. rolando r. dizon, fsc': 'br-rolly',
    'br. rolando r. dizon fsc': 'br-rolly',
    'br. armin a. luistro, fsc': 'br-armin',
    'br. armin a. luistro fsc': 'br-armin',
    'dr. carmelita r. quebengco': 'dr-quebengco',
    'dr. carmelita i. quebengco': 'dr-quebengco',
    'br. geminiano m. buenaventura, fsc': 'br-mawel',
    'br. geminiano m. buenaventura fsc': 'br-mawel',
    'br. manuel r. pajarillo, fsc': 'br-mawel',
    'br. manuel r. pajarillo fsc': 'br-mawel',
    'br. francisco "sockie" dela rosa vi, fsc': 'br-sockie',
    'br. francisco "sockie" dela rosa vi fsc': 'br-sockie',
    'br. francisco sockie dela rosa vi, fsc': 'br-sockie',
    'br. francisco sockie dela rosa vi fsc': 'br-sockie',
    'br. francisco dela rosa vi': 'br-sockie',
    'br. francisco dela rosa vi, fsc': 'br-sockie',
    'br. francisco dela rosa vi fsc': 'br-sockie',
    'br. iñigo riola, fsc': 'br-inigo',
    'br. iñigo riola fsc': 'br-inigo',
    'br. inigo riola, fsc': 'br-inigo',
    'br. inigo riola fsc': 'br-inigo',
    'br. iñigo r. riola, fsc edd': 'br-inigo',
    'br. iñigo r. riola fsc edd': 'br-inigo',
    'br. inigo r. riola, fsc edd': 'br-inigo',
    'br. inigo r. riola fsc edd': 'br-inigo'
  };

  /**
   * Hall fallbacks when the catalog is offline.
   * Slugs match assets/presidents/<slug>.jpg and catalog-graph.mjs.
   */
  var PRESIDENTS = {
    'br-inigo': {
      display: 'Br. Iñigo',
      fullName: 'Br. Iñigo R. Riola, FSC EdD',
      nickname: 'BIR',
      file: 'br-inigo.jpg',
      years: '2025–Present'
    },
    'br-andrew': {
      display: 'Br. Andrew',
      fullName: 'Br. Andrew B. Gonzalez FSC',
      nickname: 'Andy',
      file: 'br-andrew.jpg',
      years: '1987–1991; 1994–1998'
    },
    'br-armin': {
      display: 'Br. Armin',
      fullName: 'Br. Armin A. Luistro FSC',
      nickname: 'BAL',
      file: 'br-armin.jpg',
      years: '2004–2006'
    },
    'br-donato': {
      display: 'Br. Donato',
      fullName: 'Br. Rafael S. Donato FSC',
      nickname: 'Rafe',
      file: 'br-donato.jpg',
      years: '1991–1994'
    },
    'br-gus': {
      display: 'Br. Gus',
      fullName: 'Br. Augustine L. Boquer FSC, EdD',
      nickname: 'Gus',
      file: 'br-gus.jpg',
      years: '2007–2022'
    },
    'br-mawel': {
      display: 'Br. Mawel',
      fullName: 'Br. Manuel R. Pajarillo FSC',
      nickname: 'Mawel',
      file: 'br-mawel.jpg',
      years: '2006–2007'
    },
    'br-rolly': {
      display: 'Br. Roly',
      fullName: 'Br. Rolando R. Dizon FSC',
      nickname: 'Roly',
      file: 'br-rolly.jpg',
      years: '1998–2003'
    },
    'br-sockie': {
      display: 'Br. Sockie',
      fullName: 'Br. Francisco dela Rosa VI FSC',
      nickname: 'Sockie',
      file: 'br-sockie.jpg',
      years: '2022–2025'
    },
    'dr-quebengco': {
      display: 'Dr. Quebengco',
      fullName: 'Dr. Carmelita I. Quebengco',
      nickname: 'Dr. Q',
      file: 'dr-quebengco.jpg',
      years: '2003–2004'
    }
  };

  function t(key, fallback) {
    if (typeof window.pmLookup === 'function') {
      var v = window.pmLookup(key);
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return fallback;
  }

  function text(value) {
    return String(value == null ? '' : value).trim();
  }

  function isEmbed() {
    try { return new URLSearchParams(location.search).get('embed') === '1'; } catch (e) { return false; }
  }

  function normalizeName(value) {
    return text(value)
      .toLowerCase()
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, ' ');
  }

  function asciiSlugPart(value) {
    return text(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  }

  function slugifyPresident(name) {
    var known = KNOWN_SLUGS[normalizeName(name)];
    if (known) return known;
    var raw = text(name);
    var isDr = /^(Dr\.)/i.test(raw);
    var cleaned = raw.replace(/,?\s*FSC\.?$/i, '').replace(/^(Br\.|Bro\.|Brother|Dr\.)\s+/i, '');
    var bits = cleaned.split(/\s+/).filter(Boolean);
    var last = asciiSlugPart(bits[bits.length - 1] || cleaned || 'president') || 'president';
    return (isDr ? 'dr' : 'br') + '-' + last;
  }

  function resolveId() {
    try {
      var params = new URLSearchParams(location.search);
      var q = (params.get('id') || params.get('slug') || '').trim().toLowerCase();
      if (q) return q.replace(/\.html?$/, '');
    } catch (e) {}
    try {
      var path = location.pathname || '';
      var m = path.match(/\/presidents\/([^/]+)\/?$/i);
      if (m) return decodeURIComponent(m[1]).replace(/\.html?$/i, '').toLowerCase();
    } catch (e) {}
    try {
      var hash = (location.hash || '').replace(/^#/, '').trim().toLowerCase();
      if (hash) return hash.replace(/\.html?$/, '');
    } catch (e) {}
    return '';
  }

  function photoUrl(file) {
    return '/assets/presidents/' + file + '?v=' + PHOTO_V;
  }

  function currentLang() {
    return (typeof window.pmLang === 'function' && window.pmLang()) || 'en';
  }

  function goBack() {
    try {
      sessionStorage.setItem('sl_home_ready', '1');
    } catch (e) {}
    location.assign(FALLBACK);
  }

  var lightboxLastFocus = null;
  var lightboxClosing = false;
  var lightboxStage = null;
  var lightboxItem = null;
  var itemTiles = [];
  var itemObserver = null;
  var prefetchObserver = null;
  var currentArtifacts = [];
  var currentPresident = null;
  var currentId = '';
  var catalogCache = null;
  var catalogPromise = null;
  var orderedIds = [];
  var navLock = false;
  var copyGen = 0;
  var speakGen = 0;
  var searchQuery = '';
  var searchOpen = false;
  var searchTimer = 0;
  var filterGen = 0;

  function prefersReducedMotion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function finishLightboxClose(dlg) {
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    lightboxClosing = false;
    if (dlg) dlg.classList.remove('is-closing');
    if (dlg && dlg.open) {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }
    if (lightboxStage) {
      lightboxStage.pause();
      lightboxStage.show({ modelUrl: '' });
    }
    renderRelatedSection(document.getElementById('presLightboxRelated'), { code: '', groups: [] });
    observeTiles();
    lightboxItem = null;
    if (lightboxLastFocus && typeof lightboxLastFocus.focus === 'function') {
      try { lightboxLastFocus.focus(); } catch (e) {}
    }
    lightboxLastFocus = null;
  }

  function closeLightbox() {
    var dlg = document.getElementById('presLightbox');
    if (!dlg || !dlg.open || lightboxClosing) return;
    if (prefersReducedMotion()) {
      finishLightboxClose(dlg);
      return;
    }
    lightboxClosing = true;
    dlg.classList.add('is-closing');
    var done = false;
    function end() {
      if (done) return;
      done = true;
      dlg.removeEventListener('animationend', onEnd);
      finishLightboxClose(dlg);
    }
    function onEnd(e) {
      if (e && e.target !== dlg) return;
      end();
    }
    dlg.addEventListener('animationend', onEnd);
    setTimeout(end, 320);
  }

  function ensureLightboxStage() {
    var host = document.getElementById('presLightboxStage');
    if (!host) return null;
    if (!lightboxStage) lightboxStage = createModelStage(host);
    return lightboxStage;
  }

  function findArtifactRow(code) {
    var needle = text(code).toUpperCase();
    var rows = catalogCache && catalogCache.artifacts;
    if (!needle || !Array.isArray(rows)) return null;
    var i;
    for (i = 0; i < rows.length; i++) {
      if (text(rows[i] && (rows[i].id_code || rows[i].rd_code)).toUpperCase() === needle) return rows[i];
    }
    return null;
  }

  function paintLightboxCaption(item) {
    var copy = document.getElementById('presLightboxCopy');
    var relatedHost = document.getElementById('presLightboxRelated');
    if (!copy || !item) return;
    copy.replaceChildren();
    paintOwnerYear({
      t: t,
      owner: item.owner,
      year: item.year,
      title: item.title,
      description: item.description,
      presEl: document.getElementById('presLightboxPresident'),
      yearEl: document.getElementById('presLightboxYear'),
      photoEl: document.getElementById('presLightboxPhoto'),
      wrapEl: document.getElementById('presLightboxOwner')
    });
    var code = document.createElement('strong');
    code.className = 'pres-item-code';
    code.textContent = item.code || '';
    copy.appendChild(code);
    var sameCopy = item.title && item.description && item.description.indexOf(item.title) === 0;
    if (item.title && !sameCopy) {
      var title = document.createElement('span');
      title.className = 'pres-lightbox-title';
      title.textContent = item.title;
      copy.appendChild(title);
    }
    if (item.description) {
      var desc = document.createElement('span');
      desc.className = 'pres-lightbox-desc';
      desc.textContent = item.description;
      copy.appendChild(desc);
    }
    renderRelatedSection(relatedHost, {
      t: t,
      code: item.code,
      createStage: createModelStage,
      groups: relatedGroups({
        code: item.code,
        title: item.title,
        owner: item.owner,
        year: item.year,
        tags: item.tagObjs || item.tags,
        type: item.type,
        country: item.country,
        subtitle: item.subtitle
      }, catalogCache && catalogCache.artifacts, t),
      onOpen: function (nextCode) {
        var row = findArtifactRow(nextCode);
        if (row) openLightbox(artifactItem(row));
      }
    });
  }

  function openLightbox(item) {
    var dlg = document.getElementById('presLightbox');
    var closeBtn = document.getElementById('presLightboxClose');
    var stage = ensureLightboxStage();
    if (!dlg || !item) return;
    if (lightboxClosing) finishLightboxClose(dlg);
    if (itemObserver) itemObserver.disconnect();
    itemTiles.forEach(function (tile) {
      if (tile.stage) {
        tile.stage.dispose();
        tile.stage = null;
      }
    });
    dlg.classList.remove('is-closing');
    lightboxLastFocus = document.activeElement;
    lightboxItem = item;
    paintLightboxCaption(item);
    if (typeof window.slSpeakArtifact === 'function') window.slSpeakArtifact(item.title, item.description);
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
    if (stage) {
      stage.resume();
      stage.resize();
      if (item.modelUrl) stage.show({ modelUrl: item.modelUrl });
      else stage.show({ modelUrl: '' });
    }
    var figure = dlg.querySelector('.pres-lightbox-figure');
    if (figure) figure.scrollTop = 0;
    if (closeBtn) closeBtn.focus();
  }

  function bindLightboxChrome() {
    var dlg = document.getElementById('presLightbox');
    var closeBtn = document.getElementById('presLightboxClose');
    var figure = dlg && dlg.querySelector('.pres-lightbox-figure');
    if (closeBtn) {
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        closeLightbox();
      });
    }
    if (figure) {
      figure.addEventListener('click', function (e) {
        e.stopPropagation();
      });
    }
    if (dlg) {
      dlg.addEventListener('click', function (e) {
        if (e.target === dlg) closeLightbox();
      });
      dlg.addEventListener('cancel', function (e) {
        e.preventDefault();
        closeLightbox();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var dlg = document.getElementById('presLightbox');
      if (dlg && dlg.open) {
        closeLightbox();
        return;
      }
      if (searchQuery) {
        clearSearch(true);
        return;
      }
      if (searchOpen) setSearchOpen(false);
    });
    window.__slBackStack = window.__slBackStack || [];
    window.__slBackStack.push(function () {
      var dlg = document.getElementById('presLightbox');
      if (!dlg || !dlg.open) return false;
      closeLightbox();
      return true;
    });
  }

  function tagLabels(row) {
    var tags = row && row.tags;
    if (!Array.isArray(tags)) return [];
    return tags.map(function (tag) {
      if (!tag) return '';
      if (typeof tag === 'string') return tag;
      return text(tag.label || tag.slug || tag.name);
    }).filter(Boolean);
  }

  function normalizeSearch(value) {
    return text(value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/["'`“”‘’]/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function artifactItem(row) {
    var code = text(row && (row.id_code || row.rd_code)).toUpperCase();
    var title = text(row && row.title) || text(row && row.subtitle) || code;
    var description = text(row && row.description);
    var tags = tagLabels(row);
    return {
      code: code,
      title: title,
      description: description,
      tags: tags,
      tagObjs: row && row.tags,
      owner: text(row && row.owner_name),
      type: text(row && row.artifact_type),
      country: text(row && row.country_of_origin),
      subtitle: text(row && row.subtitle),
      modelUrl: hasVendoredCatalogModel(code) ? catalogModelSrc(row && row.model_url, code) : '',
      year: text(row && row.year_acquired),
      searchText: normalizeSearch([
        code,
        title,
        description,
        tags.join(' '),
        text(row && row.subtitle),
        text(row && row.artifact_type),
        text(row && row.country_of_origin),
        text(row && row.year_acquired)
      ].join(' '))
    };
  }

  function disposeItemTiles() {
    if (itemObserver) {
      itemObserver.disconnect();
      itemObserver = null;
    }
    if (prefetchObserver) {
      prefetchObserver.disconnect();
      prefetchObserver = null;
    }
    itemTiles.forEach(function (tile) {
      if (tile.stage) {
        tile.stage.dispose();
        tile.stage = null;
      }
    });
    itemTiles = [];
  }

  function liveStageCount() {
    return itemTiles.filter(function (tile) { return tile.stage; }).length;
  }

  function releaseOldestStage() {
    var i;
    for (i = 0; i < itemTiles.length; i++) {
      if (itemTiles[i].stage && !itemTiles[i].inView) {
        itemTiles[i].stage.dispose();
        itemTiles[i].stage = null;
        return true;
      }
    }
    return false;
  }

  function ensureTileStage(tile) {
    if (!tile || !tile.modelUrl || !tile.stageEl) return;
    if (tile.stage) {
      tile.stage.resume();
      tile.stage.resize();
      return;
    }
    while (liveStageCount() >= MAX_LIVE_STAGES && releaseOldestStage()) {}
    if (liveStageCount() >= MAX_LIVE_STAGES) return;
    tile.stage = createModelStage(tile.stageEl, { sparkles: false });
    tile.stage.show({ modelUrl: tile.modelUrl });
  }

  function observeTiles() {
    if (itemObserver) itemObserver.disconnect();
    if (typeof IntersectionObserver !== 'function') {
      itemTiles.forEach(function (tile) {
        tile.inView = true;
        ensureTileStage(tile);
      });
      return;
    }
    if (prefetchObserver) prefetchObserver.disconnect();
    prefetchObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var tile = itemTiles.filter(function (item) { return item.article === entry.target; })[0];
        if (tile) prefetchCatalogModel(tile.modelUrl);
      });
    }, { rootMargin: '720px 0px', threshold: 0.01 });
    itemObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var tile = itemTiles.filter(function (item) { return item.article === entry.target; })[0];
        if (!tile) return;
        tile.inView = entry.isIntersecting;
        if (entry.isIntersecting) {
          prefetchCatalogModel(tile.modelUrl);
          var index = itemTiles.indexOf(tile);
          if (index >= 0 && itemTiles[index + 1]) prefetchCatalogModel(itemTiles[index + 1].modelUrl);
          ensureTileStage(tile);
        } else if (tile.stage) {
          tile.stage.dispose();
          tile.stage = null;
        }
      });
    }, { rootMargin: '120px 0px', threshold: 0.12 });
    itemTiles.forEach(function (tile) {
      itemObserver.observe(tile.article);
      if (tile.modelUrl) prefetchObserver.observe(tile.article);
    });
  }

  function tileHaystack(tile) {
    var hay = (tile.item && tile.item.searchText) || '';
    if (tile.titleEl) hay += ' ' + normalizeSearch(tile.titleEl.textContent);
    if (tile.descEl) hay += ' ' + normalizeSearch(tile.descEl.textContent);
    return hay;
  }

  function tileMatches(tile, query) {
    if (!query) return true;
    var tokens = query.split(' ').filter(Boolean);
    var hay = tileHaystack(tile);
    var i;
    for (i = 0; i < tokens.length; i++) {
      if (hay.indexOf(tokens[i]) === -1) return false;
    }
    return true;
  }

  function captureRects() {
    var map = new Map();
    itemTiles.forEach(function (tile) {
      if (tile.article.hidden) return;
      map.set(tile, tile.article.getBoundingClientRect());
    });
    return map;
  }

  function playFlip(first) {
    itemTiles.forEach(function (tile) {
      var el = tile.article;
      if (el.hidden) return;
      var from = first.get(tile);
      if (!from) {
        el.classList.add('is-search-in');
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            el.classList.remove('is-search-in');
          });
        });
        return;
      }
      var to = el.getBoundingClientRect();
      var dx = from.left - to.left;
      var dy = from.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.classList.add('is-flipping');
      el.style.transition = 'none';
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      requestAnimationFrame(function () {
        el.style.transition = '';
        el.style.transform = '';
      });
      var done = function () {
        el.classList.remove('is-flipping');
        el.style.transform = '';
        el.removeEventListener('transitionend', done);
      };
      el.addEventListener('transitionend', done);
      setTimeout(done, 520);
    });
  }

  function paintSearchEmpty(noMatches) {
    var empty = document.getElementById('presEmpty');
    var grid = document.getElementById('presMasonry');
    if (!empty) return;
    if (noMatches) {
      empty.hidden = false;
      empty.setAttribute('data-i', 'pres.searchNone');
      empty.textContent = t('pres.searchNone', 'No memorabilia match this search.');
      if (grid) grid.hidden = true;
      return;
    }
    if (empty.getAttribute('data-i') === 'pres.searchNone') {
      empty.hidden = true;
    }
    if (grid && itemTiles.length) grid.hidden = false;
  }

  function applySearch(raw, animate) {
    var query = normalizeSearch(raw);
    searchQuery = text(raw);
    var clearBtn = document.getElementById('presSearchClear');
    if (clearBtn) clearBtn.hidden = !searchQuery;
    var input = document.getElementById('presSearchInput');
    if (input && input.getAttribute('aria-label') !== t('pres.searchLabel', 'Search memorabilia')) {
      input.setAttribute('aria-label', t('pres.searchLabel', 'Search memorabilia'));
      input.placeholder = t('pres.searchPh', 'Search code, title, description, or tags');
    }

    if (!itemTiles.length) {
      paintSearchEmpty(false);
      return;
    }

    var matches = [];
    var hide = [];
    itemTiles.forEach(function (tile) {
      if (tileMatches(tile, query)) matches.push(tile);
      else hide.push(tile);
    });

    var gen = ++filterGen;
    var reduced = !animate || prefersReducedMotion();
    var first = reduced ? null : captureRects();

    matches.forEach(function (tile) {
      tile.article.classList.remove('is-search-out');
    });

    function commit() {
      if (gen !== filterGen) return;
      hide.forEach(function (tile) {
        tile.article.hidden = true;
        tile.article.classList.remove('is-search-out', 'is-flipping', 'is-search-in');
        tile.article.style.transform = '';
        tile.article.style.transition = '';
        if (tile.stage) {
          tile.stage.dispose();
          tile.stage = null;
        }
      });
      matches.forEach(function (tile) {
        tile.article.hidden = false;
        tile.article.classList.remove('is-search-out');
      });
      paintSearchEmpty(!!query && !matches.length);
      if (first) playFlip(first);
      observeTiles();
    }

    if (reduced) {
      commit();
      return;
    }

    hide.forEach(function (tile) {
      if (!tile.article.hidden) tile.article.classList.add('is-search-out');
    });
    setTimeout(commit, hide.length ? 220 : 0);
  }

  function setSearchOpen(open) {
    var panel = document.getElementById('presSearch');
    var btn = document.getElementById('presSearchToggle');
    var input = document.getElementById('presSearchInput');
    searchOpen = !!open;
    if (panel) {
      panel.hidden = !searchOpen;
      panel.classList.toggle('is-open', searchOpen);
    }
    if (btn) btn.setAttribute('aria-expanded', searchOpen ? 'true' : 'false');
    if (searchOpen && input) {
      input.setAttribute('aria-label', t('pres.searchLabel', 'Search memorabilia'));
      input.placeholder = t('pres.searchPh', 'Search code, title, description, or tags');
      requestAnimationFrame(function () { input.focus(); });
    }
  }

  function setSearchAvailable(on) {
    var toggle = document.getElementById('presSearchToggle');
    if (toggle) toggle.hidden = !on;
    if (!on) {
      setSearchOpen(false);
      searchQuery = '';
      var input = document.getElementById('presSearchInput');
      if (input) input.value = '';
      var clearBtn = document.getElementById('presSearchClear');
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  function clearSearch(animate) {
    var input = document.getElementById('presSearchInput');
    if (input) input.value = '';
    applySearch('', animate);
    if (searchOpen && input) input.focus();
  }

  function scheduleSearch(value) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      applySearch(value, true);
    }, 140);
  }

  function bindSearch() {
    var toggle = document.getElementById('presSearchToggle');
    var form = document.getElementById('presSearch');
    var input = document.getElementById('presSearchInput');
    var clearBtn = document.getElementById('presSearchClear');
    if (toggle) {
      toggle.addEventListener('click', function () {
        setSearchOpen(!searchOpen);
      });
    }
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        clearTimeout(searchTimer);
        applySearch(input ? input.value : '', true);
      });
    }
    if (input) {
      input.addEventListener('input', function () {
        scheduleSearch(input.value);
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        clearSearch(true);
      });
    }
  }

  function paintItemCopy(tile, title, description) {
    var shownTitle = title || (tile.item && tile.item.title) || '';
    var shownDesc = description || (tile.item && tile.item.description) || '';
    var sameCopy = shownTitle && shownDesc && shownDesc.indexOf(shownTitle) === 0;
    if (tile.titleEl) {
      tile.titleEl.textContent = shownTitle;
      tile.titleEl.hidden = !shownTitle || sameCopy;
    }
    if (tile.descEl) {
      tile.descEl.textContent = shownDesc;
      tile.descEl.hidden = !shownDesc;
    }
  }

  function translateItemTile(tile) {
    var lang = currentLang();
    var title = tile.item.title;
    var desc = tile.item.description;
    if (lang === 'en') {
      paintItemCopy(tile, title, desc);
      return;
    }
    var cachedTitle = title ? cachedCatalogTranslation(title) : '';
    var cachedDesc = desc ? cachedCatalogTranslation(desc) : '';
    paintItemCopy(tile, cachedTitle || title, cachedDesc || desc);
    Promise.all([
      title ? translateCatalogText(title) : Promise.resolve(''),
      desc ? translateCatalogText(desc) : Promise.resolve('')
    ]).then(function (pair) {
      if (currentLang() !== lang) return;
      paintItemCopy(tile, pair[0] || title, pair[1] || desc);
      if (lightboxItem && lightboxItem.code === tile.item.code) {
        lightboxItem = Object.assign({}, tile.item, {
          title: pair[0] || title,
          description: pair[1] || desc
        });
        paintLightboxCaption(lightboxItem);
      }
    });
  }

  function buildMasonry(id, pres, artifacts, pending) {
    var grid = document.getElementById('presMasonry');
    var empty = document.getElementById('presEmpty');
    if (!grid) return;
    disposeItemTiles();
    grid.innerHTML = '';
    grid.hidden = false;

    if (pending) {
      setSearchAvailable(false);
      if (empty) {
        empty.hidden = false;
        empty.setAttribute('data-i', 'pres.memoriesLoading');
        empty.textContent = t('pres.memoriesLoading', 'Loading memorabilia…');
      }
      grid.hidden = true;
      return;
    }

    var items = (artifacts || []).map(artifactItem).filter(function (item) {
      return item.code;
    });
    items.sort(compareModelFirst);

    if (!items.length) {
      setSearchAvailable(false);
      grid.hidden = true;
      if (empty) {
        empty.hidden = false;
        empty.setAttribute('data-i', 'pres.memoriesEmpty');
        empty.textContent = t(
          'pres.memoriesEmpty',
          'There are no registered memorabilia for this president yet.'
        );
      }
      return;
    }

    if (empty) empty.hidden = true;
    setSearchAvailable(true);

    items.forEach(function (item) {
      var article = document.createElement('article');
      article.className = 'pres-masonry-item pres-item';
      article.setAttribute('role', 'listitem');
      article.tabIndex = 0;
      article.setAttribute(
        'aria-label',
        (item.code ? item.code + '. ' : '') + (item.title || t('pres.itemOpen', 'View 3D model'))
      );

      var stageEl = document.createElement('div');
      stageEl.className = 'pres-item-stage';
      stageEl.setAttribute('aria-hidden', 'true');

      var copy = document.createElement('div');
      copy.className = 'pres-item-copy';

      var codeEl = document.createElement('p');
      codeEl.className = 'pres-item-code';
      var codeStrong = document.createElement('strong');
      codeStrong.textContent = item.code;
      codeEl.appendChild(codeStrong);

      var titleEl = document.createElement('h4');
      titleEl.className = 'pres-item-title';
      titleEl.textContent = item.title;

      var descEl = document.createElement('p');
      descEl.className = 'pres-item-desc';
      descEl.textContent = item.description;
      var sameCopy = item.title && item.description && item.description.indexOf(item.title) === 0;
      titleEl.hidden = !item.title || sameCopy;
      descEl.hidden = !item.description;

      copy.appendChild(codeEl);
      copy.appendChild(titleEl);
      copy.appendChild(descEl);
      if (item.modelUrl) {
        article.appendChild(stageEl);
      } else {
        article.classList.add('pres-item--copy');
        article.removeAttribute('tabIndex');
      }
      article.appendChild(copy);

      if (item.modelUrl) {
        function openThis() {
          openLightbox(item);
        }
        article.addEventListener('pointerenter', function () {
          prefetchCatalogModel(item.modelUrl);
        });
        article.addEventListener('focus', function () {
          prefetchCatalogModel(item.modelUrl);
        });
        article.addEventListener('click', openThis);
        article.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openThis();
          }
        });
      } else {
        article.style.cursor = 'default';
      }

      grid.appendChild(article);
      var tile = {
        article: article,
        stageEl: stageEl,
        titleEl: titleEl,
        descEl: descEl,
        item: item,
        modelUrl: item.modelUrl,
        stage: null,
        inView: false
      };
      itemTiles.push(tile);
      translateItemTile(tile);
    });

    observeTiles();
    if (searchQuery) {
      var input = document.getElementById('presSearchInput');
      if (input && !input.value) input.value = searchQuery;
      setSearchOpen(true);
      applySearch(searchQuery, false);
    }
  }

  function afterPageTx(cb) {
    var called = false;
    function run() {
      if (called) return;
      called = true;
      document.removeEventListener('sl-page-tx-in', run);
      cb();
    }
    var root = document.documentElement;
    var waiting = root.classList.contains('pres-booting') ||
      (root.classList.contains('page-tx-from') && !root.classList.contains('page-tx-in'));
    if (waiting) {
      document.addEventListener('sl-page-tx-in', run);
      setTimeout(run, 9000);
      return;
    }
    run();
  }

  var bootAt = (window.performance && performance.now) ? performance.now() : Date.now();
  var bootRevealed = false;
  var profilePainted = false;

  function clearPresBoot() {
    var root = document.documentElement;
    var overlay = document.getElementById('slNavLoad');
    root.classList.remove('pres-booting', 'page-tx-from', 'page-tx-leave', 'pres-leaving');
    if (document.body) document.body.classList.remove('is-booting');
    if (overlay) {
      overlay.classList.add('is-out');
      overlay.classList.remove('is-on');
      overlay.setAttribute('aria-hidden', 'true');
    }
  }

  function waitForImage(img, ms) {
    return new Promise(function (resolve) {
      var settled = false;
      function done() {
        if (settled) return;
        settled = true;
        resolve();
      }
      if (!img || !img.getAttribute('src')) {
        done();
        return;
      }
      if (img.complete && img.naturalWidth) {
        done();
        return;
      }
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, ms || 2200);
    });
  }

  function revealPresBoot() {
    if (bootRevealed) {
      clearPresBoot();
      return;
    }
    bootRevealed = true;
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    var wait = prefersReducedMotion() ? 0 : Math.max(0, 420 - (now - bootAt));
    window.setTimeout(function () {
      window.__presReady = true;
      clearPresBoot();
      if (typeof window.slRevealPage === 'function') window.slRevealPage();
      else {
        try { document.dispatchEvent(new CustomEvent('sl-pres-ready')); } catch (e) {}
      }
    }, wait);
  }

  function playProfileEnter() {
    var profile = document.getElementById('presProfile');
    if (!profile || profile.hidden) return;
    profile.classList.remove('is-in', 'is-leaving');
    void profile.offsetWidth;
    profile.classList.remove('is-pending');
    profile.classList.add('is-in');
  }

  function showMissing() {
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    speakGen += 1;
    var missing = document.getElementById('presMissing');
    var profile = document.getElementById('presProfile');
    if (missing) missing.hidden = false;
    if (profile) profile.hidden = true;
    document.title = t('pres.missing', 'President not found.') + ' — Sulyap Lasalyano';
    revealPresBoot();
  }

  function setText(id, value, hideEmpty) {
    var el = document.getElementById(id);
    if (!el) return;
    var next = text(value);
    if (next) {
      el.textContent = next;
      el.removeAttribute('data-i');
    }
    if (hideEmpty) el.hidden = !next;
  }

  function headingName(pres) {
    return localizePresidentName(pres.fullName || pres.realName || pres.display);
  }

  function paintReferences(list) {
    var refs = Array.isArray(list) ? list.map(text).filter(Boolean) : [];
    if (!refs.length) return null;
    var wrap = document.createElement('div');
    wrap.className = 'pres-refs';
    var heading = document.createElement('button');
    heading.type = 'button';
    heading.className = 'pres-refs-title';
    heading.setAttribute('data-i', 'pres.references');
    heading.textContent = t('pres.references', 'References');
    heading.setAttribute('aria-label', t('pres.references', 'References'));
    heading.addEventListener('click', function (ev) {
      ev.preventDefault();
      if (typeof window.slSpeak !== 'function') return;
      if (typeof window.slSpeakOn === 'function' && !window.slSpeakOn()) return;
      window.slSpeak(refs.join('. '), { lang: 'en' });
    });
    var ol = document.createElement('ol');
    ol.className = 'pres-refs-list';
    for (var i = 0; i < refs.length; i += 1) {
      var li = document.createElement('li');
      li.textContent = refs[i];
      ol.appendChild(li);
    }
    wrap.appendChild(heading);
    wrap.appendChild(ol);
    return wrap;
  }

  function contentVoiceLang(displayed, source) {
    var ui = currentLang();
    if (ui === 'en') return 'en';
    var shown = text(displayed);
    var src = text(source);
    if (src && shown && shown === src) return 'en';
    return ui;
  }

  function queuePresidentSpeak(sourceBio) {
    var gen = (speakGen += 1);
    var id = currentId;
    window.requestAnimationFrame(function () {
      if (gen !== speakGen || currentId !== id) return;
      if (typeof window.slSpeakPresident !== 'function') return;
      if (typeof window.slSpeakOn === 'function' && !window.slSpeakOn()) return;
      var nameEl = document.getElementById('presDisplay');
      var nickEl = document.getElementById('presNickname');
      var yearsEl = document.getElementById('presYears');
      var hist = document.getElementById('presHistory');
      var body = hist && hist.querySelector('.pres-info-body');
      var bio = body ? text(body.textContent) : text(hist && hist.textContent);
      if (hist && hist.querySelector('.pres-refs') && !body) bio = '';
      window.slSpeakPresident({
        name: text(nameEl && nameEl.textContent),
        nickname: nickEl && !nickEl.getAttribute('data-i') ? text(nickEl.textContent) : '',
        years: text(yearsEl && yearsEl.textContent),
        bio: bio,
        lang: contentVoiceLang(bio, sourceBio)
      });
    });
  }

  function paintHistory(bio, refs, shouldSpeak) {
    var el = document.getElementById('presHistory');
    if (!el) return;
    var source = text(bio);
    var placeholder =
      'A short biography and bibliography will appear here. [Placeholder pending curatorial research.]';
    var speak = shouldSpeak !== false;
    el.replaceChildren();
    if (!source || source === placeholder) {
      el.setAttribute('data-i', 'pres.bioSoon');
      el.textContent = t('pres.bioSoon', 'Biography coming soon.');
      if (speak) queuePresidentSpeak(source);
      return;
    }
    el.removeAttribute('data-i');
    var body = document.createElement('p');
    body.className = 'pres-info-body';
    var refsNode = paintReferences(refs);
    var lang = currentLang();
    if (lang === 'en') {
      body.textContent = source;
      el.appendChild(body);
      if (refsNode) el.appendChild(refsNode);
      if (speak) queuePresidentSpeak(source);
      return;
    }
    var cached = cachedCatalogTranslation(source);
    body.textContent = cached || source;
    el.appendChild(body);
    if (refsNode) el.appendChild(refsNode);
    if (speak) queuePresidentSpeak(source);
    if (cached) return;
    var gen = (copyGen += 1);
    translateCatalogText(source).then(function (out) {
      if (gen !== copyGen) return;
      if (currentLang() !== lang) return;
      var next = out || source;
      if (text(body.textContent) === text(next)) return;
      body.textContent = next;
      if (speak) queuePresidentSpeak(source);
    });
  }

  function termStartYear(value) {
    var m = String(value || '').match(/(\d{4})/);
    return m ? Number(m[1]) : 0;
  }

  function buildOrderedIds(rows) {
    var byId = {};
    Object.keys(PRESIDENTS).forEach(function (id) {
      byId[id] = termStartYear(PRESIDENTS[id].years);
    });
    (rows || []).forEach(function (row) {
      var id = slugifyPresident(row && row.name);
      if (!id) return;
      var year = termStartYear(row.service);
      if (year) byId[id] = year;
      else if (byId[id] == null) byId[id] = 9999;
    });
    orderedIds = Object.keys(byId).sort(function (a, b) {
      var diff = (byId[a] || 0) - (byId[b] || 0);
      return diff || a.localeCompare(b);
    });
  }

  function neighborId(delta) {
    var i = orderedIds.indexOf(currentId);
    if (i < 0) return '';
    return orderedIds[i + delta] || '';
  }

  function findCatalogPresident(id) {
    if (!catalogCache) return null;
    return (catalogCache.presidents || []).filter(function (row) {
      return slugifyPresident(row.name) === id;
    })[0] || null;
  }

  function updateNavChrome() {
    var prev = document.getElementById('presPrev');
    var next = document.getElementById('presNext');
    var prevId = neighborId(-1);
    var nextId = neighborId(1);
    if (prev) {
      prev.disabled = !prevId;
      prev.setAttribute('aria-label', t('pres.prev', 'Previous president'));
    }
    if (next) {
      next.disabled = !nextId;
      next.setAttribute('aria-label', t('pres.next', 'Next president'));
    }
  }

  function playSlide(dir) {
    var profile = document.getElementById('presProfile');
    if (!profile || !dir) return;
    profile.classList.add('is-swapping');
    if (prefersReducedMotion()) {
      profile.classList.remove('is-fade-out', 'is-fade-in');
      return;
    }
    void profile.offsetWidth;
    profile.classList.add('is-fade-in');
    profile.classList.remove('is-fade-out');
    function done(e) {
      if (e && e.target !== profile) return;
      if (e && e.animationName && e.animationName !== 'pres-fade-in') return;
      profile.classList.remove('is-fade-in');
      profile.removeEventListener('animationend', done);
    }
    profile.addEventListener('animationend', done);
  }

  function resetSearchUi() {
    searchQuery = '';
    var input = document.getElementById('presSearchInput');
    if (input) input.value = '';
    var clearBtn = document.getElementById('presSearchClear');
    if (clearBtn) clearBtn.hidden = true;
    setSearchOpen(false);
  }

  function presidentHref(id) {
    var href = '/president.html?id=' + encodeURIComponent(id);
    if (isEmbed()) href += '&embed=1';
    return href;
  }

  function goToPresident(id, dir, fromPop) {
    if (!id || id === currentId || navLock) return;
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    speakGen += 1;
    var dlg = document.getElementById('presLightbox');
    if (dlg && dlg.open) finishLightboxClose(dlg);
    navLock = true;
    window.setTimeout(function () { navLock = false; }, 400);
    resetSearchUi();
    currentId = id;
    if (!fromPop) {
      try { history.replaceState({ pres: id }, '', presidentHref(id)); } catch (err) {}
    }
    function paint() {
      try { window.scrollTo(0, 0); } catch (err) {}
      var row = findCatalogPresident(id);
      var artifacts = catalogCache ? artifactsFor(mergePresident(id, row), catalogCache.artifacts) : [];
      showProfile(id, mergePresident(id, row), artifacts, !catalogCache, dir);
      if (!catalogCache) {
        loadCatalog(id).then(function (cat) {
          if (currentId !== id) return;
          if (!cat.president && !PRESIDENTS[id]) return;
          showProfile(id, mergePresident(id, cat.president), artifactsFor(mergePresident(id, cat.president), cat.artifacts), false, 0);
        }).catch(function () {});
      }
    }
    var profile = document.getElementById('presProfile');
    if (profile && dir && !prefersReducedMotion()) {
      profile.classList.add('is-swapping', 'is-fade-out');
      var faded = false;
      function afterOut(e) {
        if (faded) return;
        if (e && e.target && e.target !== profile) return;
        if (e && e.animationName && e.animationName !== 'pres-fade-out') return;
        faded = true;
        profile.removeEventListener('animationend', afterOut);
        paint();
      }
      profile.addEventListener('animationend', afterOut);
      window.setTimeout(afterOut, 180);
      return;
    }
    if (profile && dir) profile.classList.add('is-swapping');
    paint();
  }

  function bindPresidentNav() {
    var prev = document.getElementById('presPrev');
    var next = document.getElementById('presNext');
    if (prev) {
      prev.addEventListener('click', function () {
        goToPresident(neighborId(-1), -1, false);
      });
    }
    if (next) {
      next.addEventListener('click', function () {
        goToPresident(neighborId(1), 1, false);
      });
    }

    var startX = 0;
    var startY = 0;
    var tracking = false;
    var trackPointer = -1;
    var swallowClick = false;
    var shell = document.querySelector('.pres-shell');
    function ignoreSwipe(target) {
      return !!(target && target.closest && target.closest('input, textarea, select, .pres-search, .pres-lightbox, .pres-nav, a, button'));
    }
    if (shell) {
      shell.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (ignoreSwipe(e.target)) return;
        var dlg = document.getElementById('presLightbox');
        if (dlg && dlg.open) return;
        tracking = true;
        trackPointer = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
      });
      shell.addEventListener('pointerup', function (e) {
        if (!tracking || e.pointerId !== trackPointer) return;
        tracking = false;
        trackPointer = -1;
        var dx = e.clientX - startX;
        var dy = e.clientY - startY;
        if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        swallowClick = true;
        if (dx < 0) goToPresident(neighborId(1), 1, false);
        else goToPresident(neighborId(-1), -1, false);
      });
      shell.addEventListener('pointercancel', function (e) {
        if (e.pointerId !== trackPointer) return;
        tracking = false;
        trackPointer = -1;
      });
      document.addEventListener('click', function (e) {
        if (!swallowClick) return;
        swallowClick = false;
        e.preventDefault();
        e.stopPropagation();
      }, true);
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var dlg = document.getElementById('presLightbox');
      if (dlg && dlg.open) return;
      if (e.key === 'ArrowLeft') goToPresident(neighborId(-1), -1, false);
      if (e.key === 'ArrowRight') goToPresident(neighborId(1), 1, false);
    });

    window.addEventListener('popstate', function () {
      document.documentElement.classList.remove('pres-leaving', 'page-tx-leave');
      var id = resolveId();
      if (!id) {
        goBack();
        return;
      }
      var i = orderedIds.indexOf(id);
      var cur = orderedIds.indexOf(currentId);
      var dir = 0;
      if (i >= 0 && cur >= 0) dir = i > cur ? 1 : i < cur ? -1 : 0;
      goToPresident(id, dir, true);
    });
  }

  function showProfile(id, pres, artifacts, pending, dir) {
    var firstPaint = !profilePainted;
    var missing = document.getElementById('presMissing');
    var profile = document.getElementById('presProfile');
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    speakGen += 1;
    if (missing) missing.hidden = true;
    if (profile) {
      if (firstPaint) {
        profile.classList.add('is-pending');
        profile.classList.remove('is-in');
      }
      profile.hidden = false;
    }
    profilePainted = true;

    var display = document.getElementById('presDisplay');
    if (display) display.textContent = headingName(pres);

    var yearsEl = document.getElementById('presYears');
    if (yearsEl) {
      yearsEl.textContent = pres.years || '';
      yearsEl.hidden = !pres.years;
    }

    var photo = document.getElementById('presPhoto');
    if (photo) {
      photo.src = pres.photo || photoUrl(pres.file || id + '.jpg');
      photo.alt = headingName(pres);
      photo.onerror = function () {
        photo.onerror = null;
        photo.src = photoUrl(pres.file || id + '.jpg');
      };
    }

    currentId = id;
    currentPresident = pres;
    currentArtifacts = artifacts || [];
    setText('presNickname', pres.nickname);
    paintHistory(pres.biography, pres.references, !pending);
    updateNavChrome();
    if (!firstPaint) playSlide(dir);

    document.title = headingName(pres) + ' — Sulyap Lasalyano';

    var meta = document.querySelector('meta[name="description"]');
    if (meta) {
      var yearsBit = pres.years ? ' (' + pres.years + ')' : '';
      meta.setAttribute(
        'content',
        headingName(pres) +
          yearsBit +
          ' — Presidents’ Memorabilia profile at Sulyap Lasalyano.'
      );
    }

    buildMasonry(id, pres, artifacts, pending);
    revealPresBoot();
    if (!firstPaint) return;
    afterPageTx(function () {
      if (prefersReducedMotion()) {
        var ready = document.getElementById('presProfile');
        if (ready) {
          ready.classList.remove('is-pending');
          ready.classList.add('is-in');
        }
        return;
      }
      requestAnimationFrame(playProfileEnter);
    });
  }

  function mergePresident(id, row) {
    var fallback = PRESIDENTS[id] || {
      display: text(row && row.name) || id,
      file: id + '.jpg',
      years: ''
    };
    if (!row) {
      return {
        display: fallback.display,
        fullName: fallback.fullName || fallback.display,
        nickname: fallback.nickname || '',
        file: fallback.file,
        years: fallback.years,
        photo: photoUrl(fallback.file),
        realName: fallback.fullName || '',
        biography: '',
        references: [],
        catalogId: null
      };
    }
    return {
      display: fallback.display,
      fullName: text(row.name) || fallback.fullName || fallback.display,
      nickname: text(row.nickname) || fallback.nickname || '',
      file: fallback.file,
      years: text(row.service) || fallback.years,
      photo: (text(row.photo_url).charAt(0) === '/' ? text(row.photo_url) : '') || photoUrl(fallback.file),
      realName: text(row.name) || fallback.fullName || '',
      biography: text(row.biography),
      references: Array.isArray(row.references)
        ? row.references.map(text).filter(Boolean)
        : [],
      catalogId: row.id
    };
  }

  function artifactsFor(pres, rows) {
    var owner = normalizeName(pres.realName);
    return (rows || []).filter(function (row) {
      if (pres.catalogId != null && row.president_id === pres.catalogId) return true;
      return owner && normalizeName(row.owner_name) === owner;
    });
  }

  function catalogPayload(id) {
    return {
      president: findCatalogPresident(id),
      presidents: catalogCache.presidents,
      artifacts: catalogCache.artifacts
    };
  }

  function loadCatalog(id) {
    if (catalogCache) return Promise.resolve(catalogPayload(id));
    if (catalogPromise) {
      return catalogPromise.then(function () { return catalogPayload(id); });
    }
    catalogPromise = loadCatalogFile().then(function (doc) {
      var presidents = Array.isArray(doc.presidents) ? doc.presidents : [];
      var artifacts = Array.isArray(doc.artifacts) ? doc.artifacts : [];
      catalogCache = { presidents: presidents, artifacts: artifacts };
      buildOrderedIds(presidents);
      return catalogCache;
    }).catch(function (err) {
      catalogPromise = null;
      throw err;
    });
    return catalogPromise.then(function () { return catalogPayload(id); });
  }

  function bindSpotlight() {
    var shell = document.querySelector('.pres-shell');
    var spot = shell && shell.querySelector('.pres-spotlight');
    var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePtr = matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!shell || !spot || !finePtr || reduced) return;

    var sx = 50, sy = 42, spotRaf = 0;
    function paintSpot() {
      spotRaf = 0;
      spot.style.setProperty('--sx', sx.toFixed(2) + '%');
      spot.style.setProperty('--sy', sy.toFixed(2) + '%');
    }
    shell.addEventListener('pointermove', function (e) {
      var r = shell.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      sx = ((e.clientX - r.left) / r.width) * 100;
      sy = ((e.clientY - r.top) / r.height) * 100;
      if (!spotRaf) spotRaf = requestAnimationFrame(paintSpot);
    }, { passive: true });
    shell.addEventListener('pointerenter', function () { shell.classList.add('is-lit'); });
    shell.addEventListener('pointerleave', function () { shell.classList.remove('is-lit'); });
  }

  function init() {
    bindLightboxChrome();
    bindSearch();
    bindPresidentNav();
    bindSpotlight();
    buildOrderedIds([]);

    var backBtn = document.getElementById('presBack');
    if (backBtn) {
      backBtn.addEventListener('click', function (e) {
        e.preventDefault();
        goBack();
      });
    }
    var brand = document.querySelector('.pres-chrome-brand');
    if (brand) {
      brand.addEventListener('click', function () {
        try {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        } catch (err) {
          window.scrollTo(0, 0);
        }
      });
    }

    var id = resolveId();
    currentId = id;
    try { history.replaceState({ pres: id }, '', location.href); } catch (err) {}
    if (isEmbed()) {
      document.documentElement.classList.add('pres-embed');
      bootRevealed = true;
      window.__presReady = true;
      clearPresBoot();
      var bootEl = document.getElementById('slNavLoad');
      if (bootEl) {
        bootEl.hidden = true;
        bootEl.setAttribute('aria-hidden', 'true');
      }
    } else {
      window.setTimeout(function () {
        if (bootRevealed) return;
        revealPresBoot();
      }, 2800);
    }

    document.addEventListener('langchange', function () {
      if (!currentPresident) return;
      if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
      speakGen += 1;
      var display = document.getElementById('presDisplay');
      if (display) display.textContent = headingName(currentPresident);
      setText('presNickname', currentPresident.nickname);
      paintHistory(currentPresident.biography, currentPresident.references, true);
      itemTiles.forEach(translateItemTile);
      var empty = document.getElementById('presEmpty');
      if (empty && !empty.hidden) {
        var emptyKey = empty.getAttribute('data-i');
        if (emptyKey) empty.textContent = t(emptyKey, empty.textContent);
      }
      var searchInput = document.getElementById('presSearchInput');
      if (searchInput) {
        searchInput.setAttribute('aria-label', t('pres.searchLabel', 'Search memorabilia'));
        searchInput.placeholder = t('pres.searchPh', 'Search code, title, description, or tags');
      }
      if (searchQuery) applySearch(searchQuery, false);
      updateNavChrome();
    });

    if (!id) {
      showMissing();
      return;
    }

    if (PRESIDENTS[id]) {
      showProfile(id, mergePresident(id, null), [], true);
    }

    loadCatalog(id)
      .then(function (cat) {
        if (!cat.president && !PRESIDENTS[id]) {
          showMissing();
          return;
        }
        var pres = mergePresident(id, cat.president);
        showProfile(id, pres, artifactsFor(pres, cat.artifacts), false);
      })
      .catch(function () {
        if (PRESIDENTS[id]) {
          showProfile(id, mergePresident(id, null), [], false);
          return;
        }
        showMissing();
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
