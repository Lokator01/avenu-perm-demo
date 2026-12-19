/* Demo manager inbox. Works entirely on top of localStorage. */
(function () {
  "use strict";
  const STORE = window.AVENU_LEADS;
  const esc = STORE.escapeHTML;
  const money = STORE.money;
  const STAGES = { new: "Новая", contacted: "Связались", estimate: "Расчёт готов", closed: "Закрыта" };
  const CHANNELS = { max: "MAX", telegram: "Telegram", whatsapp: "WhatsApp", call: "Звонок" };

  const listRoot = document.querySelector("#adminList");
  const detailRoot = document.querySelector("#adminDetail");
  const countRoot = document.querySelector("#adminCount");
  const newRoot = document.querySelector("#adminNewCount");
  const clearButton = document.querySelector("#adminClear");
  const mobileBack = document.querySelector("#adminBack");
  let leads = [];
  let selectedId = new URLSearchParams(location.search).get("id");
  let previousIds = new Set();
  let freshIds = new Set();
  let renderPending = false;

  function icon(name) {
    const paths = {
      back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
      bell: '<path d="M6 17h12l-1.6-2V10a4.4 4.4 0 0 0-8.8 0v5L6 17Zm4 2.2a2.1 2.1 0 0 0 4 0"/>',
      doc: '<path d="M6 3h8l4 4v14H6V3Zm8 0v5h4M9 13h6M9 17h4"/>',
      phone: '<path d="M5 4h4l2 5-2.5 2.5a15 15 0 0 0 6 6L17 15l4 2v4c-9.5.5-17-7-16-17Z"/>',
      download: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/>',
      check: '<path d="m5 12.5 4.7 4.7L19 7"/>',
      close: '<path d="m6 6 12 12M18 6 6 18"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
  }
  function formatDate(iso, withTime = false) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("ru-RU", withTime
      ? { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "long", year: "numeric" }).format(date).replace(" г.", "");
  }
  function range(est) {
    if (!est) return "";
    return `${Number(est.low).toLocaleString("ru-RU").replace(/\u00A0/g, " ")} — ${Number(est.high).toLocaleString("ru-RU").replace(/\u00A0/g, " ")} ₽`;
  }
  function projectSubject(lead) {
    if (!lead.projectTitle) return lead.typeLabel || "Заявка";
    if (lead.typeLabel && lead.projectTitle.toLowerCase().startsWith(lead.typeLabel.toLowerCase())) return lead.projectTitle;
    return `${lead.typeLabel} · ${lead.projectTitle}`;
  }
  function detailLabel(lead) {
    const bits = [lead.typeLabel || "Заявка"];
    if (lead.projectTitle) bits.push(lead.projectTitle);
    else if (lead.workId) bits.push("проект из портфолио");
    return bits.join(" · ");
  }

  function renderList() {
    if (!leads.length) {
      listRoot.innerHTML = `
        <div class="admin-empty">
          <span class="admin-empty__icon">${icon("bell")}</span>
          <h2>Заявок пока нет</h2>
          <p>Откройте сайт, отправьте тестовую заявку — она появится здесь сразу, даже если сайт открыт в соседней вкладке.</p>
          <a class="admin-link-btn" href="index.html">Перейти на сайт</a>
        </div>`;
      return;
    }
    listRoot.innerHTML = leads.map((lead) => `
      <button class="admin-item${lead.id === selectedId ? " is-active" : ""}" type="button" data-lead-id="${esc(lead.id)}">
        <span class="admin-item__top">
          <span class="admin-item__type">${esc(lead.typeLabel || "Заявка")}</span>
          <time>${esc(formatDate(lead.createdAt, true))}</time>
        </span>
        <strong>${esc(lead.name || "Без имени")}</strong>
        <span class="admin-item__sub">${esc(lead.projectTitle || lead.roomSize || lead.phone || "")}</span>
        <span class="admin-item__bottom">
          <span class="admin-stage admin-stage--${esc(lead.stage || "new")}">${esc(STAGES[lead.stage] || "Новая")}</span>
          ${lead.budget ? `<span>${esc(money(lead.budget))}</span>` : ""}
          ${freshIds.has(lead.id) ? `<span class="admin-new">новое</span>` : ""}
        </span>
      </button>`).join("");
  }

  function photoMarkup(photo, index) {
    if (photo.dataUrl && photo.dataUrl.startsWith("data:image/")) {
      return `
        <button type="button" class="admin-photo" data-admin-photo="${index}" aria-label="Открыть фото ${index + 1}">
          <img src="${esc(photo.dataUrl)}" alt="${esc(photo.name || `Вложение ${index + 1}`)}">
          <span>${esc(photo.name || `Фото ${index + 1}`)}</span>
        </button>`;
    }
    return `<div class="admin-photo admin-photo--omitted">${icon("doc")}<span>${esc(photo.name || `Фото ${index + 1}`)}<small>файл не сохранён: мало места</small></span></div>`;
  }

  function renderDetail() {
    const lead = leads.find((item) => item.id === selectedId) || leads[0];
    if (!lead) {
      detailRoot.innerHTML = `
        <div class="admin-detail-empty">
          <p class="admin-kicker">Кабинет Дмитрия · демо</p>
          <h1>Здесь появится<br>новая заявка.</h1>
          <p>После отправки формы на сайте она сохранится в браузере, а в этом кабинете появится карточка с контактами, вложениями и выбранной конфигурацией кухни.</p>
          <a class="admin-link-btn" href="index.html">Открыть сайт «Авеню»</a>
        </div>`;
      mobileBack?.classList.remove("is-on");
      return;
    }
    selectedId = lead.id;
    const isFresh = freshIds.has(lead.id);
    const project = lead.project;
    const photos = lead.photos || [];
    detailRoot.innerHTML = `
      <div class="admin-detail-top">
        <div>
          <p class="admin-kicker">Заявка ${esc(lead.id)} · ${esc(formatDate(lead.createdAt, true))}</p>
          <h1>${esc(projectSubject(lead))}</h1>
        </div>
        <div class="admin-detail-tools">
          <label class="admin-stage-select">Статус
            <select id="adminStage">
              ${Object.entries(STAGES).map(([id, label]) => `<option value="${id}" ${id === (lead.stage || "new") ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
          <button class="admin-icon-btn" id="adminDelete" type="button" aria-label="Удалить заявку" title="Удалить заявку">${icon("close")}</button>
        </div>
      </div>
      ${isFresh ? `<div class="admin-alert">${icon("bell")}<div><b>Новое уведомление с сайта</b><span>Заявка пришла только что. В рабочей версии такое сообщение приходит Дмитрию в MAX.</span></div></div>` : ""}

      <div class="admin-detail-grid">
        <section class="admin-card admin-card--contact">
          <p class="admin-card__label">Контакт</p>
          <h2>${esc(lead.name || "Имя не указано")}</h2>
          <div class="admin-contact-lines">
            <a href="tel:${esc((lead.phone || "").replace(/[^\d+]/g, ""))}">${esc(lead.phone || "Телефон не указан")}</a>
            <span>${esc(CHANNELS[lead.channel] || lead.channelLabel || "Канал не выбран")}</span>
          </div>
          <p class="admin-comment">${esc(lead.comment || "Комментарий не оставлен.")}</p>
        </section>

        <section class="admin-card">
          <p class="admin-card__label">Вводные</p>
          <dl class="admin-facts">
            <div><dt>Что заказать</dt><dd>${esc(lead.typeLabel || "—")}</dd></div>
            <div><dt>Размеры помещения</dt><dd>${esc(lead.roomSize || "не указаны")}</dd></div>
            <div><dt>Бюджет</dt><dd>${esc(money(lead.budget))}</dd></div>
            <div><dt>Источник</dt><dd>${lead.workId ? `Проект «${esc(lead.projectTitle || "")}»` : project ? "3D-планировщик" : "Страница сайта"}</dd></div>
          </dl>
        </section>

        ${photos.length ? `
          <section class="admin-card admin-card--wide">
            <p class="admin-card__label">Фото помещения или эскиз · ${photos.length}</p>
            <div class="admin-photos">${photos.map(photoMarkup).join("")}</div>
          </section>` : ""}

        ${project ? `
          <section class="admin-card admin-card--wide admin-project">
            <div class="admin-project__head">
              <div>
                <p class="admin-card__label">Приложенный 3D-проект</p>
                <h2>${esc(project.title || "Кухня из планировщика")}</h2>
              </div>
              <div class="admin-project__estimate"><small>Ориентир</small><b>${esc(range(project.estimate))}</b></div>
            </div>
            <div class="admin-project__specs">
              <span>${esc(project.layoutLabel || "")}</span>
              <span>${project.w} × ${project.d} × ${project.h} см</span>
              <span>${esc((project.material || "").toUpperCase())}</span>
              <span>${project.hardware === "blum" ? "Blum" : project.hardware === "hettich" ? "Hettich" : "Стандартная фурнитура"}</span>
              ${project.soft ? "<span>Доводчики</span>" : ""}
              ${project.glass ? "<span>Стеклянный верх</span>" : ""}
              ${project.handles ? "<span>Ручки</span>" : "<span>Без ручек</span>"}
            </div>
            ${project.summary ? `<p class="admin-project__summary">${esc(project.summary)}</p>` : ""}
            ${project.shots?.length ? `<div class="admin-project__shots">${project.shots.map((shot, index) => `<img src="${esc(shot)}" alt="Ракурс ${index + 1} 3D-проекта">`).join("")}</div>` : ""}
            <details class="admin-project__details">
              <summary>Состав проекта и смета</summary>
              <div class="admin-project__table">
                ${(project.estimate?.items || []).map((item) => `<div><span>${esc(item.name)}</span><b>${esc(money(item.price))}</b></div>`).join("") || "<p>Модули не добавлены.</p>"}
              </div>
            </details>
            <div class="admin-project__actions">
              <button class="admin-download" id="adminOpenProject" type="button">Открыть в 3D</button>
              <button class="admin-download" id="adminDownloadProject" type="button">${icon("download")} Скачать 3D-проект .json</button>
            </div>
          </section>` : ""}

        ${lead.workId ? `
          <section class="admin-card admin-card--wide admin-refproject">
            <p class="admin-card__label">Проект, который заинтересовал</p>
            <h2>${esc(lead.projectTitle || "")}</h2>
            <p>${esc(lead.projectDetail || "")}</p>
          </section>` : ""}
      </div>
      <p class="admin-demo-foot">Демо-режим. Заявки и вложения хранятся только в этом браузере (localStorage) и не отправляются в MAX или CRM. Для рабочего запуска подключите серверный webhook и передачу файлов.</p>`;
    mobileBack?.classList.add("is-on");
    bindDetail(lead);
  }

  function bindDetail(lead) {
    const stage = document.querySelector("#adminStage");
    stage?.addEventListener("change", () => {
      const result = STORE.update(lead.id, { stage: stage.value });
      if (!result.ok) {
        stage.value = lead.stage || "new";
        alert("Не удалось сохранить статус: в браузере нет места для локальных данных.");
      }
    });
    document.querySelector("#adminDelete")?.addEventListener("click", () => {
      if (!confirm(`Удалить демо-заявку ${lead.id}?`)) return;
      STORE.remove(lead.id);
      selectedId = null;
    });
    document.querySelector("#adminDownloadProject")?.addEventListener("click", () => {
      const config = lead.project?.fullConfig || { project: lead.project, lead: { ...lead, photos: undefined, project: undefined } };
      const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `Проект-${lead.id}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    });
    document.querySelector("#adminOpenProject")?.addEventListener("click", () => {
      const config = lead.project?.fullConfig;
      if (!config) return;
      try {
        localStorage.setItem("avenu-pending-project", JSON.stringify({ id: lead.id, config }));
        window.open(`index.html?project=${encodeURIComponent(lead.id)}#planner`, "_blank", "noopener");
      } catch (_) {
        alert("Не удалось открыть проект в 3D: в браузере недостаточно места.");
      }
    });
    document.querySelectorAll("[data-admin-photo]").forEach((button) => {
      button.addEventListener("click", () => openPhoto(Number(button.dataset.adminPhoto)));
    });
  }

  function photoDialog() {
    let d = document.querySelector("#adminPhotoDialog");
    if (d) return d;
    d = document.createElement("dialog");
    d.id = "adminPhotoDialog";
    d.className = "admin-photo-dialog";
    d.innerHTML = `<button type="button" aria-label="Закрыть фото">${icon("close")}</button><img src="" alt=""><p></p>`;
    document.body.append(d);
    d.addEventListener("click", (event) => { if (event.target === d || event.target.closest("button")) d.close(); });
    return d;
  }
  function openPhoto(index) {
    const lead = leads.find((item) => item.id === selectedId);
    const photo = lead?.photos?.[index];
    if (!photo?.dataUrl) return;
    const d = photoDialog();
    const img = d.querySelector("img");
    img.src = photo.dataUrl;
    img.alt = photo.name || "Вложение из заявки";
    d.querySelector("p").textContent = photo.name || "Фото из заявки";
    if (!d.open) d.showModal();
  }

  function render() {
    renderPending = false;
    const query = new URLSearchParams(location.search);
    if (query.get("id")) selectedId = query.get("id");
    if (leads.length && !leads.some((item) => item.id === selectedId)) selectedId = leads[0].id;
    renderList();
    renderDetail();
    countRoot.textContent = String(leads.length);
    newRoot.textContent = String(leads.filter((item) => item.stage === "new").length);
    clearButton.disabled = !leads.length;
    document.title = leads.some((item) => item.stage === "new") ? `(${leads.filter((item) => item.stage === "new").length}) Заявки с сайта — Авеню` : "Заявки с сайта — Авеню";
  }

  function apply(list) {
    const incomingIds = new Set(list.map((item) => item.id));
    const newItems = list.filter((item) => !previousIds.has(item.id));
    if (previousIds.size && newItems.length) {
      newItems.forEach((item) => freshIds.add(item.id));
      selectedId = newItems[0].id;
    }
    leads = list;
    previousIds = incomingIds;
    renderPending = true;
    requestAnimationFrame(render);
  }

  listRoot.addEventListener("click", (event) => {
    const item = event.target.closest("[data-lead-id]");
    if (!item) return;
    selectedId = item.dataset.leadId;
    freshIds.delete(selectedId);
    history.replaceState(null, "", `?id=${encodeURIComponent(selectedId)}`);
    render();
    if (window.matchMedia("(max-width: 760px)").matches) detailRoot.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  mobileBack?.addEventListener("click", () => {
    listRoot.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  clearButton?.addEventListener("click", () => {
    if (!leads.length) return;
    if (!confirm("Удалить все демо-заявки из этого браузера? Это действие нельзя отменить.")) return;
    STORE.clear();
  });
  STORE.subscribe(apply);

  leads = STORE.read();
  previousIds = new Set(leads.map((item) => item.id));
  render();
  // If the inbox was opened from a fresh lead, show it as the active notification.
  if (selectedId) freshIds.add(selectedId);
  render();
})();
