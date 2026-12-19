import { WORKS, REVIEWS, CATEGORIES, COMPANY } from "./data.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));
const CATEGORY_TO_TYPE = { kitchens: "kitchen", wardrobes: "wardrobe", hallways: "hallway", bedrooms: "bedroom", dressers: "dresser" };
const IS_MOBILE = window.matchMedia("(max-width: 760px)").matches;
const INITIAL_WORKS = IS_MOBILE ? 6 : 9;
const INITIAL_REVIEWS = 4;

function escapeHTML(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date).replace(" г.", "");
}
function plural(n, one, few, many) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/* ---------- Header, menu, sticky actions ---------- */
function initChrome() {
  const toggle = $(".menu-toggle");
  const menu = $("#mobileNav");
  const closeMenu = () => {
    document.body.classList.remove("menu-open");
    toggle?.setAttribute("aria-expanded", "false");
  };
  toggle?.addEventListener("click", () => {
    const open = document.body.classList.toggle("menu-open");
    toggle.setAttribute("aria-expanded", String(open));
    if (open) menu?.querySelector("a, button")?.focus({ preventScroll: true });
  });
  menu?.addEventListener("click", (event) => {
    if (event.target.closest("a, [data-lead]")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("menu-open")) {
      closeMenu();
      toggle?.focus();
    }
  });

  const sticky = $(".mobile-sticky");
  const contacts = $("#contacts");
  if (sticky) {
    const update = () => {
      const show = window.matchMedia("(max-width: 760px)").matches && window.scrollY > 460;
      const nearBottom = contacts && contacts.getBoundingClientRect().top < window.innerHeight - 40;
      sticky.classList.toggle("is-visible", Boolean(show && !nearBottom));
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }
  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  // Reveal-on-scroll is a small accent only; content stays accessible without it.
  const reveals = $$("[data-reveal]");
  if (reveals.length && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach((el) => observer.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-revealed"));
  }
}

/* ---------- 3D planner entry points & floating hint ---------- */
function hidePlannerHintCard() {
  $("#plannerHint")?.classList.remove("is-open");
}

function openPlanner(options = {}) {
  hidePlannerHintCard();
  if (window.AVENU_PLANNER?.open) {
    window.AVENU_PLANNER.open(options);
    return;
  }
  $("#planner")?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function initPlannerLinks() {
  document.addEventListener("click", (event) => {
    const full = event.target.closest("[data-planner-fullscreen]");
    if (full) {
      event.preventDefault();
      document.body.classList.remove("menu-open");
      $(".menu-toggle")?.setAttribute("aria-expanded", "false");
      openPlanner({ fullscreen: true });
      return;
    }
    const link = event.target.closest("[data-open-planner]");
    if (!link) return;
    event.preventDefault();
    document.body.classList.remove("menu-open");
    $(".menu-toggle")?.setAttribute("aria-expanded", "false");
    openPlanner();
  });
}

function initPlannerHint() {
  const hint = $("#plannerHint");
  if (!hint) return;
  const hero = $("#hero");
  let dismissed = false;
  try { dismissed = sessionStorage.getItem("avenu_planner_hint_dismissed") === "1"; } catch (_) {}
  let autoShown = false;
  let autoTimer = 0;
  const close = () => {
    dismissed = true;
    window.clearTimeout(autoTimer);
    hint.classList.remove("is-armed", "is-open");
    try { sessionStorage.setItem("avenu_planner_hint_dismissed", "1"); } catch (_) {}
  };
  hint.querySelector("[data-planner-hint-close]")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  hint.querySelector("#plannerHintCard")?.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) return;
    event.preventDefault();
    openPlanner();
  });
  const update = () => {
    if (dismissed) return;
    const threshold = (hero?.offsetHeight || 700) * 0.92;
    const armed = window.scrollY > threshold;
    hint.classList.toggle("is-armed", armed);
    if (!armed) {
      hint.classList.remove("is-open");
      return;
    }
    if (!autoShown) {
      autoShown = true;
      hint.classList.add("is-open");
      window.clearTimeout(autoTimer);
      autoTimer = window.setTimeout(hidePlannerHintCard, 4500);
    }
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  const plannerSection = $("#plannerSection");
  if (plannerSection && "IntersectionObserver" in window) {
    const guard = new IntersectionObserver(([entry]) => {
      hint.classList.toggle("is-suppressed", entry.isIntersecting);
      if (entry.isIntersecting) hidePlannerHintCard();
    }, { rootMargin: "-10% 0px -10% 0px", threshold: 0.01 });
    guard.observe(plannerSection);
  }
  update();
}

/* ---------- Works gallery ---------- */
const gallery = $("#worksGrid");
const worksFilterBar = $("#worksFilters");
const worksCount = $("#worksCount");
const worksMore = $("#worksMore");
let worksFilter = "all";
let worksLimit = INITIAL_WORKS;
let visibleWorks = [];

function workCard(work) {
  const category = CATEGORY_LABEL[work.category] || "Работа";
  const wide = work.span === 2;
  return `
    <article class="work-card${wide ? " work-card--wide" : ""}" data-work-id="${escapeHTML(work.id)}" data-category="${escapeHTML(work.category)}">
      <button class="work-open" type="button" aria-label="Открыть проект: ${escapeHTML(work.title)}">
        <span class="work-media">
          <img src="${escapeHTML(work.photos[0].src)}" alt="${escapeHTML(work.photos[0].alt)}" loading="lazy" decoding="async">
          <span class="work-media__meta">${work.photos.length > 1 ? `${work.photos.length} фото` : ""}</span>
        </span>
        <span class="work-copy">
          <span class="work-cat">${escapeHTML(category)}</span>
          <strong class="work-title">${escapeHTML(work.title)}</strong>
          <span class="work-detail"><i>Деталь</i>${escapeHTML(work.detail)}</span>
        </span>
      </button>
    </article>`;
}

function renderWorks() {
  const pool = worksFilter === "all" ? WORKS : WORKS.filter((work) => work.category === worksFilter);
  const limit = worksFilter === "all" ? worksLimit : pool.length;
  visibleWorks = pool.slice(0, limit);
  gallery.innerHTML = visibleWorks.map(workCard).join("");
  gallery.classList.remove("is-filtering");
  void gallery.offsetWidth;
  gallery.classList.add("is-filtering");
  if (worksCount) {
    worksCount.textContent = `Показано ${visibleWorks.length} из ${pool.length} ${plural(pool.length, "работы", "работ", "работ")}`;
  }
  if (worksMore) {
    const rest = pool.length - visibleWorks.length;
    worksMore.hidden = rest <= 0;
    worksMore.textContent = `Показать ещё ${rest} ${plural(rest, "работу", "работы", "работ")}`;
  }
}

function initWorks() {
  if (!gallery) return;
  if (worksFilterBar) {
    const counts = { all: WORKS.length };
    WORKS.forEach((work) => { counts[work.category] = (counts[work.category] || 0) + 1; });
    worksFilterBar.innerHTML = CATEGORIES.map((category) => `
      <button class="filter-btn${category.id === "all" ? " is-active" : ""}" type="button" role="tab" aria-selected="${category.id === "all"}" data-filter="${category.id}">
        ${escapeHTML(category.label)} <span>${counts[category.id] || 0}</span>
      </button>`).join("");
    worksFilterBar.addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter]");
      if (!button) return;
      worksFilter = button.dataset.filter;
      worksLimit = INITIAL_WORKS;
      $$(".filter-btn", worksFilterBar).forEach((btn) => {
        const active = btn === button;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      renderWorks();
    });
  }
  worksMore?.addEventListener("click", () => {
    worksLimit = WORKS.length;
    renderWorks();
  });
  gallery.addEventListener("click", (event) => {
    const card = event.target.closest("[data-work-id]");
    if (!card) return;
    const work = WORKS.find((item) => item.id === card.dataset.workId);
    if (work) openWork(work);
  });
  renderWorks();
}

/* ---------- Work detail dialog ---------- */
let workDialog;
let activeWork = null;
let activePhoto = 0;

function ensureWorkDialog() {
  if (workDialog) return workDialog;
  workDialog = document.createElement("dialog");
  workDialog.id = "work-dialog";
  workDialog.className = "work-dialog";
  workDialog.setAttribute("aria-label", "Проект студии «Авеню»");
  workDialog.innerHTML = `
    <div class="work-modal">
      <button class="work-close" type="button" data-work-close aria-label="Закрыть карточку проекта">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
      <div class="work-gallery">
        <div class="work-stage">
          <img id="workMainImage" src="" alt="">
          <button class="work-step work-step--prev" type="button" data-work-step="-1" aria-label="Предыдущее фото"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>
          <button class="work-step work-step--next" type="button" data-work-step="1" aria-label="Следующее фото"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>
          <span class="work-counter" id="workCounter"></span>
        </div>
        <div class="work-thumbs" id="workThumbs" aria-label="Фотографии проекта"></div>
      </div>
      <div class="work-pane">
        <p class="work-pane__kicker" id="workCategory"></p>
        <h2 id="workTitle"></h2>
        <div class="work-fact">
          <span>Деталь проекта</span>
          <p id="workDetail"></p>
        </div>
        <blockquote class="work-quote" id="workQuote" hidden>
          <p id="workQuoteText"></p>
          <footer id="workQuoteFooter"></footer>
        </blockquote>
        <a class="work-source" id="workSource" href="#" target="_blank" rel="noopener">Источник фотографии <span>↗</span></a>
        <div class="work-pane__actions">
          <button class="btn btn-accent" id="workDiscuss" type="button">Обсудить такой проект</button>
          <button class="btn btn-outline-dark" id="workPlanner" type="button">Собрать похожую кухню в 3D</button>
        </div>
        <p class="work-disclaimer">Фотографии — из карточки «Авеню» и отзывов покупателей на 2ГИС. Детали и состав работ уточняются на консультации.</p>
      </div>
    </div>`;
  document.body.append(workDialog);

  workDialog.addEventListener("click", (event) => {
    if (event.target === workDialog || event.target.closest("[data-work-close]")) {
      workDialog.close();
      return;
    }
    const step = event.target.closest("[data-work-step]");
    if (step && activeWork) {
      activePhoto = (activePhoto + Number(step.dataset.workStep) + activeWork.photos.length) % activeWork.photos.length;
      paintWorkPhoto();
      return;
    }
    const thumb = event.target.closest("[data-photo-index]");
    if (thumb && activeWork) {
      activePhoto = Number(thumb.dataset.photoIndex);
      paintWorkPhoto();
      return;
    }
    if (event.target.closest("#workDiscuss") && activeWork) {
      const work = activeWork;
      workDialog.close();
      window.openLead?.(null, null, null, {
        type: CATEGORY_TO_TYPE[work.category] || "other",
        workId: work.id,
        title: work.title,
        detail: work.detail,
        photo: work.photos[0].src,
        comment: `Хочу обсудить похожий проект: «${work.title}».`
      });
    }
    if (event.target.closest("#workPlanner") && activeWork) {
      workDialog.close();
      window.setTimeout(() => openPlanner(), 70);
    }
  });
  workDialog.addEventListener("keydown", (event) => {
    if (!activeWork) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      activePhoto = (activePhoto + 1) % activeWork.photos.length;
      paintWorkPhoto();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      activePhoto = (activePhoto - 1 + activeWork.photos.length) % activeWork.photos.length;
      paintWorkPhoto();
    }
  });
  return workDialog;
}

function paintWorkPhoto() {
  if (!activeWork) return;
  const photo = activeWork.photos[activePhoto];
  const image = $("#workMainImage", workDialog);
  image.src = photo.src;
  image.alt = photo.alt;
  const counter = $("#workCounter", workDialog);
  counter.textContent = activeWork.photos.length > 1 ? `${activePhoto + 1} / ${activeWork.photos.length}` : "";
  const prev = $(".work-step--prev", workDialog);
  const next = $(".work-step--next", workDialog);
  prev.hidden = activeWork.photos.length < 2;
  next.hidden = activeWork.photos.length < 2;
  $$(".work-thumb", workDialog).forEach((thumb, index) => {
    const active = index === activePhoto;
    thumb.classList.toggle("is-active", active);
    thumb.setAttribute("aria-current", active ? "true" : "false");
  });
}

function openWork(work) {
  const dialog = ensureWorkDialog();
  activeWork = work;
  activePhoto = 0;
  $("#workCategory", dialog).textContent = CATEGORY_LABEL[work.category] || "Работа";
  $("#workTitle", dialog).textContent = work.title;
  $("#workDetail", dialog).textContent = work.detail;
  $("#workThumbs", dialog).innerHTML = work.photos.map((photo, index) => `
    <button class="work-thumb" type="button" data-photo-index="${index}" aria-label="Фото ${index + 1}: ${escapeHTML(photo.alt)}">
      <img src="${escapeHTML(photo.src)}" alt="" loading="lazy" decoding="async">
    </button>`).join("");
  $("#workThumbs", dialog).hidden = work.photos.length < 2;
  const quote = $("#workQuote", dialog);
  if (work.review) {
    quote.hidden = false;
    $("#workQuoteText", dialog).textContent = work.review.quote;
    $("#workQuoteFooter", dialog).textContent = `${work.review.author} · ${formatDate(work.review.date)} · 2ГИС`;
  } else {
    quote.hidden = true;
  }
  const source = $("#workSource", dialog);
  source.href = work.source.url;
  source.firstChild.textContent = work.source.label + " ";
  const discuss = $("#workDiscuss", dialog);
  discuss.textContent = work.category === "kitchens" ? "Обсудить такую кухню" : "Обсудить похожий проект";
  // 3D CTA makes sense only on kitchen cards.
  const plannerLink = $(".work-pane .btn-outline-dark", dialog);
  plannerLink.hidden = work.category !== "kitchens";
  paintWorkPhoto();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

/* ---------- Reviews ---------- */
const reviewsRoot = $("#reviewsList");
const reviewsMore = $("#reviewsMore");
let reviewsExpanded = false;

function reviewMarkup(review) {
  const isLong = review.text.length > 260;
  const preview = isLong ? review.text.slice(0, 235).trimEnd() + "…" : review.text;
  return `
    <article class="review${review.featured ? " review--featured" : ""}" data-review-id="${escapeHTML(review.id)}">
      <header class="review-top">
        <span class="review-tag">${escapeHTML(review.tag)}</span>
        <span class="review-stars" aria-label="Оценка 5 из 5">★★★★★</span>
      </header>
      <blockquote class="review-text">${escapeHTML(preview)}</blockquote>
      ${isLong ? `<button class="review-expand" type="button" aria-expanded="false" data-review-expand>Читать целиком</button>` : ""}
      <footer class="review-author">
        <div><b>${escapeHTML(review.name)}</b><span>${escapeHTML(review.about || "")}</span></div>
        <small>${formatDate(review.date)}<br>2ГИС</small>
      </footer>
    </article>`;
}

function renderReviews() {
  if (!reviewsRoot) return;
  const items = reviewsExpanded ? REVIEWS : REVIEWS.slice(0, INITIAL_REVIEWS);
  reviewsRoot.innerHTML = items.map(reviewMarkup).join("");
  if (reviewsMore) {
    reviewsMore.textContent = reviewsExpanded ? "Свернуть отзывы" : `Показать ещё ${REVIEWS.length - INITIAL_REVIEWS} ${plural(REVIEWS.length - INITIAL_REVIEWS, "отзыв", "отзыва", "отзывов")}`;
    reviewsMore.setAttribute("aria-expanded", String(reviewsExpanded));
  }
}

function initReviews() {
  if (!reviewsRoot) return;
  reviewsRoot.addEventListener("click", (event) => {
    const button = event.target.closest("[data-review-expand]");
    if (!button) return;
    const article = button.closest(".review");
    const review = REVIEWS.find((item) => item.id === article.dataset.reviewId);
    if (!review) return;
    const expanded = button.getAttribute("aria-expanded") === "true";
    const quote = $(".review-text", article);
    quote.textContent = expanded ? review.text.slice(0, 235).trimEnd() + "…" : review.text;
    button.setAttribute("aria-expanded", String(!expanded));
    button.textContent = expanded ? "Читать целиком" : "Свернуть";
  });
  reviewsMore?.addEventListener("click", () => {
    reviewsExpanded = !reviewsExpanded;
    renderReviews();
    if (!reviewsExpanded) reviewsRoot.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  renderReviews();
}

initChrome();
initWorks();
initReviews();
initPlannerLinks();
initPlannerHint();
