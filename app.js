(() => {
  const TOTAL_NUMBERS = 45;
  const STORAGE_KEY = "raceys_bonus_ball_entries_v1";
  const RESET_AT_KEY = "raceys_bonus_ball_reset_at_v1";
  const THEME_STORAGE_KEY = "raceys_bonus_ball_theme_v1";
  const SYNC_INTERVAL_MS = 8000;
  const THEMES = ["green", "red", "purple"];
  const THEME_META_COLORS = {
    green: "#0f3b2a",
    red: "#4a1216",
    purple: "#2d1647",
  };

  const themeColorMeta = document.getElementById("theme-color-meta");
  const ballGrid = document.getElementById("ball-grid");
  const soldCountEl = document.getElementById("sold-count");
  const remainingCountEl = document.getElementById("remaining-count");
  const progressBarEl = document.getElementById("progress-bar");
  const progressFillEl = document.getElementById("progress-fill");

  const modalBackdrop = document.getElementById("claim-modal-backdrop");
  const modalCloseBtn = document.getElementById("modal-close-btn");
  const stepClaimEl = document.getElementById("step-claim");
  const stepPaymentEl = document.getElementById("step-payment");

  const claimBallBadge = document.getElementById("claim-ball-badge");
  const modalTitle = document.getElementById("modal-title");
  const claimForm = document.getElementById("claim-form");
  const entryNameInput = document.getElementById("entry-name");
  const entryMobileInput = document.getElementById("entry-mobile");
  const errorNameEl = document.getElementById("error-name");
  const errorMobileEl = document.getElementById("error-mobile");
  const claimSubmitBtn = document.getElementById("claim-submit-btn");
  const claimBtnText = document.getElementById("claim-btn-text");

  const paymentHeading = document.getElementById("payment-heading");
  const paymentBallBadge = document.getElementById("payment-ball-badge");
  const backToBoardBtn = document.getElementById("back-to-board-btn");

  const refreshBoardBtn = document.getElementById("refresh-board-btn");
  const refreshModalBackdrop = document.getElementById("refresh-modal-backdrop");
  const refreshModalCloseBtn = document.getElementById(
    "refresh-modal-close-btn"
  );
  const confirmRefreshBtn = document.getElementById("confirm-refresh-btn");
  const cancelRefreshBtn = document.getElementById("cancel-refresh-btn");
  const toastContainer = document.getElementById("toast-container");

  let selectedNumber = null;
  let isSubmitting = false;
  let isSyncing = false;
  let hasRemoteBackend = false;
  let isInitialSyncDone = false;
  let syncIntervalId = null;
  let lastResetAt = loadLocalResetAt();
  let entries = loadLocalEntries();
  let currentTheme = loadTheme();
  const ballCells = new Map();

  function loadTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return THEMES.includes(saved) ? saved : "green";
    } catch {
      return "green";
    }
  }

  function applyTheme(theme) {
    currentTheme = THEMES.includes(theme) ? theme : "green";
    if (currentTheme === "green") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", currentTheme);
    }
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        "content",
        THEME_META_COLORS[currentTheme] || THEME_META_COLORS.green
      );
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, currentTheme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function cycleTheme() {
    const idx = THEMES.indexOf(currentTheme);
    const nextTheme = THEMES[(idx + 1) % THEMES.length];
    applyTheme(nextTheme);
  }

  function loadLocalEntries() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveLocalEntries(nextEntries) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEntries));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  function loadLocalResetAt() {
    try {
      return localStorage.getItem(RESET_AT_KEY) || null;
    } catch {
      return null;
    }
  }

  function saveLocalResetAt(value) {
    try {
      if (value) {
        localStorage.setItem(RESET_AT_KEY, value);
      } else {
        localStorage.removeItem(RESET_AT_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function parseServerPayload(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    if (
      "entries" in payload &&
      payload.entries &&
      typeof payload.entries === "object" &&
      !Array.isArray(payload.entries)
    ) {
      return {
        entries: payload.entries,
        resetAt:
          typeof payload.resetAt === "string" ? payload.resetAt : null,
      };
    }
    return { entries: payload, resetAt: null };
  }

  function startLiveSync() {
    if (syncIntervalId !== null) return;
    syncIntervalId = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncFromServer(false);
      }
    }, SYNC_INTERVAL_MS);
  }

  async function syncFromServer(animate = false) {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const res = await fetch("/api/entries", { cache: "no-store" });
      if (!res.ok) return;
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return;
      const parsed = parseServerPayload(await res.json());
      if (!parsed) return;

      hasRemoteBackend = true;
      startLiveSync();

      const { entries: serverEntries, resetAt: serverResetAt } = parsed;
      const boardWasReset =
        isInitialSyncDone &&
        Boolean(serverResetAt) &&
        serverResetAt !== lastResetAt;

      let nextEntries;
      if (!isInitialSyncDone || boardWasReset) {
        nextEntries = serverEntries;
      } else {
        // Never unpick an already-picked ball unless the logo refresh button triggered a reset
        nextEntries = { ...entries, ...serverEntries };
      }

      isInitialSyncDone = true;
      if (serverResetAt) {
        lastResetAt = serverResetAt;
        saveLocalResetAt(lastResetAt);
      }

      const changed =
        JSON.stringify(nextEntries) !== JSON.stringify(entries);
      entries = nextEntries;
      saveLocalEntries(entries);

      if (boardWasReset) {
        if (!modalBackdrop.classList.contains("hidden")) {
          closeModal();
        }
        renderBoard(true);
        showToast("Board refreshed — all 45 numbers are free.");
      } else if (changed) {
        renderBoard(animate);
        if (
          selectedNumber !== null &&
          entries[String(selectedNumber)] &&
          !stepClaimEl.classList.contains("hidden")
        ) {
          const takenNum = selectedNumber;
          closeModal();
          showToast(
            `Sorry, number ${takenNum} was just taken. Please pick another.`
          );
        }
      }
    } catch {
      // Fall back silently to localStorage when served statically
    } finally {
      isSyncing = false;
    }
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3500);
  }

  function updateProgress() {
    const soldCount = Object.keys(entries).length;
    const remainingCount = Math.max(0, TOTAL_NUMBERS - soldCount);
    const pct = Math.round((soldCount / TOTAL_NUMBERS) * 100);

    soldCountEl.textContent = `${soldCount} of ${TOTAL_NUMBERS} sold`;
    remainingCountEl.textContent =
      soldCount >= TOTAL_NUMBERS
        ? "All sold – draw is on!"
        : `${remainingCount} left`;

    progressBarEl.setAttribute("aria-valuenow", String(soldCount));
    progressFillEl.style.width = `${pct}%`;
  }

  function getEntryDisplayName(entry) {
    return entry?.name || entry?.firstName || "";
  }

  function updateBallCell(num, animate = false) {
    const entry = entries[String(num)];
    const displayName = getEntryDisplayName(entry);
    let record = ballCells.get(num);

    if (!record) {
      const cell = document.createElement("div");
      cell.className = "ball-cell";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = String(num);
      btn.dataset.ballNumber = String(num);
      btn.addEventListener("click", () => openClaimModal(num));

      const caption = document.createElement("span");
      caption.className = "ball-caption";

      cell.appendChild(btn);
      cell.appendChild(caption);
      ballGrid.appendChild(cell);

      record = { cell, btn, caption, stateKey: null };
      ballCells.set(num, record);
    }

    const { btn, caption } = record;
    if (animate) {
      btn.style.animation = "";
      btn.style.animationDelay = `${(num - 1) * 12}ms`;
    } else if (record.stateKey === null) {
      btn.style.animation = "none";
    }

    const nextStateKey = entry ? `taken:${displayName}` : "free";
    if (record.stateKey === nextStateKey && !animate) {
      return;
    }
    record.stateKey = nextStateKey;

    if (entry) {
      btn.className = "ball-btn ball-btn--taken";
      btn.disabled = true;
      btn.setAttribute(
        "aria-label",
        `Number ${num}, taken by ${displayName}`
      );
      caption.className = "ball-caption";
      caption.removeAttribute("aria-hidden");
      caption.textContent = displayName;
    } else {
      btn.className = "ball-btn lotto-ball-picked";
      btn.disabled = false;
      btn.setAttribute("aria-label", `Pick number ${num}`);
      caption.className = "ball-caption ball-caption--empty";
      caption.textContent = "free";
      caption.setAttribute("aria-hidden", "true");
    }
  }

  function renderBoard(animate = false) {
    if (animate) {
      ballGrid.innerHTML = "";
      ballCells.clear();
    }

    for (let num = 1; num <= TOTAL_NUMBERS; num++) {
      updateBallCell(num, animate);
    }

    updateProgress();
  }

  function clearErrors() {
    errorNameEl.textContent = "";
    errorMobileEl.textContent = "";
    entryNameInput.removeAttribute("aria-invalid");
    entryMobileInput.removeAttribute("aria-invalid");
  }

  function setSubmitting(busy) {
    isSubmitting = busy;
    claimSubmitBtn.disabled = busy;
    claimSubmitBtn.setAttribute("aria-busy", busy ? "true" : "false");
    if (selectedNumber !== null) {
      claimBtnText.textContent = busy
        ? `Claiming number ${selectedNumber}...`
        : `Claim number ${selectedNumber}`;
    }
  }

  function openClaimModal(num) {
    if (entries[String(num)]) {
      showToast(`Sorry, number ${num} was just taken. Please pick another.`);
      return;
    }

    selectedNumber = num;
    clearErrors();
    claimForm.reset();
    setSubmitting(false);

    claimBallBadge.textContent = String(num);
    modalTitle.textContent = `Claim number ${num}`;
    claimBtnText.textContent = `Claim number ${num}`;

    stepPaymentEl.classList.add("hidden");
    stepClaimEl.classList.remove("hidden");
    modalBackdrop.classList.remove("hidden");

    setTimeout(() => {
      entryNameInput.focus();
    }, 50);
  }

  function closeModal() {
    modalBackdrop.classList.add("hidden");
    selectedNumber = null;
    setSubmitting(false);
  }

  function validateForm() {
    clearErrors();
    const rawName = entryNameInput.value.trim().replace(/\s+/g, " ");
    const rawMobile = entryMobileInput.value.trim();
    const digitCount = rawMobile.replace(/\D/g, "").length;
    let valid = true;

    if (rawName.length < 2) {
      errorNameEl.textContent = "Please enter your name";
      entryNameInput.setAttribute("aria-invalid", "true");
      valid = false;
    } else if (rawName.length > 60) {
      errorNameEl.textContent = "Name must be 60 characters or fewer";
      entryNameInput.setAttribute("aria-invalid", "true");
      valid = false;
    }

    if (
      !/^\+?[0-9 \-]{7,20}$/.test(rawMobile) ||
      digitCount < 7 ||
      digitCount > 15
    ) {
      errorMobileEl.textContent =
        "Enter a valid mobile number, e.g. 087 123 4567";
      entryMobileInput.setAttribute("aria-invalid", "true");
      valid = false;
    }

    return valid ? { name: rawName, mobile: rawMobile } : null;
  }

  entryNameInput.addEventListener("input", () => {
    if (errorNameEl.textContent) {
      errorNameEl.textContent = "";
      entryNameInput.removeAttribute("aria-invalid");
    }
  });

  entryMobileInput.addEventListener("input", () => {
    if (errorMobileEl.textContent) {
      errorMobileEl.textContent = "";
      entryMobileInput.removeAttribute("aria-invalid");
    }
  });

  claimForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (selectedNumber === null || isSubmitting) return;

    const validated = validateForm();
    if (!validated) return;

    const numberToClaim = selectedNumber;
    const key = String(numberToClaim);

    if (entries[key]) {
      showToast(
        `Sorry, number ${numberToClaim} was just taken. Please pick another.`
      );
      closeModal();
      renderBoard(false);
      return;
    }

    setSubmitting(true);

    let fullName = validated.name;
    let firstName = validated.name.split(" ")[0];
    let claimedAt = new Date().toISOString();

    try {
      const res = await fetch("/api/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          number: numberToClaim,
          name: validated.name,
          mobile: validated.mobile,
        }),
      });

      if (res.status === 409) {
        showToast(
          `Sorry, number ${numberToClaim} was just taken. Please pick another.`
        );
        closeModal();
        await syncFromServer(false);
        return;
      }

      if (res.ok) {
        hasRemoteBackend = true;
        startLiveSync();
        const data = await res.json();
        fullName = data.name || fullName;
        firstName = data.firstName || firstName;
        claimedAt = data.claimedAt || claimedAt;
      } else if (res.status === 400) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Please check your details and try again.");
        setSubmitting(false);
        return;
      } else if (res.status === 404 || res.status === 503) {
        // Static mode or unconfigured store fallback
        if (hasRemoteBackend) {
          showToast("Could not lock in your number right now. Please try again.");
          setSubmitting(false);
          return;
        }
      } else if (res.status >= 500) {
        showToast("Could not lock in your number right now. Please try again.");
        setSubmitting(false);
        return;
      }
    } catch {
      // Static mode fallback when /api/claim is unavailable
    }

    entries[key] = {
      name: fullName,
      firstName,
      claimedAt,
    };
    saveLocalEntries(entries);
    renderBoard(false);
    setSubmitting(false);

    paymentHeading.textContent = `Number ${numberToClaim} is yours, ${fullName}!`;
    paymentBallBadge.textContent = String(numberToClaim);
    stepClaimEl.classList.add("hidden");
    stepPaymentEl.classList.remove("hidden");
  });

  modalCloseBtn.addEventListener("click", closeModal);
  backToBoardBtn.addEventListener("click", closeModal);

  modalBackdrop.addEventListener("click", (event) => {
    if (event.target === modalBackdrop) {
      closeModal();
    }
  });

  function openRefreshModal() {
    refreshModalBackdrop.classList.remove("hidden");
  }

  function closeRefreshModal() {
    refreshModalBackdrop.classList.add("hidden");
  }

  async function resetBoard() {
    confirmRefreshBtn.disabled = true;
    let nextResetAt = new Date().toISOString();
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (res.status >= 500 && res.status !== 503) {
        confirmRefreshBtn.disabled = false;
        showToast("Could not refresh board right now. Please try again.");
        return;
      }
      if (hasRemoteBackend && res.status === 503) {
        confirmRefreshBtn.disabled = false;
        showToast("Could not refresh board right now. Please try again.");
        return;
      }
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.resetAt) {
          nextResetAt = data.resetAt;
        }
      }
    } catch {
      // Static mode fallback
    }

    entries = {};
    lastResetAt = nextResetAt;
    saveLocalResetAt(lastResetAt);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments
    }

    confirmRefreshBtn.disabled = false;
    renderBoard(true);
    closeRefreshModal();
    showToast("Board refreshed — all 45 numbers are free.");
  }

  refreshBoardBtn.addEventListener("click", openRefreshModal);
  refreshModalCloseBtn.addEventListener("click", closeRefreshModal);
  cancelRefreshBtn.addEventListener("click", closeRefreshModal);
  confirmRefreshBtn.addEventListener("click", resetBoard);

  refreshModalBackdrop.addEventListener("click", (event) => {
    if (event.target === refreshModalBackdrop) {
      closeRefreshModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!modalBackdrop.classList.contains("hidden")) {
      closeModal();
    } else if (!refreshModalBackdrop.classList.contains("hidden")) {
      closeRefreshModal();
    }
  });

  function isInteractiveTarget(target) {
    return Boolean(
      target &&
        typeof target.closest === "function" &&
        target.closest(
          "button, a, input, textarea, select, label, [role='dialog']"
        )
    );
  }

  let lastTouchStart = null;
  let lastTap = null;
  let lastThemeCycleAt = 0;

  document.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length !== 1) {
        lastTouchStart = null;
        return;
      }
      const t = event.touches[0];
      lastTouchStart = { x: t.clientX, y: t.clientY };
    },
    { passive: true }
  );

  document.addEventListener(
    "touchend",
    (event) => {
      if (event.changedTouches.length !== 1 || !lastTouchStart) return;
      if (isInteractiveTarget(event.target)) {
        lastTap = null;
        return;
      }
      const t = event.changedTouches[0];
      const moved = Math.hypot(
        t.clientX - lastTouchStart.x,
        t.clientY - lastTouchStart.y
      );
      lastTouchStart = null;
      if (moved > 15) {
        lastTap = null;
        return;
      }

      const now = Date.now();
      if (lastTap && now - lastTap.time <= 320) {
        const dist = Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y);
        if (dist <= 48) {
          lastTap = null;
          lastThemeCycleAt = now;
          cycleTheme();
          return;
        }
      }
      lastTap = { time: now, x: t.clientX, y: t.clientY };
    },
    { passive: true }
  );

  document.addEventListener("dblclick", (event) => {
    if (isInteractiveTarget(event.target)) return;
    const now = Date.now();
    if (now - lastThemeCycleAt <= 350) return;
    lastThemeCycleAt = now;
    cycleTheme();
  });

  ballGrid.addEventListener("keydown", (event) => {
    const key = event.key;
    if (
      key !== "ArrowLeft" &&
      key !== "ArrowRight" &&
      key !== "ArrowUp" &&
      key !== "ArrowDown"
    ) {
      return;
    }
    const target = event.target;
    const currentNum = Number(target?.dataset?.ballNumber);
    if (!Number.isInteger(currentNum)) return;

    const cols = window.innerWidth >= 640 ? 9 : 5;
    let step = 0;
    if (key === "ArrowRight") step = 1;
    else if (key === "ArrowLeft") step = -1;
    else if (key === "ArrowDown") step = cols;
    else if (key === "ArrowUp") step = -cols;

    let nextNum = currentNum + step;
    while (nextNum >= 1 && nextNum <= TOTAL_NUMBERS) {
      const nextBtn = ballCells.get(nextNum)?.btn;
      if (nextBtn && !nextBtn.disabled) {
        event.preventDefault();
        nextBtn.focus();
        return;
      }
      nextNum += step;
    }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      entries = loadLocalEntries();
      renderBoard(false);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && hasRemoteBackend) {
      syncFromServer(false);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      entries = loadLocalEntries();
      renderBoard(false);
    } else if (event.key === RESET_AT_KEY) {
      lastResetAt = loadLocalResetAt();
    } else if (event.key === THEME_STORAGE_KEY) {
      applyTheme(loadTheme());
    }
  });

  applyTheme(currentTheme);
  renderBoard(true);
  syncFromServer(false);
})();
