if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

document.addEventListener("DOMContentLoaded", () => {
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Restore saved scroll position if returning via history navigation
  const SCROLL_KEY = "mbd_scroll_y";
  const navEntry = performance.getEntriesByType("navigation")[0];
  const isBackForward = navEntry && navEntry.type === "back_forward";
  const savedY = sessionStorage.getItem(SCROLL_KEY);
  if (isBackForward && savedY !== null) {
    window.scrollTo({ top: parseInt(savedY, 10) || 0, behavior: "instant" });
  }

  window.addEventListener("pagehide", () => {
    sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
  });

  // 1. Trigger Hero Page-load Sequence
  requestAnimationFrame(() => {
    document.documentElement.classList.add("anim-ready");
  });

  // 2. Scroll Reveal (IntersectionObserver)
  function initScrollReveal() {
    const groups = [
      { selector: ".museum-section .section-header", mode: "up", stagger: 0 },
      { selector: "#projectsGrid .exhibit-card", mode: "alternate", stagger: 90 },
      { selector: ".apps-grid .app-card", mode: "scale", stagger: 100 },
      { selector: ".timeline-wrapper .timeline-item", mode: "from-right", stagger: 110 },
      { selector: ".social-grid .social-card", mode: "up", stagger: 65 },
      { selector: ".site-footer", mode: "up", stagger: 0 }
    ];

    const targets = [];
    groups.forEach(({ selector, mode, stagger }) => {
      document.querySelectorAll(selector).forEach((el, idx) => {
        let dir = mode;
        if (mode === "alternate") {
          dir = idx % 2 === 0 ? "from-right" : "from-left";
        }
        el.setAttribute("data-reveal", dir);
        if (stagger > 0) {
          el.style.setProperty("--reveal-delay", `${(idx % 4) * stagger}ms`);
        }
        targets.push(el);
      });
    });

    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-revealed");
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );

    targets.forEach((el) => revealObserver.observe(el));
  }

  initScrollReveal();

  // 3. Header Scroll Behavior, Shadow & Reading Progress (Single rAF listener)
  const siteHeader = document.querySelector(".site-header");
  const mainNav = document.querySelector(".main-nav");
  const navLinks = Array.from(document.querySelectorAll(".main-nav .nav-link"));
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileNav = document.getElementById("mobileNav");
  let menuBusy = false;
  let isMenuOpen = false;

  // Create reading progress bar at bottom of header
  let progressBar = null;
  if (siteHeader) {
    progressBar = document.createElement("div");
    progressBar.className = "scroll-progress-bar";
    progressBar.setAttribute("aria-hidden", "true");
    siteHeader.appendChild(progressBar);
  }

  // Create sliding active indicator inside .main-nav
  let navIndicator = null;
  if (mainNav && navLinks.length > 0) {
    navIndicator = document.createElement("span");
    navIndicator.className = "nav-indicator";
    navIndicator.setAttribute("aria-hidden", "true");
    mainNav.prepend(navIndicator);
    mainNav.classList.add("has-indicator");
  }

  function positionIndicator(targetLink, instant = false) {
    if (!mainNav || !navIndicator || !targetLink) return;
    const navRect = mainNav.getBoundingClientRect();
    const linkRect = targetLink.getBoundingClientRect();
    if (linkRect.width === 0 || navRect.width === 0) return;

    const dx = linkRect.left - navRect.left + mainNav.scrollLeft;
    const dy = linkRect.top - navRect.top;
    const sx = linkRect.width / 100;

    if (instant || prefersReducedMotion) {
      navIndicator.style.transition = "none";
    }
    navIndicator.style.height = `${linkRect.height}px`;
    navIndicator.style.transform = `translate3d(${dx}px, ${dy}px, 0) scaleX(${sx})`;
    navIndicator.classList.add("is-visible");

    if (instant || prefersReducedMotion) {
      void navIndicator.offsetWidth;
      navIndicator.style.transition = "";
    }

    // Horizontal chip row centering if scrollable
    if (mainNav.scrollWidth > mainNav.clientWidth) {
      const targetScroll =
        targetLink.offsetLeft - mainNav.clientWidth / 2 + targetLink.offsetWidth / 2;
      mainNav.scrollTo({
        left: targetScroll,
        behavior: prefersReducedMotion ? "auto" : "smooth"
      });
    }
  }

  function setActiveNavById(id, instant = false) {
    let matched = null;
    navLinks.forEach((link) => {
      const isMatch = link.getAttribute("href") === `#${id}`;
      link.classList.toggle("active", isMatch);
      if (isMatch) matched = link;
    });
    if (matched) {
      positionIndicator(matched, instant);
    }
  }

  // Initial indicator placement + recalculate on resize / orientation / fonts
  const activeInitial = document.querySelector(".main-nav .nav-link.active") || navLinks[0];
  if (activeInitial) {
    requestAnimationFrame(() => positionIndicator(activeInitial, true));
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      const currentActive = document.querySelector(".main-nav .nav-link.active") || navLinks[0];
      if (currentActive) positionIndicator(currentActive, true);
    });
  }
  window.addEventListener(
    "resize",
    () => {
      const currentActive = document.querySelector(".main-nav .nav-link.active") || navLinks[0];
      if (currentActive) positionIndicator(currentActive, true);
    },
    { passive: true }
  );
  window.addEventListener(
    "orientationchange",
    () => {
      setTimeout(() => {
        const currentActive = document.querySelector(".main-nav .nav-link.active") || navLinks[0];
        if (currentActive) positionIndicator(currentActive, true);
      }, 100);
    },
    { passive: true }
  );

  // Single rAF scroll handler for header hide/show, shadow, and reading progress
  let lastScrollY = window.scrollY;
  let scrollRafPending = false;

  function handleScrollFrame() {
    scrollRafPending = false;
    const currentY = window.scrollY;
    const delta = currentY - lastScrollY;

    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", currentY > 12);

      if (currentY <= 16 || isMenuOpen) {
        siteHeader.classList.remove("is-header-hidden");
      } else if (Math.abs(delta) > 8) {
        if (delta > 0 && currentY > 80) {
          siteHeader.classList.add("is-header-hidden");
        } else if (delta < 0) {
          siteHeader.classList.remove("is-header-hidden");
        }
      }
    }

    if (progressBar) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(1, Math.max(0, currentY / docHeight)) : 0;
      progressBar.style.transform = `scaleX(${progress})`;
    }

    lastScrollY = currentY;
  }

  handleScrollFrame();
  window.addEventListener(
    "scroll",
    () => {
      if (!scrollRafPending) {
        scrollRafPending = true;
        requestAnimationFrame(handleScrollFrame);
      }
    },
    { passive: true }
  );

  // 4. Mobile Menu Toggle (RTL slide from right + backdrop + scroll lock + Esc)
  let mobileBackdrop = null;
  if (mobileNav) {
    mobileBackdrop = document.createElement("div");
    mobileBackdrop.className = "mobile-nav-backdrop";
    mobileBackdrop.hidden = true;
    mobileBackdrop.setAttribute("aria-hidden", "true");
    document.body.appendChild(mobileBackdrop);
  }

  function openMobileMenu() {
    if (!mobileNav || menuBusy || isMenuOpen) return;
    isMenuOpen = true;
    if (siteHeader) siteHeader.classList.remove("is-header-hidden");

    mobileNav.hidden = false;
    mobileNav.classList.remove("is-closing");
    mobileNav.classList.add("is-opening");

    if (mobileBackdrop) {
      mobileBackdrop.hidden = false;
      mobileBackdrop.classList.remove("is-closing");
    }

    document.body.style.overflow = "hidden";
    mobileMenuBtn.setAttribute("aria-expanded", "true");

    requestAnimationFrame(() => {
      mobileNav.classList.remove("is-opening");
      mobileNav.classList.add("is-open");
      if (mobileBackdrop) mobileBackdrop.classList.add("is-open");
    });
  }

  function closeMobileMenu(callback) {
    if (!mobileNav || mobileNav.hidden || menuBusy) {
      if (typeof callback === "function") callback();
      return;
    }
    isMenuOpen = false;
    mobileMenuBtn.setAttribute("aria-expanded", "false");
    mobileNav.classList.remove("is-open");
    if (mobileBackdrop) mobileBackdrop.classList.remove("is-open");

    if (prefersReducedMotion) {
      mobileNav.hidden = true;
      if (mobileBackdrop) mobileBackdrop.hidden = true;
      document.body.style.overflow = "";
      if (typeof callback === "function") callback();
      return;
    }

    menuBusy = true;
    mobileNav.classList.add("is-closing");
    if (mobileBackdrop) mobileBackdrop.classList.add("is-closing");

    setTimeout(() => {
      mobileNav.hidden = true;
      mobileNav.classList.remove("is-closing");
      if (mobileBackdrop) {
        mobileBackdrop.hidden = true;
        mobileBackdrop.classList.remove("is-closing");
      }
      document.body.style.overflow = "";
      menuBusy = false;
      if (typeof callback === "function") callback();
    }, 230);
  }

  if (mobileMenuBtn && mobileNav) {
    mobileMenuBtn.addEventListener("click", () => {
      const isExpanded = mobileMenuBtn.getAttribute("aria-expanded") === "true";
      if (isExpanded) closeMobileMenu();
      else openMobileMenu();
    });

    if (mobileBackdrop) {
      mobileBackdrop.addEventListener("click", () => closeMobileMenu());
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isMenuOpen) {
        closeMobileMenu();
      }
    });
  }

  // 5. Project Category Filtering (with smooth card re-entry)
  const filterBtns = document.querySelectorAll(".filter-btn");
  const projectCards = document.querySelectorAll("#projectsGrid .exhibit-card");

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const filter = btn.dataset.filter;

      filterBtns.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");

      let visibleIdx = 0;
      projectCards.forEach((card) => {
        const match = filter === "all" || card.dataset.category === filter;
        card.classList.remove("is-filtering-in");
        card.classList.toggle("is-hidden", !match);
        if (match && !prefersReducedMotion) {
          card.classList.add("is-revealed");
          card.style.animationDelay = `${visibleIdx * 60}ms`;
          void card.offsetWidth;
          card.classList.add("is-filtering-in");
          visibleIdx += 1;
        }
      });
    });
  });

  // 6. Museum Exhibit Modal (Card -> Modal Expand & Reverse Back + Scroll Preserve)
  const modal = document.getElementById("exhibitModal");
  const modalCard = modal ? modal.querySelector(".modal-card") : null;
  const modalCode = document.getElementById("modalCode");
  const modalCategory = document.getElementById("modalCategory");
  const modalTitle = document.getElementById("modalTitle");
  const modalYear = document.getElementById("modalYear");
  const modalDesc = document.getElementById("modalDesc");
  const modalTags = document.getElementById("modalTags");
  const modalClose = document.getElementById("modalClose");
  const modalDoneBtn = document.getElementById("modalDoneBtn");

  let activeSourceCard = null;
  let savedScrollBeforeModal = 0;
  let isModalTransitioning = false;

  function populateModal(trigger) {
    modalCode.textContent = trigger.dataset.code || "EXHIBIT";
    modalCategory.textContent = trigger.dataset.category || "";
    modalTitle.textContent = trigger.dataset.title || "";
    modalYear.textContent = trigger.dataset.year || "";
    modalDesc.textContent = trigger.dataset.desc || "";

    modalTags.innerHTML = "";
    const tags = (trigger.dataset.tags || "").split(",").filter(Boolean);
    tags.forEach((tag) => {
      const span = document.createElement("span");
      span.textContent = tag.trim();
      modalTags.appendChild(span);
    });
  }

  function openExhibitModal(trigger) {
    if (!modal || isModalTransitioning) return;
    isModalTransitioning = true;
    document.body.classList.add("is-transitioning");

    savedScrollBeforeModal = window.scrollY;
    sessionStorage.setItem(SCROLL_KEY, String(savedScrollBeforeModal));
    activeSourceCard = trigger.closest(".exhibit-card, .app-card");

    const canViewTransition =
      !prefersReducedMotion &&
      typeof document.startViewTransition === "function" &&
      activeSourceCard &&
      modalCard;

    if (canViewTransition) {
      activeSourceCard.style.viewTransitionName = "exhibit-expand";
      const transition = document.startViewTransition(() => {
        activeSourceCard.style.viewTransitionName = "";
        populateModal(trigger);
        modal.hidden = false;
        document.body.style.overflow = "hidden";
        modalCard.style.viewTransitionName = "exhibit-expand";
      });

      transition.finished.finally(() => {
        modalCard.style.viewTransitionName = "";
        isModalTransitioning = false;
        document.body.classList.remove("is-transitioning");
      });
      return;
    }

    populateModal(trigger);
    modal.hidden = false;
    document.body.style.overflow = "hidden";

    if (!prefersReducedMotion) {
      modal.classList.add("is-entering");
      requestAnimationFrame(() => {
        modal.classList.remove("is-entering");
      });
    }

    setTimeout(() => {
      isModalTransitioning = false;
      document.body.classList.remove("is-transitioning");
    }, prefersReducedMotion ? 0 : 280);
  }

  function closeExhibitModal() {
    if (!modal || modal.hidden || isModalTransitioning) return;
    isModalTransitioning = true;
    document.body.classList.add("is-transitioning");

    const canViewTransition =
      !prefersReducedMotion &&
      typeof document.startViewTransition === "function" &&
      activeSourceCard &&
      modalCard;

    if (canViewTransition) {
      modalCard.style.viewTransitionName = "exhibit-expand";
      const transition = document.startViewTransition(() => {
        modalCard.style.viewTransitionName = "";
        modal.hidden = true;
        document.body.style.overflow = "";
        activeSourceCard.style.viewTransitionName = "exhibit-expand";
      });

      transition.finished.finally(() => {
        if (activeSourceCard) activeSourceCard.style.viewTransitionName = "";
        activeSourceCard = null;
        window.scrollTo({ top: savedScrollBeforeModal, behavior: "instant" });
        isModalTransitioning = false;
        document.body.classList.remove("is-transitioning");
      });
      return;
    }

    if (prefersReducedMotion) {
      modal.hidden = true;
      document.body.style.overflow = "";
      window.scrollTo({ top: savedScrollBeforeModal, behavior: "instant" });
      activeSourceCard = null;
      isModalTransitioning = false;
      document.body.classList.remove("is-transitioning");
      return;
    }

    modal.classList.add("is-closing");
    setTimeout(() => {
      modal.hidden = true;
      modal.classList.remove("is-closing");
      document.body.style.overflow = "";
      window.scrollTo({ top: savedScrollBeforeModal, behavior: "instant" });
      activeSourceCard = null;
      isModalTransitioning = false;
      document.body.classList.remove("is-transitioning");
    }, 230);
  }

  document.querySelectorAll(".open-modal-btn").forEach((btn) => {
    btn.addEventListener("click", () => openExhibitModal(btn));
  });

  if (modalClose) modalClose.addEventListener("click", closeExhibitModal);
  if (modalDoneBtn) modalDoneBtn.addEventListener("click", closeExhibitModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeExhibitModal();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && !modal.hidden) {
      closeExhibitModal();
    }
  });

  // 7. Copy Email + Toast Animation
  const copyEmailBtn = document.getElementById("copyEmailBtn");
  const toast = document.getElementById("toast");
  let toastTimer;
  let toastHideTimer;

  function showToast(message) {
    if (!toast) return;
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toast.classList.remove("is-hiding");
    toast.textContent = message;
    toast.hidden = false;

    toastTimer = setTimeout(() => {
      if (prefersReducedMotion) {
        toast.hidden = true;
        return;
      }
      toast.classList.add("is-hiding");
      toastHideTimer = setTimeout(() => {
        toast.hidden = true;
        toast.classList.remove("is-hiding");
      }, 220);
    }, 2000);
  }

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", async () => {
      const email = copyEmailBtn.dataset.email || "contact@mbd.dev";
      try {
        await navigator.clipboard.writeText(email);
        showToast(`تم نسخ البريد: ${email}`);
      } catch {
        showToast(`البريد الإلكتروني: ${email}`);
      }
    });
  }

  // 8. Scroll Spy + Smooth Section Navigation with Programmatic Lock
  const sections = document.querySelectorAll("main section[id]");
  let isProgrammaticScroll = false;
  let scrollUnlockTimer = null;

  function navigateToSection(href) {
    if (!href || !href.startsWith("#")) return;
    const targetId = href.slice(1);
    const targetEl = document.getElementById(targetId);
    if (!targetEl) return;

    isProgrammaticScroll = true;
    clearTimeout(scrollUnlockTimer);
    setActiveNavById(targetId);

    if (history.replaceState) {
      history.replaceState(null, "", href);
    }

    targetEl.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start"
    });

    const unlock = () => {
      isProgrammaticScroll = false;
      clearTimeout(scrollUnlockTimer);
    };
    window.addEventListener("scrollend", unlock, { once: true });
    scrollUnlockTimer = setTimeout(unlock, 850);
  }

  navLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href");
      if (href && href.startsWith("#")) {
        e.preventDefault();
        navigateToSection(href);
      }
    });
  });

  if (mobileNav) {
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", (e) => {
        const href = link.getAttribute("href");
        if (href && href.startsWith("#")) {
          e.preventDefault();
          closeMobileMenu(() => navigateToSection(href));
        } else {
          closeMobileMenu();
        }
      });
    });
  }

  const navObserver = new IntersectionObserver(
    (entries) => {
      if (isProgrammaticScroll) return;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.getAttribute("id");
        if (id) setActiveNavById(id);
      });
    },
    { rootMargin: "-40% 0px -45% 0px" }
  );

  sections.forEach((section) => navObserver.observe(section));
});
