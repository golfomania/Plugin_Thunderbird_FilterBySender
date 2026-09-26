// Sender Statistics JavaScript for Filter by sender extension

const PAGE_SIZE = 50;
const PREVIEW_LIMIT = 10;
const AUTO_REFRESH_INTERVAL_MS = 30000;
const UPDATE_STATS_DEBOUNCE_MS = 1000;

let senderStats = [];
let statsTotals = { total: 0, totalEmails: 0, inboxCount: 0 };
const rowsByEmail = new Map(); // email -> { sender, row, accordionRow, accordionContent, deleteBtn, accordionBtn }

let isLoading = false;
let pendingDelete = null; // { email, name, count }
let openAccordion = null; // email of the currently open accordion, or null
let skipConfirmation = false; // "don't ask again" for this session
let lastUpdateTime = null;

let autoRefreshTimer = null;
let updateStatsDebounceTimer = null;

// Register the background message listener synchronously at top level.
browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") {
    return undefined;
  }

  if (message.action === "pingStatsTab") {
    return browser.tabs.getCurrent().then((tab) => ({ tabId: tab.id }));
  }

  if (message.action === "updateStats") {
    scheduleDebouncedRefresh();
    return undefined;
  }

  return undefined;
});

document.addEventListener("DOMContentLoaded", init);

function init() {
  document.getElementById("refresh-btn").addEventListener("click", () => {
    refreshStats();
  });
  document
    .getElementById("load-more-btn")
    .addEventListener("click", loadMoreSenders);
  document
    .getElementById("cancel-delete-btn")
    .addEventListener("click", cancelDelete);
  document
    .getElementById("confirm-delete-btn")
    .addEventListener("click", confirmDelete);
  document
    .getElementById("error-banner-close")
    .addEventListener("click", hideError);

  document.addEventListener("keydown", (e) => {
    if (!isDialogOpen()) return;
    if (e.key === "Enter") {
      e.preventDefault();
      confirmDelete();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelDelete();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopAutoRefresh();
    } else {
      startAutoRefresh();
    }
  });

  startAutoRefresh();
  loadInitialStats();
}

// --- background messaging ---

async function sendMessage(action, params = {}) {
  const response = await browser.runtime.sendMessage({ action, ...params });
  if (!response || !response.success) {
    throw new Error((response && response.error) || "Unknown error");
  }
  return response;
}

// --- data loading ---

async function loadInitialStats() {
  await fetchAndRender({
    offset: 0,
    limit: PAGE_SIZE,
    append: false,
    loadingLabel: "Loading",
  });
}

async function loadMoreSenders() {
  if (isLoading) return;
  const loadMoreBtn = document.getElementById("load-more-btn");
  loadMoreBtn.disabled = true;
  loadMoreBtn.textContent = "Loading…";
  await fetchAndRender({
    offset: senderStats.length,
    limit: PAGE_SIZE,
    append: true,
    loadingLabel: "Loading",
  });
}

async function refreshStats() {
  if (isLoading || isDialogOpen()) return;
  const limit = Math.max(PAGE_SIZE, senderStats.length);
  await fetchAndRender({
    offset: 0,
    limit,
    append: false,
    loadingLabel: "Refreshing",
  });
}

async function fetchAndRender({ offset, limit, append, loadingLabel }) {
  if (isLoading) return;
  isLoading = true;
  setControlsDisabled(true);
  updateStatsText(`${loadingLabel}…`);

  try {
    const response = await sendMessage("getSenderStats", { offset, limit });

    senderStats = append
      ? senderStats.concat(response.senders)
      : response.senders;
    statsTotals = {
      total: response.total,
      totalEmails: response.totalEmails,
      inboxCount: response.inboxCount,
    };
    lastUpdateTime = new Date();

    renderTable();
    updateLoadMoreButton();
    await restoreOpenAccordion();
    updateStatsText(buildSummaryText());
  } catch (error) {
    console.error("Failed to load sender statistics:", error);
    showError("Failed to load sender statistics: " + error.message);
    updateStatsText(buildSummaryText());
  } finally {
    isLoading = false;
    setControlsDisabled(false);
  }
}

// --- rendering ---

function renderTable() {
  const tbody = document.getElementById("table-body");
  rowsByEmail.clear();
  tbody.replaceChildren();

  if (senderStats.length === 0) {
    tbody.append(createMessageRow("No senders found"));
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const sender of senderStats) {
    const elements = createSenderRowElements(sender);
    fragment.append(elements.row, elements.accordionRow);
    rowsByEmail.set(sender.email, { sender, ...elements });
  }
  tbody.append(fragment);
}

function createSenderRowElements(sender) {
  const rowTemplate = document.getElementById("sender-row-template");
  const rowFragment = rowTemplate.content.cloneNode(true);
  const row = rowFragment.querySelector(".row-clickable");
  const nameEl = row.querySelector(".sender-name");
  const emailEl = row.querySelector(".sender-email");
  const countEl = row.querySelector(".count-badge");
  const deleteBtn = row.querySelector(".delete-btn");
  const accordionBtn = row.querySelector(".accordion-btn");

  nameEl.textContent = sender.name || "Unknown";
  emailEl.textContent = sender.email;
  countEl.textContent = String(sender.count);

  const accordionTemplate = document.getElementById("accordion-row-template");
  const accordionFragment = accordionTemplate.content.cloneNode(true);
  const accordionRow = accordionFragment.querySelector(".accordion-row");
  const accordionContent = accordionRow.querySelector(".accordion-content");

  row.addEventListener("click", () => {
    filterBySender(sender.email);
  });

  deleteBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const entry = rowsByEmail.get(sender.email);
    deleteAllEmails(entry ? entry.sender : sender);
  });

  accordionBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleAccordion(sender.email);
  });

  return { row, accordionRow, accordionContent, deleteBtn, accordionBtn };
}

function createMessageRow(text) {
  const template = document.getElementById("message-row-template");
  const fragment = template.content.cloneNode(true);
  fragment.querySelector("td").textContent = text;
  return fragment;
}

function updateLoadMoreButton() {
  const container = document.getElementById("load-more-container");
  const btn = document.getElementById("load-more-btn");
  const remaining = statsTotals.total - senderStats.length;

  if (remaining > 0) {
    const loadCount = Math.min(remaining, PAGE_SIZE);
    btn.textContent = `Load ${loadCount} more`;
    btn.disabled = false;
    container.classList.remove("hidden");
  } else {
    container.classList.add("hidden");
  }
}

function buildSummaryText() {
  const emailsFormatted = statsTotals.totalEmails.toLocaleString();
  const inboxLabel = statsTotals.inboxCount === 1 ? "inbox" : "inboxes";
  return `Showing ${senderStats.length} of ${statsTotals.total} senders • ${emailsFormatted} emails in ${statsTotals.inboxCount} ${inboxLabel}`;
}

function updateStatsText(text) {
  let displayText = text;
  if (lastUpdateTime) {
    const timeString = lastUpdateTime.toLocaleTimeString("en-GB", {
      hour12: false,
    });
    displayText += ` • Last updated: ${timeString}`;
  }
  document.getElementById("stats-text").textContent = displayText;
}

function setControlsDisabled(disabled) {
  document.getElementById("refresh-btn").disabled = disabled;
}

// --- accordion (email previews) ---

async function toggleAccordion(email) {
  if (openAccordion === email) {
    closeAccordion();
    return;
  }
  if (openAccordion) {
    closeAccordion();
  }
  await openAccordionForEmail(email);
}

function closeAccordion() {
  if (!openAccordion) return;
  const entry = rowsByEmail.get(openAccordion);
  if (entry) {
    entry.accordionRow.style.display = "none";
  }
  openAccordion = null;
}

async function openAccordionForEmail(email) {
  const entry = rowsByEmail.get(email);
  if (!entry) return;

  openAccordion = email;
  entry.accordionRow.style.display = "table-row";
  setAccordionMessage(entry.accordionContent, "Loading email previews…");

  try {
    const response = await sendMessage("getEmailPreviews", {
      email,
      limit: PREVIEW_LIMIT,
    });
    const currentEntry = rowsByEmail.get(email);
    if (openAccordion === email && currentEntry) {
      renderEmailPreviews(currentEntry.accordionContent, response.previews);
    }
  } catch (error) {
    console.error("Failed to load email previews:", error);
    const currentEntry = rowsByEmail.get(email);
    if (openAccordion === email && currentEntry) {
      setAccordionMessage(currentEntry.accordionContent, "Error loading previews");
    }
  }
}

async function restoreOpenAccordion() {
  if (!openAccordion) return;
  const email = openAccordion;
  if (!rowsByEmail.has(email)) {
    openAccordion = null;
    return;
  }
  openAccordion = null;
  await openAccordionForEmail(email);
}

function setAccordionMessage(container, text) {
  const template = document.getElementById("message-template");
  const fragment = template.content.cloneNode(true);
  fragment.querySelector(".loading").textContent = text;
  container.replaceChildren(fragment);
}

function renderEmailPreviews(container, previews) {
  if (!previews || previews.length === 0) {
    setAccordionMessage(container, "No emails found");
    return;
  }

  const template = document.getElementById("preview-item-template");
  const fragment = document.createDocumentFragment();

  for (const preview of previews) {
    const item = template.content.cloneNode(true);
    const subjectEl = item.querySelector(".email-subject");
    const previewTextEl = item.querySelector(".email-preview-text");
    const dateEl = item.querySelector(".email-date");

    subjectEl.textContent = preview.subject || "(no subject)";
    if (!preview.read) {
      subjectEl.style.fontWeight = "700";
    }
    previewTextEl.textContent = preview.previewText || "";
    dateEl.textContent = new Date(preview.date).toLocaleString();

    fragment.append(item);
  }

  container.replaceChildren(fragment);
}

// --- filter by sender ---

async function filterBySender(email) {
  try {
    await sendMessage("filterBySenderFromStats", { email });
  } catch (error) {
    console.error("Failed to filter by sender:", error);
    showError("Failed to filter by sender: " + error.message);
  }
}

// --- delete all emails from sender ---

function deleteAllEmails(sender) {
  pendingDelete = sender;

  if (skipConfirmation) {
    confirmDelete();
    return;
  }

  showDeleteDialog(sender);
}

function showDeleteDialog(sender) {
  const name = sender.name || "Unknown";
  document.getElementById(
    "confirm-text"
  ).textContent = `Move all ${sender.count} emails from "${name}" (${sender.email}) to Trash?`;
  document.getElementById("dont-show-again-checkbox").checked = false;
  document.getElementById("confirm-dialog").classList.remove("hidden");
}

function isDialogOpen() {
  return !document
    .getElementById("confirm-dialog")
    .classList.contains("hidden");
}

function cancelDelete() {
  document.getElementById("confirm-dialog").classList.add("hidden");
  pendingDelete = null;
}

async function confirmDelete() {
  if (!pendingDelete) return;

  const { email, name } = pendingDelete;
  const displayName = name || "Unknown";

  if (document.getElementById("dont-show-again-checkbox").checked) {
    skipConfirmation = true;
  }

  document.getElementById("confirm-dialog").classList.add("hidden");
  setDeleteButtonsDisabled(true);
  updateStatsText(`Moving emails from ${displayName} to Trash…`);

  try {
    const response = await sendMessage("deleteAllEmailsFromSender", { email });
    await refreshStats();
    updateStatsText(
      `Moved ${response.deletedCount} emails from ${displayName} to Trash`
    );
  } catch (error) {
    console.error("Failed to delete emails:", error);
    showError("Failed to delete emails: " + error.message);
    updateStatsText(buildSummaryText());
  } finally {
    setDeleteButtonsDisabled(false);
    pendingDelete = null;
  }
}

function setDeleteButtonsDisabled(disabled) {
  for (const entry of rowsByEmail.values()) {
    entry.deleteBtn.disabled = disabled;
  }
}

// --- error banner ---

function showError(message) {
  document.getElementById("error-banner-text").textContent = message;
  document.getElementById("error-banner").classList.remove("hidden");
}

function hideError() {
  document.getElementById("error-banner").classList.add("hidden");
}

// --- auto refresh ---

function startAutoRefresh() {
  if (autoRefreshTimer) return;
  autoRefreshTimer = setInterval(() => {
    refreshStats();
  }, AUTO_REFRESH_INTERVAL_MS);
}

function stopAutoRefresh() {
  if (autoRefreshTimer) {
    clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
}

function scheduleDebouncedRefresh() {
  if (updateStatsDebounceTimer) {
    clearTimeout(updateStatsDebounceTimer);
  }
  updateStatsDebounceTimer = setTimeout(() => {
    updateStatsDebounceTimer = null;
    refreshStats();
  }, UPDATE_STATS_DEBOUNCE_MS);
}
