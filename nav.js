const DESKTOP_MORE_PAGES = new Set(['prayer', 'qibla', 'recitations', 'ramadan']);
const MOBILE_MORE_PAGES = new Set(['dua', 'prayer', 'qibla', 'recitations', 'ramadan']);
const DESKTOP_BREAKPOINT = 900;

export function initNavigation() {
  const header = document.querySelector('#site-header');
  const desktopMoreBtn = document.querySelector('#desktop-more-btn');
  const desktopMoreMenu = document.querySelector('#desktop-more-menu');
  const desktopMoreWrap = document.querySelector('#desktop-more-wrap');
  const mobileMoreBtn = document.querySelector('#mobile-more-btn');
  const mobileSheet = document.querySelector('#mobile-more-sheet');
  const mobileBackdrop = document.querySelector('#mobile-sheet-backdrop');
  const mobileSheetClose = document.querySelector('#mobile-sheet-close');

  let desktopMenuOpen = false;
  let mobileSheetOpen = false;
  let lockedScrollY = 0;
  let lastTrigger = null;
  let pushedSheetState = false;

  // Compact sticky header on scroll without layout shift
  function syncScrollHeader() {
    if (!header) return;
    header.dataset.scrolled = window.scrollY > 24 ? 'true' : 'false';
  }
  syncScrollHeader();
  window.addEventListener('scroll', syncScrollHeader, { passive: true });

  function getMenuItems() {
    if (!desktopMoreMenu) return [];
    return [...desktopMoreMenu.querySelectorAll('[role="menuitem"]:not([hidden])')];
  }

  function setDesktopMenu(open, { restoreFocus = false } = {}) {
    if (!desktopMoreBtn || !desktopMoreMenu) return;
    desktopMenuOpen = Boolean(open);
    desktopMoreBtn.setAttribute('aria-expanded', String(desktopMenuOpen));
    desktopMoreMenu.hidden = !desktopMenuOpen;
    if (!desktopMenuOpen && restoreFocus) {
      desktopMoreBtn.focus();
    }
  }

  function lockBodyScroll() {
    lockedScrollY = window.scrollY;
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.classList.add('sheet-scroll-lock');
  }

  function unlockBodyScroll() {
    if (!document.body.classList.contains('sheet-scroll-lock')) return;
    document.body.classList.remove('sheet-scroll-lock');
    document.body.style.top = '';
    window.scrollTo(0, lockedScrollY);
  }

  function setMobileSheet(open, { restoreFocus = false, fromPopState = false } = {}) {
    if (!mobileMoreBtn || !mobileSheet || !mobileBackdrop) return;
    const next = Boolean(open);
    if (next === mobileSheetOpen) return;
    mobileSheetOpen = next;
    mobileMoreBtn.setAttribute('aria-expanded', String(mobileSheetOpen));
    mobileSheet.hidden = !mobileSheetOpen;
    mobileBackdrop.hidden = !mobileSheetOpen;

    if (mobileSheetOpen) {
      document.dispatchEvent(new CustomEvent('sadaqah:nav-sheet-open'));
      lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : mobileMoreBtn;
      lockBodyScroll();
      if (!fromPopState && !history.state?.mobileSheet) {
        history.pushState({ ...(history.state || {}), mobileSheet: true }, '');
        pushedSheetState = true;
      }
      requestAnimationFrame(() => {
        mobileSheetClose?.focus();
      });
    } else {
      unlockBodyScroll();
      if (pushedSheetState && !fromPopState && history.state?.mobileSheet) {
        pushedSheetState = false;
        history.back();
      } else {
        pushedSheetState = false;
      }
      if (restoreFocus) {
        (lastTrigger || mobileMoreBtn).focus();
      }
    }
  }

  if (desktopMoreBtn && desktopMoreMenu) {
    desktopMoreBtn.addEventListener('click', () => {
      const opening = !desktopMenuOpen;
      setDesktopMenu(opening);
      if (opening) {
        const items = getMenuItems();
        items[0]?.focus();
      }
    });

    desktopMoreBtn.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setDesktopMenu(true);
        getMenuItems()[0]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setDesktopMenu(true);
        const items = getMenuItems();
        items[items.length - 1]?.focus();
      }
    });

    desktopMoreMenu.addEventListener('keydown', event => {
      const items = getMenuItems();
      const idx = items.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        setDesktopMenu(false, { restoreFocus: true });
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (event.key === 'Home') {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === 'End') {
        event.preventDefault();
        items[items.length - 1]?.focus();
      } else if (event.key === 'Tab') {
        setDesktopMenu(false);
      }
    });
  }

  if (mobileMoreBtn && mobileSheet && mobileBackdrop) {
    mobileMoreBtn.addEventListener('click', () => {
      setMobileSheet(!mobileSheetOpen);
    });
    mobileSheetClose?.addEventListener('click', () => {
      setMobileSheet(false, { restoreFocus: true });
    });
    mobileBackdrop.addEventListener('click', () => {
      setMobileSheet(false, { restoreFocus: true });
    });
    mobileSheet.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileSheet(false, { restoreFocus: true });
        return;
      }
      if (event.key === 'Tab') {
        const focusable = [...mobileSheet.querySelectorAll('button:not([hidden]):not(:disabled), a[href]')];
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  // Close menus on outside click
  document.addEventListener('click', event => {
    if (desktopMenuOpen && desktopMoreWrap && !desktopMoreWrap.contains(event.target)) {
      setDesktopMenu(false);
    }
    const installTrigger = event.target.closest('[data-install-trigger]');
    if (installTrigger) {
      setDesktopMenu(false);
      setMobileSheet(false);
      document.querySelector('#install-app')?.click();
    }
  });

  // Global Escape fallback
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (desktopMenuOpen) setDesktopMenu(false, { restoreFocus: true });
      if (mobileSheetOpen) setMobileSheet(false, { restoreFocus: true });
    }
  });

  // Close mobile sheet on browser Back
  window.addEventListener('popstate', () => {
    if (mobileSheetOpen && !history.state?.mobileSheet) {
      pushedSheetState = false;
      setMobileSheet(false, { restoreFocus: true, fromPopState: true });
    }
  });

  // Close More sheet if expanded audio player sheet opens
  document.addEventListener('sadaqah:player-sheet-open', () => {
    if (mobileSheetOpen) setMobileSheet(false);
  });

  // Ensure resize or orientationchange never leaves locked scroll or orphan backdrop
  const handleViewportChange = () => {
    if (window.innerWidth >= DESKTOP_BREAKPOINT && mobileSheetOpen) {
      setMobileSheet(false);
    }
    if (window.innerWidth < DESKTOP_BREAKPOINT && desktopMenuOpen) {
      setDesktopMenu(false);
    }
  };
  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.addEventListener('orientationchange', handleViewportChange);

  // Keep install triggers in sync with #install-app button state
  const footerInstall = document.querySelector('#install-app');
  if (footerInstall) {
    const syncInstallTriggers = () => {
      document.querySelectorAll('[data-install-trigger]').forEach(btn => {
        btn.hidden = footerInstall.hidden;
        const label = btn.querySelector('.nav-item-label');
        if (label && footerInstall.textContent) label.textContent = footerInstall.textContent;
      });
    };
    syncInstallTriggers();
    const obs = new MutationObserver(syncInstallTriggers);
    obs.observe(footerInstall, { attributes: true, attributeFilter: ['hidden'], childList: true, characterData: true, subtree: true });
  }

  return {
    syncActiveRoute(page) {
      setDesktopMenu(false);
      setMobileSheet(false);

      document.querySelectorAll('.desktop-nav [data-page], .mobile-bottom-nav [data-page], .more-sheet [data-page]').forEach(btn => {
        const active = btn.dataset.page === page;
        btn.classList.toggle('active', active);
        if (active) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      });

      if (desktopMoreBtn) {
        desktopMoreBtn.classList.toggle('active', DESKTOP_MORE_PAGES.has(page));
      }
      if (mobileMoreBtn) {
        mobileMoreBtn.classList.toggle('active', MOBILE_MORE_PAGES.has(page));
      }
    }
  };
}
