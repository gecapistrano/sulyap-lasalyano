/**
 * Knowledge Graph item overlay — Live Scan sheet layout over the constellation.
 * Memorabilia use the Live Scan sheet; presidents open the bibliography page in a collapsible window.
 */
import { createModelStage, prefetchCatalogModel } from './scan/model-stage.js?v=26'
import { catalogModelSrc } from './catalog-models.js?v=9'
import { relatedGroups, paintOwnerYear, renderRelatedSection } from './related-panel.js?v=13'
import { previousView, recordView } from './kg-item-nav.mjs?v=1'
import {
  cachedCatalogTranslation,
  localizePresidentName,
  translateCatalogFields,
} from './catalog-translate.mjs?v=4'

export function createItemSheet(opts) {
  var t = opts.t || function (_k, fallback) { return fallback; };
  var prefixOf = opts.prefixOf || function () { return ''; };
  var presidentOf = opts.presidentOf || function () { return null; };
  var onOpen = opts.onOpen || function () {};
  var onClose = opts.onClose || function () {};
  var catalogItems = opts.catalogItems || function () { return []; };

  var overlay = document.getElementById('kgItemOverlay');
  var stageHost = document.getElementById('kgItemStage');
  var sheet = document.getElementById('kgItemSheet');
  var toggle = document.getElementById('kgItemToggle');
  var codeEl = document.getElementById('kgItemCode');
  var nameEl = document.getElementById('kgItemName');
  var photoEl = document.getElementById('kgItemPhoto');
  var ownerWrap = document.getElementById('kgItemOwner');
  var presEl = document.getElementById('kgItemPresident');
  var yearEl = document.getElementById('kgItemYear');
  var descEl = document.getElementById('kgItemDesc');
  var histSection = document.getElementById('kgItemHistorySection');
  var histEl = document.getElementById('kgItemHistory');
  var relatedHost = document.getElementById('kgItemRelated');
  var backBtn = document.getElementById('kgBack');
  var closeBtn = document.getElementById('kgItemClose');
  var titleCode = document.querySelector('.kg-title-code');
  var titleRest = document.querySelector('.kg-title-rest');
  var presOverlay = document.getElementById('kgPresOverlay');
  var presFrame = document.getElementById('kgPresFrame');
  var presToggle = document.getElementById('kgPresToggle');
  var presName = document.getElementById('kgPresName');
  var presPeek = document.querySelector('.kg-pres-peek');
  if (!overlay || !sheet) {
    return { openArtifact: function () {}, openPresident: function () {}, close: function () {}, isOpen: function () { return false; } };
  }

  var open = false;
  var leaving = false;
  var expanded = false;
  var presOpen = false;
  var presExpanded = true;
  var loadGen = 0;
  var modelStage = null;
  var modelGen = 0;
  var shownUrl = '';
  var viewStack = [];
  var presentGen = 0;
  var copyGen = 0;
  var lastFields = null;
  var lastModelUrl = '';
  var lastPresSlug = '';
  var lastPresName = '';
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function (ev) {
    reduced = ev.matches;
  });

  function setText(el, value) {
    if (!el) return;
    el.textContent = value == null ? '' : String(value);
  }

  function peekHeight() {
    var cs = getComputedStyle(sheet);
    return parseFloat(cs.getPropertyValue('--sheet-peek')) || 82;
  }

  function openHeight() {
    var cs = getComputedStyle(sheet);
    var raw = cs.getPropertyValue('--sheet-open').trim();
    var parsed = parseFloat(raw);
    if (parsed) return parsed;
    return Math.min(window.innerHeight * 0.72, window.innerHeight - 148);
  }

  function setSheetHeight(px, dragging) {
    sheet.classList.toggle('is-dragging', !!dragging);
    if (px == null) sheet.style.removeProperty('--sheet-h');
    else sheet.style.setProperty('--sheet-h', Math.round(px) + 'px');
  }

  function syncToggle() {
    if (!toggle) return;
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    toggle.setAttribute(
      'aria-label',
      expanded ? t('scan.collapseDetails', 'Hide details') : t('scan.expandDetails', 'Show details')
    );
    toggle.setAttribute('data-i-label', expanded ? 'scan.collapseDetails' : 'scan.expandDetails');
  }

  function expand() {
    expanded = true;
    document.body.classList.add('is-item-sheet-open');
    setSheetHeight(null, false);
    syncToggle();
    if (modelStage) modelStage.setExpanded(true);
  }

  function collapse() {
    expanded = false;
    document.body.classList.remove('is-item-sheet-open');
    setSheetHeight(null, false);
    syncToggle();
    if (modelStage) modelStage.setExpanded(false);
  }

  function resetStage() {
    if (modelStage && typeof modelStage.dispose === 'function') modelStage.dispose();
    modelStage = null;
    shownUrl = '';
  }

  function ensureStage() {
    if (modelStage || !stageHost) return modelStage;
    modelStage = createModelStage(stageHost);
    return modelStage;
  }

  function showModel(url) {
    var src = String(url || '').trim();
    if (!src) {
      modelGen += 1;
      if (stageHost) stageHost.hidden = true;
      resetStage();
      return;
    }
    if (!stageHost) return;
    stageHost.hidden = false;
    if (src === shownUrl && modelStage) {
      if (modelStage.setExpanded) modelStage.setExpanded(expanded);
      return;
    }
    prefetchCatalogModel(src);
    var gen = (modelGen += 1);
    resetStage();
    ensureStage();
    shownUrl = src;
    if (modelStage && modelStage.setExpanded) modelStage.setExpanded(expanded);
    window.requestAnimationFrame(function () {
      if (gen !== modelGen || !modelStage) return;
      if (modelStage.resize) modelStage.resize();
      modelStage.show({ modelUrl: src });
    });
  }

  function setPhoto(src, alt) {
    if (!photoEl) return;
    var url = String(src || '').trim();
    if (!url) {
      photoEl.hidden = true;
      photoEl.removeAttribute('src');
      return;
    }
    photoEl.hidden = false;
    photoEl.alt = alt || '';
    photoEl.src = url;
  }

  function localMedia(value) {
    var url = String(value || '').trim();
    return url.charAt(0) === '/' ? url : '';
  }

  function artifactCode(row) {
    var hit = String((row && (row.rdCode || row.id_code || row.code)) || '').trim().toUpperCase();
    if (hit.indexOf('ART:') === 0) hit = hit.slice(4);
    return hit;
  }

  function findArtifact(code) {
    var needle = String(code || '').trim().toUpperCase();
    if (needle.indexOf('ART:') === 0) needle = needle.slice(4);
    if (!needle) return null;
    var list = catalogItems() || [];
    for (var i = 0; i < list.length; i++) {
      if (artifactCode(list[i]) === needle) return list[i];
    }
    return null;
  }

  function paintRelated(fields) {
    if (!relatedHost) return;
    if (fields.kind === 'president' || !fields.code) {
      renderRelatedSection(relatedHost, { code: '', groups: [] });
      return;
    }
    renderRelatedSection(relatedHost, {
      t: t,
      code: fields.code,
      createStage: createModelStage,
      groups: relatedGroups({
        rdCode: fields.code,
        name: fields.name,
        owner: fields.president,
        year: fields.year,
        tags: fields.tags,
        type: fields.type,
        country: fields.country,
        subtitle: fields.subtitle,
      }, catalogItems(), t),
      onOpen: function (nextCode) {
        var node = findArtifact(nextCode);
        if (node) openArtifact(node);
      },
    });
  }

  function syncHistoryChrome() {
    var any = open || presOpen;
    var historyOn = open && viewStack.length >= 2;
    document.body.classList.toggle('has-item-history', historyOn);
    if (backBtn) {
      backBtn.hidden = any && !historyOn;
      backBtn.setAttribute('aria-label', t('kg.backLabel', 'Go back'));
      backBtn.setAttribute('data-i-label', 'kg.backLabel');
    }
    if (closeBtn) closeBtn.hidden = !any;
  }

  function goBackItem() {
    var popped = previousView(viewStack);
    if (!popped.code) return false;
    var node = findArtifact(popped.code);
    if (!node) return false;
    viewStack = popped.stack;
    openArtifact(node, { fromHistory: true });
    return true;
  }

  function withTranslatedCopy(fields, name, desc, hist) {
    return Object.assign({}, fields, {
      name: name || fields.name,
      description: desc || fields.description,
      history: hist || fields.history,
      president: localizePresidentName(fields.president || ''),
    });
  }

  function cachedCopy(value) {
    var lang = (typeof window.pmLang === 'function' && window.pmLang()) || 'en';
    if (lang === 'en') return value || '';
    return cachedCatalogTranslation(value) || value || '';
  }

  function paint(fields) {
    var code = fields.code || '';
    var name = fields.name || t('scan.unknownItem', 'Unknown item');
    var desc = fields.description || '';
    var sameCopy = desc && name && desc.indexOf(name) === 0;
    setText(codeEl, code);
    if (codeEl) codeEl.hidden = !code;
    setText(nameEl, name);
    if (fields.kind === 'president') {
      setText(presEl, fields.president || '');
      if (presEl) presEl.hidden = !fields.president;
      setText(yearEl, fields.year || '');
      if (yearEl) yearEl.hidden = !fields.year;
      setPhoto(fields.photo, name);
      if (ownerWrap) ownerWrap.hidden = !fields.president && !fields.year;
    } else {
      paintOwnerYear({
        t: t,
        owner: fields.president || '',
        year: fields.year || '',
        title: name,
        description: desc,
        presEl: presEl,
        yearEl: yearEl,
        photoEl: photoEl,
        wrapEl: ownerWrap,
      });
    }
    setText(descEl, sameCopy ? '' : desc);
    var hist = fields.history || '';
    if (hist && hist === desc) hist = '';
    setText(histEl, hist);
    if (histSection) histSection.hidden = !hist;
    if (open && typeof window.slSpeakArtifact === 'function') window.slSpeakArtifact(name, sameCopy ? desc : (descEl && descEl.textContent) || desc);
    if (titleCode) {
      titleCode.textContent = code ? '- ' + code : (fields.titleBit ? '- ' + fields.titleBit : '');
      titleCode.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', open ? 'true' : 'false');
    syncHistoryChrome();
  }

  function present(fields, modelUrl) {
    lastFields = fields;
    if (arguments.length > 1) lastModelUrl = modelUrl || '';
    var gen = (presentGen += 1);
    var copy = (copyGen += 1);
    var lang = (typeof window.pmLang === 'function' && window.pmLang()) || 'en';
    paint(withTranslatedCopy(fields, cachedCopy(fields.name), cachedCopy(fields.description), cachedCopy(fields.history)));
    showModel(lastModelUrl);
    window.requestAnimationFrame(function () {
      if (gen !== presentGen) return;
      paintRelated(fields);
    });
    if (lang === 'en') return;
    translateCatalogFields([fields.name || '', fields.description || '', fields.history || '']).then(function (pair) {
      if (copy !== copyGen) return;
      paint(withTranslatedCopy(fields, pair[0], pair[1], pair[2]));
      paintRelated(fields);
    });
  }

  function itemViewActive() {
    return open || presOpen || leaving
      || document.body.classList.contains('is-item-open')
      || !overlay.hidden
      || (presOverlay && !presOverlay.hidden);
  }

  function showOverlay() {
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    leaving = false;
    document.body.classList.add('is-item-open');
    document.body.classList.remove('is-item-leaving');
    collapse();
    overlay.classList.remove('is-out');
    void overlay.offsetWidth;
    overlay.classList.add('is-in');
    open = true;
    onOpen();
    syncToggle();
  }

  function hideOverlay() {
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    if (!open) return;
    open = false;
    leaving = true;
    loadGen += 1;
    presentGen += 1;
    viewStack = [];
    overlay.classList.remove('is-in');
    overlay.classList.add('is-out');
    document.body.classList.add('is-item-leaving');
    document.body.classList.remove('is-item-sheet-open');
    document.body.classList.remove('has-item-history');
    collapse();
    if (titleCode) {
      titleCode.textContent = '';
      titleCode.setAttribute('aria-hidden', 'true');
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', 'false');
    if (backBtn) {
      backBtn.hidden = false;
      backBtn.setAttribute('aria-label', t('kg.backLabel', 'Go back'));
      backBtn.setAttribute('data-i-label', 'kg.backLabel');
    }
    if (closeBtn) closeBtn.hidden = true;
    onClose();
    window.setTimeout(function () {
      if (open) return;
      leaving = false;
      document.body.classList.remove('is-item-open');
      document.body.classList.remove('is-item-leaving');
      overlay.hidden = true;
      overlay.classList.remove('is-out');
      overlay.setAttribute('aria-hidden', 'true');
      setPhoto('', '');
      showModel('');
      if (relatedHost) renderRelatedSection(relatedHost, { code: '', groups: [] });
    }, reduced ? 0 : 320);
  }

  function hideOverlayKeepPaused() {
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
    if (!open) return;
    open = false;
    leaving = false;
    loadGen += 1;
    presentGen += 1;
    viewStack = [];
    overlay.hidden = true;
    overlay.classList.remove('is-in', 'is-out');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-item-sheet-open', 'has-item-history', 'is-item-leaving');
    collapse();
    setPhoto('', '');
    showModel('');
    if (relatedHost) renderRelatedSection(relatedHost, { code: '', groups: [] });
  }

  function syncPresToggle() {
    if (!presToggle) return;
    presToggle.setAttribute('aria-expanded', presExpanded ? 'true' : 'false');
    presToggle.setAttribute(
      'aria-label',
      presExpanded ? t('scan.collapseDetails', 'Hide details') : t('scan.expandDetails', 'Show details')
    );
    presToggle.setAttribute('data-i-label', presExpanded ? 'scan.collapseDetails' : 'scan.expandDetails');
  }

  function expandPres() {
    presExpanded = true;
    document.body.classList.add('is-pres-window-open');
    syncPresToggle();
  }

  function collapsePres() {
    presExpanded = false;
    document.body.classList.remove('is-pres-window-open');
    syncPresToggle();
  }

  function stopPresFrameSpeak() {
    try {
      if (presFrame && presFrame.contentWindow && typeof presFrame.contentWindow.slSpeakStop === 'function') {
        presFrame.contentWindow.slSpeakStop();
      }
    } catch (e) {}
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop();
  }

  function hidePresOverlay() {
    if (!presOpen) return;
    stopPresFrameSpeak();
    presOpen = false;
    presExpanded = true;
    if (presOverlay) {
      presOverlay.classList.remove('is-in');
      presOverlay.classList.add('is-out');
    }
    document.body.classList.remove('is-pres-window-open');
    if (!open) {
      if (titleCode) {
        titleCode.textContent = '';
        titleCode.setAttribute('aria-hidden', 'true');
      }
      if (titleRest) titleRest.setAttribute('aria-hidden', 'false');
      if (backBtn) {
        backBtn.hidden = false;
        backBtn.setAttribute('aria-label', t('kg.backLabel', 'Go back'));
        backBtn.setAttribute('data-i-label', 'kg.backLabel');
      }
      if (closeBtn) closeBtn.hidden = true;
      onClose();
    }
    window.setTimeout(function () {
      if (presOpen) return;
      if (presFrame) presFrame.src = 'about:blank';
      if (presOverlay) {
        presOverlay.hidden = true;
        presOverlay.setAttribute('aria-hidden', 'true');
        presOverlay.classList.remove('is-out');
      }
      if (!open && !leaving) document.body.classList.remove('is-item-open');
    }, reduced ? 0 : 320);
  }

  function hidePresImmediate() {
    stopPresFrameSpeak();
    presOpen = false;
    presExpanded = true;
    if (presFrame) presFrame.src = 'about:blank';
    if (presOverlay) {
      presOverlay.hidden = true;
      presOverlay.setAttribute('aria-hidden', 'true');
      presOverlay.classList.remove('is-in', 'is-out');
    }
    document.body.classList.remove('is-pres-window-open');
  }

  function presidentSlug(node) {
    var slug = String((node && node.slug) || '').trim();
    if (slug) return slug;
    return String((node && node.id) || '').replace(/^pres:/i, '').trim();
  }

  function presFrameSrc(slug) {
    var lang = (typeof window.pmLang === 'function' && window.pmLang()) || 'en';
    return 'president.html?id=' + encodeURIComponent(slug) + '&embed=1&hl=' + encodeURIComponent(lang);
  }

  function openArtifact(node, opts) {
    if (!node) return;
    if (presOpen) hidePresImmediate();
    var fromHistory = !!(opts && opts.fromHistory);
    var code = artifactCode(node);
    if (!fromHistory) viewStack = recordView(viewStack, code);
    var pres = presidentOf(node.presidentId);
    var fields = {
      kind: 'artifact',
      code: code,
      name: node.label || node.name || code,
      president: node.owner || (pres && (pres.displayName || pres.label)) || '',
      year: node.year || '',
      description: node.description || '',
      history: '',
      tags: node.tags || [],
      type: node.category || '',
      country: node.place || node.country || '',
      subtitle: node.subtitle || '',
    };
    if (!open) showOverlay();
    else collapse();
    setPhoto(localMedia(node.image), fields.name);
    present(fields, catalogModelSrc(node.modelFile || '', code));
  }

  function openPresident(node) {
    if (!node || !presOverlay || !presFrame) return;
    var slug = presidentSlug(node);
    if (!slug) return;
    stopPresFrameSpeak();
    var alreadyView = itemViewActive();
    if (open) hideOverlayKeepPaused();
    presOpen = true;
    lastPresSlug = slug;
    lastPresName = node.displayName || node.label || node.shortLabel || slug;
    var name = localizePresidentName(lastPresName);
    if (presName) presName.textContent = name;
    if (titleCode) {
      titleCode.textContent = node.shortLabel ? '- ' + node.shortLabel : '- ' + name;
      titleCode.setAttribute('aria-hidden', 'false');
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', 'true');
    presFrame.src = presFrameSrc(slug);
    presOverlay.hidden = false;
    presOverlay.setAttribute('aria-hidden', 'false');
    presOverlay.classList.remove('is-out');
    void presOverlay.offsetWidth;
    presOverlay.classList.add('is-in');
    document.body.classList.add('is-item-open');
    expandPres();
    syncHistoryChrome();
    if (!alreadyView) onOpen();
  }

  function close() {
    hidePresOverlay();
    hideOverlay();
  }

  if (toggle) {
    toggle.addEventListener('click', function (e) {
      if (e.detail) return;
      if (!open) return;
      if (expanded) collapse();
      else expand();
    });
  }

  if (sheet) {
    var drag = null;
    var peekEl = sheet.querySelector('.kg-sheet__peek');
    function onStart(clientY) {
      if (!open) return;
      drag = {
        startY: clientY,
        lastY: clientY,
        fromOpen: expanded,
        peek: peekHeight(),
        open: openHeight(),
        moved: 0,
      };
      setSheetHeight(drag.fromOpen ? drag.open : drag.peek, true);
    }
    function onMove(clientY) {
      if (!drag) return;
      var dy = clientY - drag.startY;
      drag.moved = Math.max(drag.moved, Math.abs(dy));
      drag.lastY = clientY;
      var next = Math.min(drag.open, Math.max(drag.peek, (drag.fromOpen ? drag.open : drag.peek) - dy));
      setSheetHeight(next, true);
    }
    function onEnd() {
      if (!drag) return;
      var info = drag;
      drag = null;
      var current = parseFloat(sheet.style.getPropertyValue('--sheet-h')) || (info.fromOpen ? info.open : info.peek);
      var span = Math.max(80, info.open - info.peek);
      var progress = (current - info.peek) / span;
      var tap = info.moved < 12;
      if (tap) {
        setSheetHeight(null, false);
        if (info.fromOpen) collapse();
        else expand();
        return;
      }
      if (progress >= 0.42) expand();
      else collapse();
    }
    ;[toggle, peekEl].forEach(function (el) {
      if (!el) return;
      el.addEventListener('touchstart', function (e) {
        if (e.touches[0]) onStart(e.touches[0].clientY);
      }, { passive: true });
      el.addEventListener('touchmove', function (e) {
        if (e.touches[0]) onMove(e.touches[0].clientY);
      }, { passive: true });
      el.addEventListener('touchend', function () { onEnd(); });
      el.addEventListener('mousedown', function (e) {
        onStart(e.clientY);
        var move = function (ev) { onMove(ev.clientY); };
        var up = function () {
          window.removeEventListener('mousemove', move);
          window.removeEventListener('mouseup', up);
          onEnd();
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
      });
    });
  }

  if (presToggle) {
    presToggle.addEventListener('click', function () {
      if (!presOpen) return;
      if (presExpanded) collapsePres();
      else expandPres();
    });
  }
  if (presPeek) {
    presPeek.addEventListener('click', function () {
      if (!presOpen || presExpanded) return;
      expandPres();
    });
  }

  window.__slBackStack = window.__slBackStack || [];
  window.__slBackStack.push(function () {
    if (presOpen) {
      hidePresOverlay();
      return true;
    }
    if (!itemViewActive()) return false;
    if (goBackItem()) return true;
    return true;
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      if (!itemViewActive()) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    });
  }

  window.addEventListener('keydown', function (e) {
    if (!open && !presOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }, true);

  document.addEventListener('langchange', function () {
    syncToggle();
    syncPresToggle();
    syncHistoryChrome();
    if (open && lastFields) present(lastFields);
    if (presOpen && lastPresSlug && presFrame) {
      if (presName) presName.textContent = localizePresidentName(lastPresName || lastPresSlug);
      presFrame.src = presFrameSrc(lastPresSlug);
    }
  });

  return {
    openArtifact: openArtifact,
    openPresident: openPresident,
    close: close,
    isOpen: function () { return itemViewActive(); },
  };
}
