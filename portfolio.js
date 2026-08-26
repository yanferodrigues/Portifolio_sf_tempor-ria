const PAGES = [{"full":"imagens/pagina-01.jpg","thumb":"imagens/pagina-01-miniatura.jpg"},{"full":"imagens/pagina-02.jpg","thumb":"imagens/pagina-02-miniatura.jpg"},{"full":"imagens/pagina-03.jpg","thumb":"imagens/pagina-03-miniatura.jpg"},{"full":"imagens/pagina-04.jpg","thumb":"imagens/pagina-04-miniatura.jpg"},{"full":"imagens/pagina-05.jpg","thumb":"imagens/pagina-05-miniatura.jpg"},{"full":"imagens/pagina-06.jpg","thumb":"imagens/pagina-06-miniatura.jpg"},{"full":"imagens/pagina-07.jpg","thumb":"imagens/pagina-07-miniatura.jpg"},{"full":"imagens/pagina-08.jpg","thumb":"imagens/pagina-08-miniatura.jpg"},{"full":"imagens/pagina-09.jpg","thumb":"imagens/pagina-09-miniatura.jpg"},{"full":"imagens/pagina-10.jpg","thumb":"imagens/pagina-10-miniatura.jpg"},{"full":"imagens/pagina-11.jpg","thumb":"imagens/pagina-11-miniatura.jpg"},{"full":"imagens/pagina-12.jpg","thumb":"imagens/pagina-12-miniatura.jpg"},{"full":"imagens/pagina-13.jpg","thumb":"imagens/pagina-13-miniatura.jpg"},{"full":"imagens/pagina-14.jpg","thumb":"imagens/pagina-14-miniatura.jpg"},{"full":"imagens/pagina-15.jpg","thumb":"imagens/pagina-15-miniatura.jpg"},{"full":"imagens/pagina-16.jpg","thumb":"imagens/pagina-16-miniatura.jpg"},{"full":"imagens/pagina-17.jpg","thumb":"imagens/pagina-17-miniatura.jpg"},{"full":"imagens/pagina-18.jpg","thumb":"imagens/pagina-18-miniatura.jpg"}];
  const SPREAD_BREAKPOINT = 700; // below this width, pages show one at a time

  const baseImg = document.getElementById('baseImg');
  const leafHolder = document.getElementById('leafHolder');
  const counter = document.getElementById('counter');
  const filmstrip = document.getElementById('filmstrip');
  const prevArrow = document.getElementById('prevArrow');
  const nextArrow = document.getElementById('nextArrow');
  const prevZone = document.getElementById('prevZone');
  const nextZone = document.getElementById('nextZone');
  const fullscreenBtn = document.getElementById('fullscreenBtn');
  const stage = document.getElementById('stage');

  const PAGE_W = 1063, PAGE_H = 1418;

  let views = [];          // [{ pageIdxs:[..], src, ratioW, ratioH, _pending }]
  let current = 0;         // index into views
  let animating = false;
  let spreadMode = null;   // 'spread' | 'single'
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Use pre-generated spreads so the portfolio also works when opened as a local file.
  function mergeSpread(srcLeft, srcRight) {
    const leftNumber = srcLeft.match(/pagina-(\d{2})\.jpg$/)?.[1];
    const rightNumber = srcRight.match(/pagina-(\d{2})\.jpg$/)?.[1];
    return Promise.resolve(`imagens/dupla-${leftNumber}-${rightNumber}.jpg`);
  }

  // ---- build the (synchronous) shape of the views array for a mode ----
  // Two-page spreads are NOT rendered yet here — their src stays null and is
  // filled in lazily by ensureViewSrc(), so switching mode / showing the
  // cover never has to wait on the (slower) canvas compositing.
  function buildViewShape(mode) {
    if (mode === 'single') {
      return PAGES.map((p, i) => ({
        pageIdxs: [i], src: p.full, ratioW: PAGE_W, ratioH: PAGE_H,
      }));
    }
    const out = [];
    out.push({ pageIdxs: [0], src: PAGES[0].full, ratioW: PAGE_W, ratioH: PAGE_H });
    for (let i = 1; i <= PAGES.length - 3; i += 2) {
      const left = String(i + 1).padStart(2, '0');
      const right = String(i + 2).padStart(2, '0');
      out.push({
        pageIdxs: [i, i + 1],
        src: `imagens/dupla-${left}-${right}.jpg`,
        ratioW: PAGE_W * 2,
        ratioH: PAGE_H,
      });
    }
    const lastIdx = PAGES.length - 1;
    out.push({ pageIdxs: [lastIdx], src: PAGES[lastIdx].full, ratioW: PAGE_W, ratioH: PAGE_H });
    return out;
  }

  // Resolve (and cache) the composited image for a spread view, reusing an
  // in-flight build if one is already running for it.
  function ensureViewSrc(view) {
    if (view.src) return Promise.resolve(view.src);
    if (!view._pending) {
      view._pending = mergeSpread(PAGES[view.pageIdxs[0]].full, PAGES[view.pageIdxs[1]].full)
        .then((src) => { view.src = src; return src; });
    }
    return view._pending;
  }

  // Quietly pre-build the spreads next to the one on screen, so by the time
  // someone actually clicks next/prev the image is usually already ready.
  function prefetchAround(index) {
    [index - 1, index + 1].forEach((i) => {
      const v = views[i];
      if (v && v.pageIdxs.length === 2 && !v.src) ensureViewSrc(v);
    });
  }

  function viewIndexForPage(pageIdx) {
    return views.findIndex((v) => v.pageIdxs.includes(pageIdx));
  }

  function buildFilmstrip() {
    filmstrip.innerHTML = '';
    PAGES.forEach((p, i) => {
      const btn = document.createElement('button');
      btn.className = 'thumb-btn';
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-label', 'Ir para a página ' + (i + 1));
      btn.dataset.page = i;
      const img = document.createElement('img');
      img.src = p.thumb;
      img.alt = '';
      img.loading = 'lazy';
      btn.appendChild(img);
      btn.addEventListener('click', () => goTo(viewIndexForPage(i)));
      filmstrip.appendChild(btn);
    });
  }

  function formatPageLabel(view) {
    const nums = view.pageIdxs.map((i) => String(i + 1).padStart(2, '0'));
    return nums.join('–');
  }

  function updateChrome() {
    const view = views[current];
    counter.innerHTML = '<strong>' + formatPageLabel(view) + '</strong>&nbsp;/&nbsp;' + PAGES.length;
    prevArrow.disabled = current === 0;
    nextArrow.disabled = current === views.length - 1;
    stage.classList.toggle('mode-single', view.pageIdxs.length === 1);
    stage.classList.toggle('mode-spread', view.pageIdxs.length === 2);
    const activePages = new Set(view.pageIdxs);
    [...filmstrip.children].forEach((btn, i) => {
      const isActive = activePages.has(i);
      btn.classList.toggle('active', isActive);
      if (isActive) {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
  }

  function finishNav(targetIndex) {
    current = targetIndex;
    updateChrome();
    animating = false;
    prefetchAround(current);
  }

  function goTo(index) {
    if (index === current || index < 0 || index >= views.length) return;
    current = index;
    baseImg.src = views[current].src;
    updateChrome();
    // Already built (almost always, thanks to prefetch) → resolves immediately.
  }

  function runFlip(direction, targetIndex, outgoingSrc, targetSrc) {
    baseImg.src = targetSrc;

    if (reduceMotion) {
      finishNav(targetIndex);
      return;
    }

    const leaf = document.createElement('div');
    leaf.className = 'leaf ' + (direction === 'next' ? 'flip-next' : 'flip-prev');
    const img = document.createElement('img');
    img.src = outgoingSrc;
    img.alt = '';
    leaf.appendChild(img);
    leafHolder.appendChild(leaf);

    leaf.addEventListener('animationend', () => {
      leaf.remove();
      finishNav(targetIndex);
    }, { once: true });
  }

  prevArrow.addEventListener('click', () => goTo(current - 1));
  nextArrow.addEventListener('click', () => goTo(current + 1));
  prevZone.addEventListener('click', () => goTo(current - 1));
  nextZone.addEventListener('click', () => goTo(current + 1));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') goTo(current + 1);
    if (e.key === 'ArrowLeft') goTo(current - 1);
    if (e.key === 'Home') goTo(0);
    if (e.key === 'End') goTo(views.length - 1);
  });

  // touch swipe
  let touchStartX = null;
  stage.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (touchStartX === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 40) {
      if (dx < 0) goTo(current + 1); else goTo(current - 1);
    }
    touchStartX = null;
  }, { passive: true });

  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  // ---- mode switching (spread on wide viewports, single page on narrow ones) ----
  function applyMode(mode, anchorPageIdx) {
    spreadMode = mode;
    views = buildViewShape(mode);
    current = anchorPageIdx != null ? Math.max(0, viewIndexForPage(anchorPageIdx)) : 0;
    const show = (src) => {
      baseImg.src = src;
      updateChrome();
      prefetchAround(current);
    };
    const cur = views[current];
    if (cur.src) show(cur.src); else ensureViewSrc(cur).then(show);
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const wantMode = window.innerWidth < SPREAD_BREAKPOINT ? 'single' : 'spread';
      if (wantMode !== spreadMode && !animating) {
        const anchor = views[current] ? views[current].pageIdxs[0] : 0;
        applyMode(wantMode, anchor);
      }
    }, 200);
  });

  // init — the cover shows instantly (it never needs compositing); the first
  // spread is quietly pre-built right after via prefetchAround(0) so the
  // page-1 → page-2 flip has no wait when the visitor actually clicks next.
  buildFilmstrip();
  const initialMode = window.innerWidth < SPREAD_BREAKPOINT ? 'single' : 'spread';
  applyMode(initialMode, 0);
