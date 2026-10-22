// 행사 관리 보조 탭 (A 페이지 전용). app.js의 공용 함수(supabaseRequest, escapeHtml 등)를 사용한다.
(() => {
  const board = document.querySelector("#eventBoard");
  if (!board) return;

  const EVENT_TABLE = String(window.SUPABASE_CONFIG?.eventTable || "school_events");
  const LOG_TABLE = String(window.SUPABASE_CONFIG?.eventLogTable || "school_event_logs");
  const LOCAL_KEY = "school-planner-events-v1";
  const VIEW_KEY = "school-planner-page-view";
  const DEFAULT_STAGES = ["기획", "안내", "접수·제출", "준비", "실시", "정리"];
  const LOG_TYPES = {
    notice: "안내",
    submit: "제출요청",
    plan: "일정",
    note: "진행메모",
  };
  const ICON_PATHS = {
    edit: "m12 20 9-9-8-8-9 9-1 9 9-1ZM14 5l5 5",
    delete: "M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15",
  };

  const store = {
    events: [],
    logs: [],
    selectedId: null,
    logFilter: "all",
    showArchived: false,
    useDatabase: isSupabaseConfigured(),
    loaded: false,
    loading: false,
  };

  const el = {
    pageTabs: document.querySelectorAll("[data-page-view]"),
    overview: document.querySelector(".overview"),
    layout: document.querySelector("main.layout"),
    toggleArchived: document.querySelector("#toggleArchivedEventsButton"),
    list: document.querySelector("#eventList"),
    eventForm: document.querySelector("#eventForm"),
    editingEventId: document.querySelector("#editingEventId"),
    eventFormTitle: document.querySelector("#eventFormTitle"),
    eventSubmitLabel: document.querySelector("#eventSubmitLabel"),
    cancelEventEdit: document.querySelector("#cancelEventEditButton"),
    eventTitleInput: document.querySelector("#eventTitleInput"),
    eventStartInput: document.querySelector("#eventStartInput"),
    eventEndInput: document.querySelector("#eventEndInput"),
    eventOwnerInput: document.querySelector("#eventOwnerInput"),
    eventStagesInput: document.querySelector("#eventStagesInput"),
    eventMemoInput: document.querySelector("#eventMemoInput"),
    empty: document.querySelector("#eventEmpty"),
    content: document.querySelector("#eventContent"),
    title: document.querySelector("#eventTitle"),
    meta: document.querySelector("#eventMeta"),
    memo: document.querySelector("#eventMemo"),
    editEvent: document.querySelector("#editEventButton"),
    archiveEvent: document.querySelector("#archiveEventButton"),
    deleteEvent: document.querySelector("#deleteEventButton"),
    stageTrack: document.querySelector("#stageTrack"),
    next: document.querySelector("#eventNext"),
    logFilters: document.querySelector("#logFilters"),
    logForm: document.querySelector("#logForm"),
    editingLogId: document.querySelector("#editingLogId"),
    logDateInput: document.querySelector("#logDateInput"),
    logTypeInput: document.querySelector("#logTypeInput"),
    logContentInput: document.querySelector("#logContentInput"),
    logTargetInput: document.querySelector("#logTargetInput"),
    logDueInput: document.querySelector("#logDueInput"),
    logSubmit: document.querySelector("#logSubmitButton"),
    cancelLogEdit: document.querySelector("#cancelLogEditButton"),
    logTableBody: document.querySelector("#logTableBody"),
  };

  bindEventBoard();
  resetLogForm();
  setPageView(readSavedView());

  function bindEventBoard() {
    el.pageTabs.forEach((button) => {
      button.addEventListener("click", () => setPageView(button.dataset.pageView));
    });

    el.toggleArchived.addEventListener("click", () => {
      store.showArchived = !store.showArchived;
      ensureSelection();
      renderEventBoard();
    });

    el.list.addEventListener("click", (event) => {
      const card = event.target.closest("[data-event-id]");
      if (!card) return;
      selectEvent(card.dataset.eventId);
    });

    el.eventForm.addEventListener("submit", handleEventSubmit);
    el.cancelEventEdit.addEventListener("click", resetEventForm);
    el.editEvent.addEventListener("click", () => startEventEdit(getSelectedEvent()));
    el.archiveEvent.addEventListener("click", toggleArchive);
    el.deleteEvent.addEventListener("click", removeSelectedEvent);

    el.stageTrack.addEventListener("click", (event) => {
      const step = event.target.closest("[data-stage-index]");
      if (step) setCurrentStage(Number(step.dataset.stageIndex));
    });

    el.logFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-log-filter]");
      if (!button) return;
      store.logFilter = button.dataset.logFilter;
      renderLogs();
    });

    el.logForm.addEventListener("submit", handleLogSubmit);
    el.cancelLogEdit.addEventListener("click", resetLogForm);

    el.logTableBody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-log-action]");
      if (!button) return;
      const log = store.logs.find((item) => item.id === button.dataset.logId);
      if (!log) return;
      if (button.dataset.logAction === "edit") startLogEdit(log);
      if (button.dataset.logAction === "delete") removeLog(log);
    });

    el.logTableBody.addEventListener("change", (event) => {
      const checkbox = event.target.closest("[data-log-toggle]");
      if (!checkbox) return;
      const log = store.logs.find((item) => item.id === checkbox.dataset.logToggle);
      if (log) toggleLogDone(log, checkbox.checked);
    });
  }

  function readSavedView() {
    try {
      return localStorage.getItem(VIEW_KEY) === "events" ? "events" : "calendar";
    } catch (error) {
      return "calendar";
    }
  }

  function setPageView(view) {
    const isEvents = view === "events";
    el.pageTabs.forEach((button) => {
      const active = button.dataset.pageView === view;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    el.overview?.classList.toggle("hidden", isEvents);
    el.layout?.classList.toggle("hidden", isEvents);
    board.classList.toggle("hidden", !isEvents);

    try {
      localStorage.setItem(VIEW_KEY, isEvents ? "events" : "calendar");
    } catch (error) {
      // 저장 공간을 쓸 수 없어도 화면 전환은 계속한다.
    }

    if (isEvents && !store.loaded) loadEventData();
  }

  async function loadEventData() {
    store.loaded = true;
    store.loading = true;
    renderEventBoard();

    if (store.useDatabase) {
      try {
        const [eventRows, logRows] = await Promise.all([
          supabaseRequest(`${EVENT_TABLE}?select=*&order=created_at.asc`),
          supabaseRequest(`${LOG_TABLE}?select=*&order=log_date.asc,created_at.asc`),
        ]);
        store.events = eventRows.map(eventFromRow);
        store.logs = logRows.map(logFromRow);
      } catch (error) {
        console.error(error);
        store.useDatabase = false;
        readLocalData();
        showToast("행사 DB에 연결할 수 없어 이 기기에 임시 저장합니다.");
      }
    } else {
      readLocalData();
    }

    store.loading = false;
    ensureSelection();
    renderEventBoard();
  }

  function renderEventBoard() {
    renderEventList();
    renderEventDetail();
  }

  function renderEventList() {
    el.toggleArchived.classList.toggle("active", store.showArchived);
    el.toggleArchived.setAttribute("aria-pressed", String(store.showArchived));

    if (store.loading) {
      el.list.innerHTML = `<div class="empty-state">불러오는 중…</div>`;
      return;
    }

    const events = getVisibleEvents();
    if (!events.length) {
      el.list.innerHTML = `<div class="empty-state">${store.events.length ? "진행 중인 행사가 없습니다." : "아래에서 첫 행사를 추가하세요."}</div>`;
      return;
    }

    const today = getToday();
    el.list.innerHTML = events
      .map((item) => {
        const progress = Math.round(((item.currentStage + 1) / item.stages.length) * 100);
        const lateCount = getEventLogs(item.id).filter((log) => isLateLog(log, today)).length;
        const classes = [
          "event-card",
          item.id === store.selectedId ? "active" : "",
          item.archived ? "is-archived" : "",
        ].join(" ");

        return `
          <button class="${classes}" type="button" data-event-id="${escapeHtml(item.id)}" aria-pressed="${item.id === store.selectedId}">
            <strong>${escapeHtml(item.title)}</strong>
            <span class="event-card-meta">
              <span>${escapeHtml(formatEventPeriod(item))}</span>
              <span>${escapeHtml(item.archived ? "종료" : getEventTiming(item, today))}</span>
            </span>
            <span class="event-progress" aria-hidden="true"><i style="width: ${progress}%"></i></span>
            <span class="event-card-meta">
              <span>${escapeHtml(item.stages[item.currentStage])} 단계</span>
              ${lateCount ? `<span class="event-alert">마감 지남 ${lateCount}</span>` : ""}
            </span>
          </button>
        `;
      })
      .join("");
  }

  function renderEventDetail() {
    const item = getSelectedEvent();
    el.empty.classList.toggle("hidden", Boolean(item));
    el.content.classList.toggle("hidden", !item);

    if (!item) {
      el.empty.textContent = store.loading ? "불러오는 중…" : "왼쪽에서 행사를 추가하거나 선택하세요.";
      return;
    }

    el.title.textContent = item.title;
    el.meta.textContent = [formatEventPeriod(item), item.owner ? `담당 ${item.owner}` : ""].filter(Boolean).join(" · ");
    el.memo.textContent = item.memo;
    el.memo.classList.toggle("hidden", !item.memo);
    el.archiveEvent.textContent = item.archived ? "다시 진행" : "종료 처리";

    renderStages(item);
    renderNextCards(item);
    renderLogs();
  }

  function renderStages(item) {
    el.stageTrack.innerHTML = item.stages
      .map((stage, index) => {
        const stageClass = index < item.currentStage ? "is-done" : index === item.currentStage ? "is-current" : "";
        const mark = index < item.currentStage ? "✓" : String(index + 1);
        const step = `
          <button class="stage-step ${stageClass}" type="button" data-stage-index="${index}" aria-current="${index === item.currentStage ? "step" : "false"}" title="${escapeHtml(stage)} 단계로 표시">
            <b>${mark}</b>
            <span>${escapeHtml(stage)}</span>
          </button>
        `;
        return index === 0 ? step : `<span class="stage-line" aria-hidden="true"></span>${step}`;
      })
      .join("");
  }

  function renderNextCards(item) {
    const today = getToday();
    const openLogs = getEventLogs(item.id).filter((log) => !log.done);
    const nextPlan = openLogs
      .filter((log) => log.type !== "submit" && log.logDate >= today)
      .sort((a, b) => a.logDate.localeCompare(b.logDate))[0];
    const nextDue = openLogs
      .filter((log) => log.type === "submit")
      .sort((a, b) => (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31"))[0];

    el.next.innerHTML = `
      ${renderNextCard("다음 일정", nextPlan, nextPlan?.logDate, today)}
      ${renderNextCard("가장 가까운 제출 마감", nextDue, nextDue?.dueDate, today)}
    `;
  }

  function renderNextCard(label, log, date, today) {
    if (!log) {
      return `<div class="event-next-card"><span>${label}</span><strong class="is-empty">없음</strong></div>`;
    }

    const isLate = Boolean(date) && date < today;
    const details = [date ? `${formatShortDate(date)} · ${formatDday(date, today)}` : "마감일 미정", log.target]
      .filter(Boolean)
      .join(" · ");

    return `
      <div class="event-next-card ${isLate ? "is-late" : ""}">
        <span>${label}</span>
        <strong>${escapeHtml(log.content)}</strong>
        <small>${escapeHtml(details)}</small>
      </div>
    `;
  }

  function renderLogs() {
    const item = getSelectedEvent();
    if (!item) return;

    const today = getToday();
    const logs = getEventLogs(item.id);
    const filters = [["all", "전체"], ...Object.entries(LOG_TYPES)];

    el.logFilters.innerHTML = filters
      .map(([key, label]) => {
        const count = key === "all" ? logs.length : logs.filter((log) => log.type === key).length;
        return `<button class="log-filter ${store.logFilter === key ? "active" : ""}" type="button" data-log-filter="${key}" aria-pressed="${store.logFilter === key}">${label} <span>${count}</span></button>`;
      })
      .join("");

    const visibleLogs = logs.filter((log) => store.logFilter === "all" || log.type === store.logFilter);
    if (!visibleLogs.length) {
      el.logTableBody.innerHTML = `<tr><td class="log-empty" colspan="8">${logs.length ? "해당 구분의 기록이 없습니다." : "위 입력줄에서 안내·제출요청·일정을 기록하세요."}</td></tr>`;
      return;
    }

    el.logTableBody.innerHTML = visibleLogs
      .map((log) => {
        const status = getLogStatus(log, today);
        return `
          <tr class="${log.done ? "is-done" : ""}">
            <td><input type="checkbox" data-log-toggle="${escapeHtml(log.id)}" ${log.done ? "checked" : ""} aria-label="${escapeHtml(log.content)} 완료" /></td>
            <td class="log-date">${escapeHtml(formatShortDate(log.logDate))}</td>
            <td><span class="log-type ${log.type}">${LOG_TYPES[log.type]}</span></td>
            <td class="log-content">${escapeHtml(log.content)}</td>
            <td>${escapeHtml(log.target || "–")}</td>
            <td class="log-date">${log.dueDate ? `${escapeHtml(formatShortDate(log.dueDate))}${log.done ? "" : `<span class="log-dday">${formatDday(log.dueDate, today)}</span>`}` : "–"}</td>
            <td><span class="log-status ${status.className}">${status.label}</span></td>
            <td>
              <div class="log-actions">
                ${iconButton("edit", "수정", log.id)}
                ${iconButton("delete", "삭제", log.id)}
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function iconButton(action, label, logId) {
    return `<button class="icon-button" type="button" data-log-action="${action}" data-log-id="${escapeHtml(logId)}" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${ICON_PATHS[action]}" /></svg></button>`;
  }

  async function handleEventSubmit(event) {
    event.preventDefault();

    const existing = store.events.find((item) => item.id === el.editingEventId.value);
    const title = el.eventTitleInput.value.trim();
    const startDate = el.eventStartInput.value;
    const endDate = el.eventEndInput.value;

    if (!title) {
      showToast("행사명을 입력하세요.");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showToast("종료일은 시작일보다 늦어야 합니다.");
      return;
    }

    const stages = parseStages(el.eventStagesInput.value);
    const draft = normalizeEvent({
      ...(existing || {}),
      id: existing?.id || createId(),
      title,
      startDate,
      endDate,
      owner: el.eventOwnerInput.value,
      memo: el.eventMemoInput.value,
      stages: stages.length ? stages : existing?.stages || DEFAULT_STAGES,
      currentStage: existing?.currentStage || 0,
      createdAt: existing?.createdAt || new Date().toISOString(),
    });

    await saveEvent(draft);
    store.selectedId = draft.id;
    if (draft.archived && !store.showArchived) store.showArchived = true;
    resetEventForm();
    renderEventBoard();
    showToast(existing ? "행사를 수정했습니다." : "행사를 추가했습니다.");
  }

  function startEventEdit(item) {
    if (!item) return;
    el.editingEventId.value = item.id;
    el.eventTitleInput.value = item.title;
    el.eventStartInput.value = item.startDate;
    el.eventEndInput.value = item.endDate;
    el.eventOwnerInput.value = item.owner;
    el.eventStagesInput.value = item.stages.join(", ");
    el.eventMemoInput.value = item.memo;
    el.eventFormTitle.textContent = "행사 수정";
    el.eventSubmitLabel.textContent = "수정 저장";
    el.cancelEventEdit.classList.remove("hidden");
    el.eventForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.eventTitleInput.focus({ preventScroll: true });
  }

  function resetEventForm() {
    el.eventForm.reset();
    el.editingEventId.value = "";
    el.eventFormTitle.textContent = "새 행사";
    el.eventSubmitLabel.textContent = "행사 추가";
    el.cancelEventEdit.classList.add("hidden");
  }

  async function setCurrentStage(index) {
    const item = getSelectedEvent();
    if (!item || index === item.currentStage) return;
    await saveEvent({ ...item, currentStage: index });
    renderEventBoard();
  }

  async function toggleArchive() {
    const item = getSelectedEvent();
    if (!item) return;
    const archived = !item.archived;
    await saveEvent({ ...item, archived });
    ensureSelection();
    renderEventBoard();
    showToast(archived ? "종료된 행사로 옮겼습니다. ‘종료 포함’에서 다시 볼 수 있습니다." : "진행 중인 행사로 되돌렸습니다.");
  }

  async function removeSelectedEvent() {
    const item = getSelectedEvent();
    if (!item) return;

    const logCount = getEventLogs(item.id).length;
    const message = logCount
      ? `"${item.title}" 행사와 기록 ${logCount}건을 삭제할까요?`
      : `"${item.title}" 행사를 삭제할까요?`;
    if (!window.confirm(message)) return;

    store.events = store.events.filter((event) => event.id !== item.id);
    store.logs = store.logs.filter((log) => log.eventId !== item.id);
    if (el.editingEventId.value === item.id) resetEventForm();
    resetLogForm();

    if (store.useDatabase) {
      try {
        // 기록은 외래키 on delete cascade로 함께 삭제된다.
        await supabaseRequest(`${EVENT_TABLE}?id=eq.${encodeURIComponent(item.id)}`, {
          method: "DELETE",
          headers: { Prefer: "return=minimal" },
        });
      } catch (error) {
        console.error(error);
        showToast("DB에서 삭제하지 못했습니다. 새로고침 후 다시 시도하세요.");
      }
    } else {
      writeLocalData();
    }

    store.selectedId = null;
    ensureSelection();
    renderEventBoard();
    showToast("행사를 삭제했습니다.");
  }

  async function handleLogSubmit(event) {
    event.preventDefault();

    const item = getSelectedEvent();
    if (!item) return;

    const content = el.logContentInput.value.trim();
    const logDate = el.logDateInput.value;
    if (!content || !logDate) {
      showToast("날짜와 내용을 입력하세요.");
      return;
    }

    const existing = store.logs.find((log) => log.id === el.editingLogId.value);
    const type = el.logTypeInput.value;
    const draft = normalizeLog({
      id: existing?.id || createId(),
      eventId: item.id,
      logDate,
      type,
      content,
      target: el.logTargetInput.value,
      dueDate: el.logDueInput.value,
      // 이미 지난 안내·메모는 한 일로 기록하고, 제출요청과 앞으로의 일정은 미완료로 둔다.
      done: existing ? existing.done : type !== "submit" && logDate <= getToday(),
      createdAt: existing?.createdAt || new Date().toISOString(),
    });

    await saveLog(draft);
    resetLogForm(type);
    renderEventBoard();
    el.logContentInput.focus();
    showToast(existing ? "기록을 수정했습니다." : "기록을 추가했습니다.");
  }

  function startLogEdit(log) {
    el.editingLogId.value = log.id;
    el.logDateInput.value = log.logDate;
    el.logTypeInput.value = log.type;
    el.logContentInput.value = log.content;
    el.logTargetInput.value = log.target;
    el.logDueInput.value = log.dueDate;
    el.logSubmit.textContent = "수정 저장";
    el.cancelLogEdit.classList.remove("hidden");
    el.logForm.classList.add("is-editing");
    el.logForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
    el.logContentInput.focus({ preventScroll: true });
  }

  function resetLogForm(keepType) {
    el.logForm.reset();
    el.editingLogId.value = "";
    el.logDateInput.value = getToday();
    el.logTypeInput.value = typeof keepType === "string" && LOG_TYPES[keepType] ? keepType : "notice";
    el.logSubmit.textContent = "기록 추가";
    el.cancelLogEdit.classList.add("hidden");
    el.logForm.classList.remove("is-editing");
  }

  async function toggleLogDone(log, done) {
    await saveLog({ ...log, done });
    renderEventBoard();
  }

  async function removeLog(log) {
    if (!window.confirm(`"${log.content}" 기록을 삭제할까요?`)) return;

    store.logs = store.logs.filter((item) => item.id !== log.id);
    if (el.editingLogId.value === log.id) resetLogForm();

    if (store.useDatabase) {
      try {
        await supabaseRequest(`${LOG_TABLE}?id=eq.${encodeURIComponent(log.id)}`, {
          method: "DELETE",
          headers: { Prefer: "return=minimal" },
        });
      } catch (error) {
        console.error(error);
        showToast("DB에서 삭제하지 못했습니다. 새로고침 후 다시 시도하세요.");
      }
    } else {
      writeLocalData();
    }

    renderEventBoard();
  }

  async function saveEvent(item) {
    const normalized = normalizeEvent(item);
    upsertInto(store.events, normalized);

    if (!store.useDatabase) {
      writeLocalData();
      return;
    }

    try {
      const rows = await supabaseRequest(`${EVENT_TABLE}?on_conflict=id`, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([eventToRow(normalized)]),
      });
      if (rows[0]) upsertInto(store.events, eventFromRow(rows[0]));
    } catch (error) {
      console.error(error);
      showToast("행사를 DB에 저장하지 못했습니다. 연결을 확인하세요.");
    }
  }

  async function saveLog(log) {
    const normalized = normalizeLog(log);
    upsertInto(store.logs, normalized);

    if (!store.useDatabase) {
      writeLocalData();
      return;
    }

    try {
      const rows = await supabaseRequest(`${LOG_TABLE}?on_conflict=id`, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([logToRow(normalized)]),
      });
      if (rows[0]) upsertInto(store.logs, logFromRow(rows[0]));
    } catch (error) {
      console.error(error);
      showToast("기록을 DB에 저장하지 못했습니다. 연결을 확인하세요.");
    }
  }

  function selectEvent(id) {
    if (id === store.selectedId) return;
    store.selectedId = id;
    store.logFilter = "all";
    resetLogForm();
    renderEventBoard();
  }

  function ensureSelection() {
    const visible = getVisibleEvents();
    if (!visible.some((item) => item.id === store.selectedId)) {
      store.selectedId = visible[0]?.id || null;
      store.logFilter = "all";
      resetLogForm();
    }
  }

  function getVisibleEvents() {
    return [...store.events]
      .filter((item) => store.showArchived || !item.archived)
      .sort(
        (a, b) =>
          Number(a.archived) - Number(b.archived) ||
          (a.startDate || "9999-12-31").localeCompare(b.startDate || "9999-12-31") ||
          a.title.localeCompare(b.title, "ko"),
      );
  }

  function getSelectedEvent() {
    return store.events.find((item) => item.id === store.selectedId) || null;
  }

  function getEventLogs(eventId) {
    return store.logs
      .filter((log) => log.eventId === eventId)
      .sort((a, b) => a.logDate.localeCompare(b.logDate) || a.createdAt.localeCompare(b.createdAt));
  }

  function isLateLog(log, today) {
    return !log.done && log.type === "submit" && Boolean(log.dueDate) && log.dueDate < today;
  }

  function getLogStatus(log, today) {
    if (log.done) return { label: "완료", className: "is-done" };
    if (isLateLog(log, today)) return { label: "마감 지남", className: "is-late" };
    if (log.type === "submit") return { label: "회수 중", className: "is-waiting" };
    if (log.logDate >= today) return { label: "예정", className: "is-planned" };
    return { label: "미완료", className: "is-waiting" };
  }

  function getEventTiming(item, today) {
    if (!item.startDate) return "날짜 미정";
    if (item.startDate > today) return formatDday(item.startDate, today);
    if ((item.endDate || item.startDate) >= today) return "진행 중";
    return "행사 종료";
  }

  function formatEventPeriod(item) {
    if (!item.startDate && !item.endDate) return "날짜 미정";
    if (!item.endDate || item.endDate === item.startDate) return formatShortDate(item.startDate || item.endDate);
    if (!item.startDate) return `~ ${formatShortDate(item.endDate)}`;
    return `${formatShortDate(item.startDate)} – ${formatShortDate(item.endDate)}`;
  }

  function formatShortDate(value) {
    const date = parseDate(value);
    const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short" }).format(date);
    return `${date.getMonth() + 1}.${date.getDate()} (${weekday})`;
  }

  function formatDday(value, today) {
    const diff = daysBetween(parseDate(today), parseDate(value));
    if (diff === 0) return "D-day";
    return diff > 0 ? `D-${diff}` : `D+${-diff}`;
  }

  function getToday() {
    return toDateInputValue(new Date());
  }

  function parseStages(value) {
    return String(value || "")
      .split(/[,\n]/)
      .map((stage) => stage.trim())
      .filter(Boolean)
      .slice(0, 12);
  }

  function upsertInto(collection, item) {
    const index = collection.findIndex((current) => current.id === item.id);
    if (index >= 0) {
      collection.splice(index, 1, item);
    } else {
      collection.push(item);
    }
  }

  function normalizeEvent(item) {
    const stages = (Array.isArray(item.stages) ? item.stages : [])
      .map((stage) => String(stage).trim())
      .filter(Boolean);
    const finalStages = stages.length ? stages : [...DEFAULT_STAGES];
    const stageIndex = Number.isFinite(Number(item.currentStage)) ? Math.round(Number(item.currentStage)) : 0;

    return {
      id: String(item.id || createId()),
      title: String(item.title || "").trim(),
      startDate: String(item.startDate || ""),
      endDate: String(item.endDate || ""),
      owner: String(item.owner || "").trim(),
      memo: String(item.memo || "").trim(),
      stages: finalStages,
      currentStage: Math.min(Math.max(stageIndex, 0), finalStages.length - 1),
      archived: Boolean(item.archived),
      createdAt: String(item.createdAt || new Date().toISOString()),
    };
  }

  function normalizeLog(log) {
    return {
      id: String(log.id || createId()),
      eventId: String(log.eventId || ""),
      logDate: String(log.logDate || getToday()),
      type: LOG_TYPES[log.type] ? log.type : "note",
      content: String(log.content || "").trim(),
      target: String(log.target || "").trim(),
      dueDate: String(log.dueDate || ""),
      done: Boolean(log.done),
      createdAt: String(log.createdAt || new Date().toISOString()),
    };
  }

  function eventFromRow(row) {
    return normalizeEvent({
      id: row.id,
      title: row.title,
      startDate: row.start_date,
      endDate: row.end_date,
      owner: row.owner,
      memo: row.memo,
      stages: row.stages,
      currentStage: row.current_stage,
      archived: row.archived,
      createdAt: row.created_at,
    });
  }

  function eventToRow(item) {
    return {
      id: item.id,
      title: item.title,
      start_date: item.startDate || null,
      end_date: item.endDate || null,
      owner: item.owner,
      memo: item.memo,
      stages: item.stages,
      current_stage: item.currentStage,
      archived: item.archived,
      created_at: item.createdAt,
      updated_at: new Date().toISOString(),
    };
  }

  function logFromRow(row) {
    return normalizeLog({
      id: row.id,
      eventId: row.event_id,
      logDate: row.log_date,
      type: row.type,
      content: row.content,
      target: row.target,
      dueDate: row.due_date,
      done: row.done,
      createdAt: row.created_at,
    });
  }

  function logToRow(log) {
    return {
      id: log.id,
      event_id: log.eventId,
      log_date: log.logDate,
      type: log.type,
      content: log.content,
      target: log.target,
      due_date: log.dueDate || null,
      done: log.done,
      created_at: log.createdAt,
      updated_at: new Date().toISOString(),
    };
  }

  function readLocalData() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}");
      store.events = (Array.isArray(parsed.events) ? parsed.events : []).map(normalizeEvent);
      store.logs = (Array.isArray(parsed.logs) ? parsed.logs : []).map(normalizeLog);
    } catch (error) {
      store.events = [];
      store.logs = [];
    }
  }

  function writeLocalData() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({ events: store.events, logs: store.logs }));
    } catch (error) {
      showToast("이 기기에 저장하지 못했습니다.");
    }
  }
})();
