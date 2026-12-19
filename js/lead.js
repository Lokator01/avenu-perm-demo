/* Unified lead form, demo submission and manager notification preview. */
(function () {
  "use strict";
  const STORE = window.AVENU_LEADS;
  const esc = STORE.escapeHTML;
  const money = STORE.money;

  const TYPES = {
    kitchen: "Кухня",
    wardrobe: "Шкаф или гардеробная",
    hallway: "Прихожая",
    bedroom: "Спальня или детская",
    dresser: "Тумба",
    other: "Другое"
  };
  const CHANNELS = { max: "MAX", telegram: "Telegram", whatsapp: "WhatsApp", call: "Звонок" };
  const LAYOUTS = { straight: "Прямая", corner: "Угловая", u: "П-образная", island: "С островом" };
  const MAX_PHOTOS = 3;
  const MAX_FILE = 12 * 1024 * 1024;

  let dialog;
  let notifyDialog;
  let state = null;
  let toastTimer;

  function formatDate(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(date).replace(" г.", "");
  }
  function shortNumber(n) {
    return Number(n || 0).toLocaleString("ru-RU").replace(/\u00A0/g, " ");
  }
  function estimateRange(est) {
    if (!est || !est.high) return "";
    return `${shortNumber(est.low)} — ${shortNumber(est.high)} ₽`;
  }
  function cleanComment(text) { return String(text || "").replace(/\s+/g, " ").trim(); }
  function icon(name) {
    const paths = {
      close: '<path d="m6 6 12 12M18 6 6 18"/>',
      check: '<path d="m4.5 12.5 5 5L20 6.5"/>',
      arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
      upload: '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
      shield: '<path d="M12 3 4.5 6v5.5c0 4.3 3 8 7.5 9.5 4.5-1.5 7.5-5.2 7.5-9.5V6L12 3Z"/><path d="m8.5 12 2.4 2.4 4.6-4.8"/>',
      clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/>',
      bell: '<path d="M6 17h12l-1.6-2V10a4.4 4.4 0 0 0-8.8 0v5L6 17Zm4 2.2a2.1 2.1 0 0 0 4 0"/>'
    };
    return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
  }

  function asideHTML(mode) {
    if (mode === "success") {
      return `
        <aside class="lead-aside lead-aside--success" aria-label="О заявке">
          <a class="lead-logo" href="index.html" aria-label="Авеню — на главную"><span>А</span><b>АВЕНЮ</b></a>
          <div class="lead-aside__copy">
            <p class="eyebrow-light">Первый шаг сделан</p>
            <h2>У Дмитрия<br>появился контекст.</h2>
            <p>В рабочей версии заявка уходит одним сообщением в MAX: с типом мебели, контактами, пожеланиями и проектом, если вы его приложили.</p>
          </div>
          <div class="lead-aside__foot">
            <span>${icon("shield")} Демо-режим</span>
            <small>Данные не покидают этот браузер.</small>
          </div>
        </aside>`;
    }
    return `
      <aside class="lead-aside" aria-label="О заявке">
        <a class="lead-logo" href="index.html" aria-label="Авеню — на главную"><span>А</span><b>АВЕНЮ</b></a>
        <div class="lead-aside__copy">
          <p class="eyebrow-light">Заявка Дмитрию</p>
          <h2>Опишите комнату.<br>Остальное обсудим.</h2>
          <p>Фото, размеры и бюджет помогут быстрее понять задачу. Не переживайте, если что-то не готово: для первого разговора этого достаточно.</p>
          <ul class="lead-aside__list">
            <li>${icon("check")} Тип мебели и контекст проекта</li>
            <li>${icon("check")} Фото помещения или эскиз</li>
            <li>${icon("check")} Размеры, бюджет и пожелания</li>
          </ul>
        </div>
        <div class="lead-aside__foot">
          <span>${icon("shield")} Демо-режим</span>
          <small>Заявка сохранится только в этом браузере и не отправится в студию.</small>
        </div>
      </aside>`;
  }

  function contextCard() {
    const ctx = state.context || {};
    if (state.project) {
      const p = state.project;
      const est = state.estimate;
      return `
        <div class="lead-context lead-context--project">
          <div class="lead-context__top">
            <span class="lead-context__tag">3D-проект</span>
            <span class="lead-context__small">${esc(LAYOUTS[p.layout] || "Своя планировка")} · ${p.w} × ${p.d} см</span>
          </div>
          <div class="lead-context__row">
            <div>
              <strong>${esc(ctx.title || "Кухня из планировщика")}</strong>
              <small>${esc(p.summary || "")}</small>
            </div>
            <div class="lead-context__price"><small>Ориентир</small><b>${estimateRange(est)}</b></div>
          </div>
          ${state.preview ? `<img class="lead-context__preview" src="${esc(state.preview)}" alt="Предпросмотр кухни в 3D">` : ""}
          <label class="lead-check"><input type="checkbox" id="leadAttachProject" ${state.attachProject ? "checked" : ""}><span>Приложить проект, расстановку и смету к заявке</span></label>
        </div>`;
    }
    if (ctx.workId || ctx.title) {
      return `
        <div class="lead-context lead-context--work">
          ${ctx.photo ? `<img src="${esc(ctx.photo)}" alt="" loading="lazy">` : ""}
          <div>
            <span class="lead-context__tag">Проект из портфолио</span>
            <strong>${esc(ctx.title || "Работа студии")}</strong>
            ${ctx.detail ? `<small>${esc(ctx.detail)}</small>` : ""}
          </div>
        </div>`;
    }
    return "";
  }

  function typeChips() {
    return Object.entries(TYPES).map(([id, label]) => `<button type="button" class="lead-type${state.type === id ? " is-active" : ""}" data-lead-type="${id}" aria-pressed="${state.type === id}">${esc(label)}</button>`).join("");
  }

  function photosHTML() {
    if (!state.photos.length) return "";
    return state.photos.map((photo, index) => `
      <div class="lead-file">
        <img src="${esc(photo.dataUrl)}" alt="Вложение ${index + 1}">
        <span title="${esc(photo.name)}">${esc(photo.name)}</span>
        <button type="button" data-remove-photo="${index}" aria-label="Удалить ${esc(photo.name)}">${icon("close")}</button>
      </div>`).join("");
  }

  function renderForm() {
    const p = state.project;
    const ctx = state.context || {};
    const budget = p?.budget || "";
    const comment = state.comment || "";
    dialog.innerHTML = `
      <div class="lead-shell">
        ${asideHTML("form")}
        <section class="lead-main">
          <header class="lead-bar">
            <div>
              <p class="lead-bar__kicker">Предварительный расчёт</p>
              <h2>Заявка в «Авеню»</h2>
            </div>
            <button class="lead-x" type="button" data-lead-close aria-label="Закрыть заявку">${icon("close")}</button>
          </header>
          <div class="lead-scroll" id="leadScroll">
            <form class="lead-form" id="leadForm" novalidate autocomplete="on">
              ${contextCard()}
              <fieldset class="lead-block" id="leadTypeBlock">
                <legend>Что вам нужно? <i>выберите один вариант</i></legend>
                <div class="lead-types" role="group" aria-label="Тип мебели">${typeChips()}</div>
              </fieldset>

              <div class="lead-two">
                <label class="lead-field" for="leadRoom">
                  <span>Размеры помещения</span>
                  <input id="leadRoom" name="roomSize" type="text" maxlength="120" value="${esc(state.roomSize || "")}" placeholder="Например, 320 × 240 см">
                </label>
                <label class="lead-field" for="leadBudget">
                  <span>Бюджет, ₽ <i>необязательно</i></span>
                  <input id="leadBudget" name="budget" type="text" inputmode="numeric" maxlength="12" value="${esc(budget)}" placeholder="Например, 250 000">
                </label>
              </div>

              <fieldset class="lead-block lead-upload">
                <legend>Фото помещения или эскиз <i>до 3 файлов</i></legend>
                <input id="leadPhotoInput" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden>
                <label class="lead-drop" for="leadPhotoInput" tabindex="0">
                  <span class="lead-drop__icon">${icon("upload")}</span>
                  <span><b>Добавьте фото или перетащите файл</b><small>JPG, PNG или WebP · можно выбрать несколько</small></span>
                </label>
                <div class="lead-files" id="leadFiles">${photosHTML()}</div>
                <p class="lead-upload__status" id="leadPhotoStatus" aria-live="polite"></p>
              </fieldset>

              <label class="lead-field" for="leadComment">
                <span>Комплектация и пожелания <i>необязательно</i></span>
                <textarea id="leadComment" name="comment" rows="3" maxlength="1400" placeholder="Что важно учесть: планировка, техника, материалы, хранение, сроки">${esc(comment)}</textarea>
              </label>

              <fieldset class="lead-block lead-contact">
                <legend>Как с вами связаться</legend>
                <div class="lead-two">
                  <label class="lead-field" for="leadName">
                    <span>Имя</span>
                    <input id="leadName" name="name" type="text" autocomplete="name" maxlength="80" placeholder="Как к вам обращаться" value="${esc(state.name || "")}">
                  </label>
                  <label class="lead-field" for="leadPhone">
                    <span>Телефон</span>
                    <input id="leadPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="24" placeholder="+7 900 000-00-00" value="${esc(state.phone || "")}">
                  </label>
                </div>
                <label class="lead-field lead-channel" for="leadChannel">
                  <span>Удобный канал связи</span>
                  <select id="leadChannel" name="channel">
                    ${Object.entries(CHANNELS).map(([id, label]) => `<option value="${id}" ${state.channel === id ? "selected" : ""}>${esc(label)}</option>`).join("")}
                  </select>
                </label>
              </fieldset>

              <div class="lead-error" id="leadError" role="alert" aria-live="assertive"></div>
              <div class="lead-submit-row">
                <button class="lead-submit" type="submit">Отправить заявку ${icon("arrow")}</button>
                <p>${icon("shield")} <span>Это демо: заявка сохранится в браузере и не уйдёт в студию. Не указывайте реальные персональные данные.</span></p>
              </div>
            </form>
          </div>
        </section>
      </div>`;
  }

  function renderPhotos() {
    const root = dialog.querySelector("#leadFiles");
    if (root) root.innerHTML = photosHTML();
  }
  function setPhotoStatus(text) {
    const el = dialog.querySelector("#leadPhotoStatus");
    if (el) el.textContent = text || "";
  }
  function showError(text) {
    const el = dialog.querySelector("#leadError");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("is-visible", Boolean(text));
    if (text) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function resetInvalid() {
    dialog.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
    dialog.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    showError("");
  }

  function open(project = null, estimate = null, preview = null, context = {}) {
    if (!dialog) return;
    const type = typeof context.type === "string" ? context.type : "";
    state = {
      project: project || null,
      estimate: estimate || null,
      preview: typeof preview === "string" && preview.startsWith("data:image/") ? preview : null,
      context: { ...context },
      type: Object.hasOwn(TYPES, type) ? type : project ? "kitchen" : "",
      attachProject: Boolean(project && estimate),
      photos: [],
      roomSize: context.roomSize || "",
      comment: context.comment || (context.workId && context.title ? `Хочу обсудить похожий проект: «${context.title}».` : ""),
      name: "",
      phone: "",
      channel: "max"
    };
    renderForm();
    if (!dialog.open) dialog.showModal();
    const scroll = dialog.querySelector("#leadScroll");
    if (scroll) scroll.scrollTop = 0;
    requestAnimationFrame(() => {
      const focusEl = state.type ? dialog.querySelector("#leadRoom") : dialog.querySelector(".lead-type");
      focusEl?.focus({ preventScroll: true });
    });
  }

  function close() {
    if (dialog?.open) dialog.close();
  }

  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith("image/")) return reject(new Error("Это не изображение. Подойдут JPG, PNG или WebP."));
      if (file.size > MAX_FILE) return reject(new Error("Файл больше 12 МБ. Выберите изображение поменьше."));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = 1100;
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const context = canvas.getContext("2d");
          context.fillStyle = "#f4ede2";
          context.fillRect(0, 0, w, h);
          context.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          resolve({ dataUrl: canvas.toDataURL("image/jpeg", 0.72), width: w, height: h });
        } catch (error) {
          URL.revokeObjectURL(url);
          reject(new Error("Не удалось обработать изображение. Попробуйте другой файл."));
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Не удалось открыть файл. Подойдут JPG, PNG или WebP."));
      };
      img.src = url;
    });
  }

  async function addFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (!state || !dialog.querySelector("#leadForm")) return;
    setPhotoStatus("Обрабатываем фото…");
    let added = 0;
    let lastError = "";
    for (const file of files) {
      if (state.photos.length >= MAX_PHOTOS) {
        lastError = `Можно приложить не больше ${MAX_PHOTOS} фото.`;
        break;
      }
      try {
        const processed = await fileToDataURL(file);
        state.photos.push({ name: file.name || "Фото", ...processed });
        added++;
      } catch (error) {
        lastError = error.message || "Не удалось добавить файл.";
      }
    }
    const input = dialog.querySelector("#leadPhotoInput");
    if (input) input.value = "";
    if (!dialog.querySelector("#leadForm")) return;
    renderPhotos();
    setPhotoStatus(added ? `Добавлено: ${added}. Всего фото: ${state.photos.length} из ${MAX_PHOTOS}.${lastError ? " " + lastError : ""}` : lastError);
  }

  function validateForm() {
    resetInvalid();
    const get = (id) => dialog.querySelector(`#${id}`);
    const name = get("leadName");
    const phone = get("leadPhone");
    const budget = get("leadBudget");
    const room = get("leadRoom");
    const comment = get("leadComment");
    const channel = get("leadChannel");
    const issues = [];
    if (!state.type) {
      dialog.querySelector("#leadTypeBlock")?.classList.add("is-invalid");
      issues.push({ el: dialog.querySelector(".lead-type"), text: "Выберите, какая мебель вам нужна." });
    }
    if (!name.value.trim()) {
      name.closest(".lead-field")?.classList.add("is-invalid");
      name.setAttribute("aria-invalid", "true");
      issues.push({ el: name, text: "Укажите имя — как к вам обращаться." });
    }
    const digits = phone.value.replace(/\D/g, "");
    if (!/^(?:7|8)?\d{10}$/.test(digits)) {
      phone.closest(".lead-field")?.classList.add("is-invalid");
      phone.setAttribute("aria-invalid", "true");
      issues.push({ el: phone, text: "Укажите телефон в формате +7 900 000-00-00." });
    }
    const budgetRaw = budget.value.replace(/[\s\u00A0]/g, "");
    if (budgetRaw && (!/^\d+$/.test(budgetRaw) || Number(budgetRaw) <= 0)) {
      budget.closest(".lead-field")?.classList.add("is-invalid");
      budget.setAttribute("aria-invalid", "true");
      issues.push({ el: budget, text: "Бюджет укажите числом в рублях или оставьте поле пустым." });
    }
    if (issues.length) {
      showError(issues[0].text);
      issues[0].el?.focus();
      return null;
    }
    return {
      type: state.type,
      name: name.value.trim(),
      phone: STORE.formatPhone(digits),
      channel: channel.value || "max",
      roomSize: room.value.trim(),
      budget: budgetRaw ? Number(budgetRaw) : null,
      comment: comment.value.trim()
    };
  }

  function buildLead(data) {
    const ctx = state.context || {};
    const p = state.project;
    const attach = Boolean(p && state.attachProject);
    const now = new Date();
    const id = "AV-" + now.toISOString().slice(2, 10).replaceAll("-", "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    const lead = {
      id,
      createdAt: now.toISOString(),
      type: data.type,
      typeLabel: TYPES[data.type] || "Проект",
      name: data.name,
      phone: data.phone,
      channel: data.channel,
      channelLabel: CHANNELS[data.channel] || data.channel,
      roomSize: data.roomSize,
      budget: data.budget,
      comment: data.comment,
      localOnly: true,
      stage: "new",
      workId: ctx.workId || null,
      projectTitle: ctx.title || null,
      projectDetail: ctx.detail || null,
      photos: state.photos.map((photo) => ({ name: photo.name, dataUrl: photo.dataUrl, width: photo.width, height: photo.height }))
    };
    if (attach) {
      lead.project = {
        title: ctx.title || "Кухня из 3D-планировщика",
        summary: p.summary || "",
        layout: p.layout || "",
        layoutLabel: LAYOUTS[p.layout] || "Своя планировка",
        w: p.w, d: p.d, h: p.h,
        material: p.material, hardware: p.hardware,
        upper: p.upper, lower: p.lower, top: p.top, apron: p.apron,
        glass: Boolean(p.glass), handles: Boolean(p.handles), soft: Boolean(p.soft),
        items: Array.isArray(p.items) ? p.items.map((item) => ({ name: item.name || item.type, w: item.w, type: item.type })) : [],
        fullConfig: p,
        estimate: state.estimate ? { low: state.estimate.low, high: state.estimate.high, items: state.estimate.items || [] } : null
      };
    }
    return lead;
  }

  function renderSuccess(result) {
    const lead = result.lead;
    const p = state.project;
    const attach = Boolean(lead.project);
    state.lastLead = lead;
    dialog.innerHTML = `
      <div class="lead-shell">
        ${asideHTML("success")}
        <section class="lead-main">
          <header class="lead-bar">
            <div>
              <p class="lead-bar__kicker">Готово</p>
              <h2>Заявка собрана</h2>
            </div>
            <button class="lead-x" type="button" data-lead-close aria-label="Закрыть">${icon("close")}</button>
          </header>
          <div class="lead-scroll">
            <div class="lead-success">
              <div class="lead-success__mark">${icon("check")}</div>
              <p class="lead-success__id">Заявка ${esc(lead.id)}</p>
              <h2>Дмитрий получил бы<br>всё одним сообщением.</h2>
              <p class="lead-success__lead">Тип мебели, контакты, размеры, бюджет и пожелания уже собраны. ${attach ? "Проект из планировщика приложен отдельным блоком." : lead.workId ? "В заявке отмечено, какой проект вас заинтересовал." : "Можно переходить к первому разговору."}</p>
              <dl class="lead-summary">
                <div><dt>Запрос</dt><dd>${esc(lead.typeLabel)}${lead.projectTitle ? ` · ${esc(lead.projectTitle)}` : ""}</dd></div>
                <div><dt>Контакт</dt><dd>${esc(lead.name)}, ${esc(lead.phone)} <small>${esc(lead.channelLabel)}</small></dd></div>
                <div><dt>Размеры</dt><dd>${esc(lead.roomSize || "не указаны")}</dd></div>
                <div><dt>Бюджет</dt><dd>${esc(money(lead.budget))}</dd></div>
                ${attach && lead.project?.estimate ? `<div><dt>Ориентир проекта</dt><dd>${esc(estimateRange(lead.project.estimate))}</dd></div>` : ""}
                <div><dt>Вложения</dt><dd>${lead.photos.length ? `${lead.photos.length} фото` : "без фото"}${attach ? " · 3D-проект" : ""}</dd></div>
              </dl>
              ${result.stripped ? `<p class="lead-notice">В браузере мало места, поэтому фото остались только в названиях. Остальные данные заявки сохранены.</p>` : ""}
              <div class="lead-success__actions">
                <button class="lead-submit" type="button" data-show-notification>${icon("bell")} Показать уведомление Дмитрию</button>
                <a class="lead-outline" href="admin.html?id=${encodeURIComponent(lead.id)}" target="_blank" rel="noopener">Открыть кабинет заявок</a>
                <button class="lead-text-btn" type="button" data-lead-close>Вернуться на сайт</button>
              </div>
              <p class="lead-demo-note">${icon("shield")} Демо. Заявка сохранена только в этом браузере. В рабочей версии она ушла бы в MAX Дмитрию.</p>
            </div>
          </div>
        </section>
      </div>`;
  }

  function ensureNotifyDialog() {
    if (notifyDialog) return notifyDialog;
    notifyDialog = document.createElement("dialog");
    notifyDialog.id = "manager-notify";
    notifyDialog.className = "manager-notify";
    notifyDialog.setAttribute("aria-label", "Демо-уведомление менеджеру");
    document.body.append(notifyDialog);
    notifyDialog.addEventListener("click", (event) => {
      if (event.target === notifyDialog || event.target.closest("[data-notify-close]")) notifyDialog.close();
    });
    return notifyDialog;
  }

  function openNotification(lead) {
    const nd = ensureNotifyDialog();
    const p = lead.project;
    const subject = lead.projectTitle || lead.typeLabel;
    const photos = lead.photos || [];
    nd.innerHTML = `
      <div class="mn-shell">
        <div class="mn-bar">
          <span class="mn-demo">Демо-уведомление</span>
          <button type="button" data-notify-close aria-label="Закрыть уведомление">${icon("close")}</button>
        </div>
        <div class="mn-phone">
          <div class="mn-phone__top"><b>MAX</b><span>сейчас</span></div>
          <div class="mn-sender">
            <div class="mn-avatar">А</div>
            <div><b>Авеню · заявки с сайта</b><small>бот студии · демо</small></div>
          </div>
          <article class="mn-message">
            <p class="mn-kicker">Новая заявка с сайта</p>
            <h2>${esc(lead.typeLabel)}${lead.projectTitle && !lead.projectTitle.startsWith(lead.typeLabel) ? ` · ${esc(lead.projectTitle)}` : ""}</h2>
            <p class="mn-from"><b>${esc(lead.name)}</b> · ${esc(lead.phone)} <span>${esc(lead.channelLabel)}</span></p>
            <dl class="mn-details">
              <div><dt>Размеры</dt><dd>${esc(lead.roomSize || "не указаны")}</dd></div>
              <div><dt>Бюджет</dt><dd>${esc(money(lead.budget))}</dd></div>
              <div><dt>Вложения</dt><dd>${photos.length ? `${photos.length} фото помещения или эскиза` : "фото не приложено"}</dd></div>
            </dl>
            ${lead.comment ? `<p class="mn-comment">${esc(lead.comment)}</p>` : ""}
            ${p ? `<div class="mn-project"><small>${esc(p.layoutLabel)} · ${p.w} × ${p.d} см · ${esc(p.summary || "")}</small>${p.estimate ? `<b>Ориентир: ${esc(estimateRange(p.estimate))}</b>` : ""}</div>` : ""}
            ${lead.workId ? `<p class="mn-source">Интересует проект «${esc(lead.projectTitle || "")}» из портфолио.</p>` : ""}
            <p class="mn-foot">Так в рабочей версии выглядит сообщение Дмитрию в MAX. Сейчас это демонстрация: заявка никуда не отправлена.</p>
          </article>
          <div class="mn-actions">
            <a class="mn-primary" href="admin.html?id=${encodeURIComponent(lead.id)}" target="_blank" rel="noopener">Открыть кабинет заявок</a>
            <button class="mn-secondary" type="button" data-notify-close>Закрыть</button>
          </div>
        </div>
      </div>`;
    if (!nd.open) nd.showModal();
  }

  async function handleSubmit(event) {
    if (!event.target.matches("#leadForm")) return;
    event.preventDefault();
    const data = validateForm();
    if (!data) return;
    const lead = buildLead(data);
    const result = STORE.add(lead);
    if (!result.ok) {
      showError("Не удалось сохранить демо-заявку: в браузере нет места для локальных данных. Попробуйте очистить хранилище или открыть сайт в другом браузере.");
      return;
    }
    renderSuccess(result);
    dialog.querySelector(".lead-main")?.scrollTo?.(0, 0);
  }

  function setFieldValue(id, value) {
    const el = dialog.querySelector(`#${id}`);
    if (el) el.value = value;
  }

  function init() {
    dialog = document.createElement("dialog");
    dialog.id = "lead-dialog";
    dialog.className = "lead-dialog";
    dialog.setAttribute("aria-label", "Заявка в мебельную студию «Авеню»");
    document.body.append(dialog);

    dialog.addEventListener("click", async (event) => {
      const target = event.target;
      if (target === dialog) { close(); return; }
      if (target.closest("[data-lead-close]")) { close(); return; }

      const typeButton = target.closest("[data-lead-type]");
      if (typeButton && state) {
        state.type = typeButton.dataset.leadType;
        dialog.querySelectorAll("[data-lead-type]").forEach((btn) => {
          const active = btn.dataset.leadType === state.type;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });
        dialog.querySelector("#leadTypeBlock")?.classList.remove("is-invalid");
        return;
      }

      const removePhoto = target.closest("[data-remove-photo]");
      if (removePhoto && state) {
        state.photos.splice(Number(removePhoto.dataset.removePhoto), 1);
        renderPhotos();
        setPhotoStatus(state.photos.length ? `Фото: ${state.photos.length} из ${MAX_PHOTOS}.` : "");
        return;
      }

      const drop = target.closest(".lead-drop");
      if (drop) {
        // Clicking a label opens the file input natively; keyboard Enter/Space needs help.
        if (event.detail === 0) dialog.querySelector("#leadPhotoInput")?.click();
        return;
      }

      if (target.closest("[data-show-notification]")) {
        if (state?.lastLead) openNotification(state.lastLead);
        return;
      }
    });

    dialog.addEventListener("change", async (event) => {
      const target = event.target;
      if (target.id === "leadPhotoInput") {
        await addFiles(target.files);
      } else if (target.id === "leadAttachProject" && state) {
        state.attachProject = target.checked;
      } else if (target.id === "leadChannel" && state) {
        state.channel = target.value;
      }
    });

    dialog.addEventListener("input", (event) => {
      const target = event.target;
      if (target.closest(".lead-field")) target.closest(".lead-field").classList.remove("is-invalid");
      if (target.getAttribute("aria-invalid")) target.removeAttribute("aria-invalid");
      if (target.closest("#leadForm")) showError("");
      if (state && target.id === "leadRoom") state.roomSize = target.value;
      if (state && target.id === "leadComment") state.comment = target.value;
      if (state && target.id === "leadName") state.name = target.value;
      if (state && target.id === "leadPhone") state.phone = target.value;
      if (state && target.id === "leadBudget") state.budgetRaw = target.value;
    });

    dialog.addEventListener("focusout", (event) => {
      if (event.target.id === "leadPhone" && event.target.value.trim()) {
        const digits = event.target.value.replace(/\D/g, "");
        if (/^(?:7|8)?\d{10}$/.test(digits)) event.target.value = STORE.formatPhone(digits);
      }
      if (event.target.id === "leadBudget" && event.target.value.trim()) {
        const raw = event.target.value.replace(/[\s\u00A0]/g, "");
        if (/^\d+$/.test(raw) && Number(raw) >= 1000) event.target.value = Number(raw).toLocaleString("ru-RU").replace(/\u00A0/g, " ");
      }
    });

    dialog.addEventListener("submit", handleSubmit);

    dialog.addEventListener("dragover", (event) => {
      const drop = event.target.closest?.(".lead-drop");
      if (!drop) return;
      event.preventDefault();
      drop.classList.add("is-dragover");
    });
    dialog.addEventListener("dragleave", (event) => {
      const drop = event.target.closest?.(".lead-drop");
      if (drop) drop.classList.remove("is-dragover");
    });
    dialog.addEventListener("drop", async (event) => {
      const drop = event.target.closest?.(".lead-drop");
      if (!drop) return;
      event.preventDefault();
      drop.classList.remove("is-dragover");
      await addFiles(event.dataTransfer?.files);
    });

    dialog.addEventListener("close", () => {
      dialog.querySelectorAll(".is-dragover").forEach((el) => el.classList.remove("is-dragover"));
    });

    document.addEventListener("click", (event) => {
      const trigger = event.target.closest?.("[data-lead]");
      if (!trigger) return;
      event.preventDefault();
      const ctx = {};
      if (trigger.dataset.leadType && Object.hasOwn(TYPES, trigger.dataset.leadType)) ctx.type = trigger.dataset.leadType;
      if (trigger.dataset.leadWork) ctx.workId = trigger.dataset.leadWork;
      if (trigger.dataset.leadTitle) ctx.title = trigger.dataset.leadTitle;
      if (trigger.dataset.leadDetail) ctx.detail = trigger.dataset.leadDetail;
      if (trigger.dataset.leadComment) ctx.comment = trigger.dataset.leadComment;
      if (trigger.dataset.leadPhoto) ctx.photo = trigger.dataset.leadPhoto;
      open(null, null, null, ctx);
    });
  }

  window.openLead = function (project, estimate, preview, context) {
    open(project || null, estimate || null, preview || null, context || {});
  };
  window.AVENU_LEAD = { open, close, openNotification };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
