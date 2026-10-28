/**
 * Knowledge Graph item overlay — Live Scan sheet layout over the constellation.
 * Opens on memorabilia (and president) click; closes without leaving the graph.
 */
import { createModelStage } from './scan/model-stage.js?v=19'
import { catalogModelSrc } from './catalog-models.js?v=7'
import { relatedGroups, paintOwnerYear, renderRelatedSection } from './related-panel.js?v=2'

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
  var titleCode = document.querySelector('.kg-title-code');
  var titleRest = document.querySelector('.kg-title-rest');
  if (!overlay || !sheet) {
    return { openArtifact: function () {}, openPresident: function () {}, close: function () {}, isOpen: function () { return false; } };
  }

  var open = false;
  var leaving = false;
  var expanded = false;
  var loadGen = 0;
  var modelStage = null;
  var modelGen = 0;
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

  function ensureStage() {
    if (modelStage || !stageHost) return modelStage;
    modelStage = createModelStage(stageHost);
    return modelStage;
  }

  function showModel(url) {
    var src = String(url || '').trim();
    var gen = (modelGen += 1);
    if (!src) {
      if (stageHost) stageHost.hidden = true;
      if (modelStage) modelStage.show({});
      return;
    }
    if (!stageHost) return;
    stageHost.hidden = false;
    ensureStage();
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

  function findArtifact(code) {
    var needle = String(code || '').trim().toUpperCase();
    if (!needle) return null;
    var list = catalogItems() || [];
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      var hit = String((row && (row.rdCode || row.id_code || row.code)) || '').trim().toUpperCase();
      if (hit === needle) return row;
    }
    return null;
  }

  function paintRelated(fields) {
    if (!relatedHost) return;
    if (fields.kind === 'president' || !fields.code) {
      relatedHost.hidden = true;
      relatedHost.replaceChildren();
      return;
    }
    renderRelatedSection(relatedHost, {
      t: t,
      code: fields.code,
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
    paintRelated(fields);
    if (titleCode) {
      titleCode.textContent = code ? '- ' + code : (fields.titleBit ? '- ' + fields.titleBit : '');
      titleCode.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', open ? 'true' : 'false');
    if (backBtn) {
      backBtn.setAttribute('aria-label', open ? t('kg.closeItem', 'Close item') : t('kg.backLabel', 'Go back'));
      backBtn.setAttribute('data-i-label', open ? 'kg.closeItem' : 'kg.backLabel');
    }
  }

  function itemViewActive() {
    return open || leaving || document.body.classList.contains('is-item-open') || !overlay.hidden;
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
    if (!open) return;
    open = false;
    leaving = true;
    loadGen += 1;
    overlay.classList.remove('is-in');
    overlay.classList.add('is-out');
    document.body.classList.add('is-item-leaving');
    document.body.classList.remove('is-item-sheet-open');
    collapse();
    if (titleCode) {
      titleCode.textContent = '';
      titleCode.setAttribute('aria-hidden', 'true');
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', 'false');
    if (backBtn) {
      backBtn.setAttribute('aria-label', t('kg.backLabel', 'Go back'));
      backBtn.setAttribute('data-i-label', 'kg.backLabel');
    }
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
    }, reduced ? 0 : 320);
  }

  function openArtifact(node) {
    if (!node) return;
    var code = String(node.rdCode || '').trim();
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
      type: node.category || node.type || '',
      country: node.place || node.country || '',
      subtitle: node.subtitle || '',
    };
    if (!open) showOverlay();
    paint(fields);
    setPhoto(localMedia(node.image), fields.name);
    showModel(catalogModelSrc(node.modelFile || '', code));
    if (typeof window.pmLang === 'function' && window.pmLang() !== 'en') {
      document.dispatchEvent(new CustomEvent('catalogarchived'));
    }
  }

  function openPresident(node) {
    if (!node) return;
    var fields = {
      kind: 'president',
      code: '',
      name: node.displayName || node.label || '',
      president: node.shortLabel || '',
      year: [node.termStart, node.termEnd].filter(Boolean).join(' – '),
      description: node.biography || '',
      history: '',
      photo: localMedia(node.photo),
      titleBit: node.shortLabel || node.label || '',
    };
    if (!open) showOverlay();
    paint(fields);
    showModel('');
    if (typeof window.pmLang === 'function' && window.pmLang() !== 'en' && fields.description) {
      document.dispatchEvent(new CustomEvent('catalogarchived'));
    }
  }

  function close() {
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

  window.__slBackStack = window.__slBackStack || [];
  window.__slBackStack.push(function () {
    if (!itemViewActive()) return false;
    if (open) close();
    return true;
  });

  if (backBtn) {
    backBtn.addEventListener('click', function (e) {
      if (!itemViewActive()) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (open) close();
    }, true);
  }

  window.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  });

  return {
    openArtifact: openArtifact,
    openPresident: openPresident,
    close: close,
    isOpen: function () { return itemViewActive(); },
  };
}
