// Background script (Manifest V3 event page) for the "Filter by sender" extension.
//
// Requires Thunderbird 128 or newer.

const MENU_FILTER_BY_SENDER = "filter-by-sender";
const MENU_OPEN_SENDER_STATS = "open-sender-stats";
const STATS_PAGE_URL = browser.runtime.getURL("sender-stats.html");

// Sender statistics are cached briefly so that a page load followed by
// "Load more" or an automatic refresh does not rescan every inbox again.
const STATS_CACHE_TTL_MS = 10 * 1000;
let statsCache = null;

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

// In Manifest V3 menu entries survive the termination of the background page
// and even extension restarts. Re-creating an existing entry raises an error,
// which this helper swallows so that it can be called unconditionally.
function createMenuEntry(properties) {
  return new Promise((resolve) => {
    browser.menus.create(properties, () => {
      const error = browser.runtime.lastError;
      if (error && !error.message.includes("already exists")) {
        console.error("Filter by sender: could not create menu entry", error);
      }
      resolve();
    });
  });
}

createMenuEntry({
  id: MENU_FILTER_BY_SENDER,
  title: "Find all emails from this sender",
  contexts: ["message_list"],
});

createMenuEntry({
  id: MENU_OPEN_SENDER_STATS,
  title: "Open sender statistics table",
  contexts: ["message_list"],
});

browser.menus.onClicked.addListener(async (info) => {
  try {
    if (info.menuItemId === MENU_FILTER_BY_SENDER) {
      const message = info.selectedMessages?.messages?.[0];
      if (message) {
        await filterBySender(message.author);
      }
    } else if (info.menuItemId === MENU_OPEN_SENDER_STATS) {
      await openStatsTab();
    }
  } catch (error) {
    console.error("Filter by sender: menu action failed", error);
  }
});

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

browser.commands.onCommand.addListener(async (command, tab) => {
  try {
    if (command === "filter-by-sender") {
      const message = await getActiveMessage(tab);
      if (message) {
        await filterBySender(message.author);
      }
    } else if (command === "sender-stats") {
      await openStatsTab();
    }
  } catch (error) {
    console.error(`Filter by sender: command "${command}" failed`, error);
  }
});

// Returns the message the user is currently working with: the selection in a
// mail tab, or the message shown in a message tab / window.
async function getActiveMessage(tab) {
  const tabId = tab?.id;

  try {
    const selected = await browser.mailTabs.getSelectedMessages(tabId);
    if (selected?.messages?.length) {
      return selected.messages[0];
    }
  } catch {
    // Not a mail tab.
  }

  try {
    const displayed = await browser.messageDisplay.getDisplayedMessages(tabId);
    if (displayed?.messages?.length) {
      return displayed.messages[0];
    }
  } catch {
    // No message displayed.
  }

  return null;
}

// ---------------------------------------------------------------------------
// Quick filter
// ---------------------------------------------------------------------------

async function filterBySender(author) {
  const { email } = parseAuthor(author);
  if (!email) {
    throw new Error(`Could not extract an email address from "${author}"`);
  }
  await applyQuickFilter(email);
}

// Activates the most suitable mail tab and applies the quick filter there.
async function applyQuickFilter(email) {
  if (typeof email !== "string" || !email.trim()) {
    throw new Error("No sender email address given");
  }

  const candidates = [
    { active: true, currentWindow: true },
    { currentWindow: true },
    {},
  ];

  let mailTab = null;
  for (const queryInfo of candidates) {
    const tabs = await browser.mailTabs.query(queryInfo);
    if (tabs.length) {
      mailTab = tabs[0];
      break;
    }
  }

  if (!mailTab) {
    throw new Error("No mail tab found to apply the quick filter to");
  }

  await browser.tabs.update(mailTab.tabId, { active: true });
  try {
    await browser.windows.update(mailTab.windowId, { focused: true });
  } catch {
    // Focusing the window is best effort only.
  }

  await browser.mailTabs.setQuickFilter(mailTab.tabId, {
    show: true,
    text: { text: email, author: true },
  });
}

// ---------------------------------------------------------------------------
// Sender statistics tab
// ---------------------------------------------------------------------------

async function openStatsTab() {
  // If the statistics page is already open, focus it instead of opening a
  // second copy. The page answers the ping with its tab id.
  try {
    const reply = await browser.runtime.sendMessage({ action: "pingStatsTab" });
    if (reply?.tabId !== undefined) {
      await browser.tabs.update(reply.tabId, { active: true });
      return;
    }
  } catch {
    // No stats page is listening.
  }

  await browser.tabs.create({ url: STATS_PAGE_URL, active: true });
}

// ---------------------------------------------------------------------------
// Messages from the statistics page
// ---------------------------------------------------------------------------

browser.runtime.onMessage.addListener((message) => {
  switch (message?.action) {
    case "getSenderStats":
      return respond(() => getSenderStatistics(message.offset, message.limit));
    case "filterBySenderFromStats":
      return respond(() => applyQuickFilter(message.email));
    case "deleteAllEmailsFromSender":
      return respond(async () => ({
        deletedCount: await deleteAllEmailsFromSender(message.email),
      }));
    case "getEmailPreviews":
      return respond(() => getEmailPreviews(message.email, message.limit));
    default:
      // Not for us (e.g. "pingStatsTab" is answered by the page itself).
      return undefined;
  }
});

async function respond(handler) {
  try {
    const result = await handler();
    return { success: true, ...(result || {}) };
  } catch (error) {
    console.error("Filter by sender: request failed", error);
    return { success: false, error: error?.message || String(error) };
  }
}

// ---------------------------------------------------------------------------
// Change notifications for the statistics page
// ---------------------------------------------------------------------------

let notifyTimer = null;

function notifyStatsPage() {
  statsCache = null;
  if (notifyTimer) {
    clearTimeout(notifyTimer);
  }
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    browser.runtime.sendMessage({ action: "updateStats" }).catch(() => {
      // No stats page open.
    });
  }, 1000);
}

browser.messages.onNewMailReceived.addListener(notifyStatsPage);
browser.messages.onDeleted.addListener(notifyStatsPage);
browser.messages.onMoved.addListener(notifyStatsPage);
browser.messages.onCopied.addListener(notifyStatsPage);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Splits an author header such as `"Jane Doe" <jane@example.com>` into a
// display name and a lower-cased email address.
function parseAuthor(author) {
  if (!author) {
    return { name: null, email: null };
  }

  const match = author.match(/^\s*("?)(.*?)\1\s*<([^>]+)>\s*$/);
  if (match) {
    const name = match[2].trim();
    return {
      name: name || null,
      email: match[3].trim().toLowerCase(),
    };
  }

  return { name: null, email: author.trim().toLowerCase() };
}

// All real inbox folders (unified and virtual folders are excluded so that
// no message is counted twice).
async function getInboxFolders() {
  const folders = await browser.folders.query({ specialUse: ["inbox"] });
  return folders.filter((folder) => !folder.isVirtual && !folder.isUnified);
}

// Iterates over every message of a paginated MessageList.
async function* iterateMessages(firstPage) {
  let page = await firstPage;
  yield* page.messages;
  while (page.id) {
    page = await browser.messages.continueList(page.id);
    yield* page.messages;
  }
}

// Every inbox message from the given sender across all accounts.
async function queryMessagesFromSender(email) {
  if (typeof email !== "string" || !email.trim()) {
    throw new Error("No sender email address given");
  }

  const folders = await getInboxFolders();
  if (!folders.length) {
    return [];
  }

  const messages = [];
  for await (const message of iterateMessages(
    browser.messages.query({
      author: email,
      folderId: folders.map((folder) => folder.id),
    })
  )) {
    messages.push(message);
  }
  return messages;
}

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

async function scanInboxes() {
  const folders = await getInboxFolders();
  const senderMap = new Map();
  let totalEmails = 0;

  for (const folder of folders) {
    for await (const message of iterateMessages(
      browser.messages.list(folder.id)
    )) {
      const { name, email } = parseAuthor(message.author);
      if (!email) {
        continue;
      }
      totalEmails++;

      const entry = senderMap.get(email);
      if (entry) {
        entry.count++;
        if (!entry.name && name) {
          entry.name = name;
        }
      } else {
        senderMap.set(email, { email, name, count: 1 });
      }
    }
  }

  const senders = Array.from(senderMap.values()).sort(
    (a, b) => b.count - a.count || a.email.localeCompare(b.email)
  );

  return { senders, totalEmails, inboxCount: folders.length };
}

async function getSenderStatistics(offset = 0, limit = 50) {
  if (!statsCache || Date.now() - statsCache.time > STATS_CACHE_TTL_MS) {
    statsCache = { time: Date.now(), data: await scanInboxes() };
  }

  const { senders, totalEmails, inboxCount } = statsCache.data;
  return {
    senders: senders.slice(offset, offset + limit),
    total: senders.length,
    totalEmails,
    inboxCount,
    offset,
    limit,
  };
}

// ---------------------------------------------------------------------------
// Delete
// ---------------------------------------------------------------------------

const DELETE_BATCH_SIZE = 500;

async function deleteAllEmailsFromSender(email) {
  const messages = await queryMessagesFromSender(email);
  const ids = messages.map((message) => message.id);

  for (let i = 0; i < ids.length; i += DELETE_BATCH_SIZE) {
    await browser.messages.delete(ids.slice(i, i + DELETE_BATCH_SIZE));
  }

  statsCache = null;
  return ids.length;
}

// ---------------------------------------------------------------------------
// Previews
// ---------------------------------------------------------------------------

const PREVIEW_TEXT_LENGTH = 200;

async function getEmailPreviews(email, limit = 10) {
  const messages = await queryMessagesFromSender(email);
  messages.sort((a, b) => new Date(b.date) - new Date(a.date));

  const previews = await Promise.all(
    messages.slice(0, limit).map(async (message) => ({
      id: message.id,
      subject: message.subject || "(No subject)",
      previewText: await getPreviewText(message.id),
      date: new Date(message.date).getTime(),
      read: message.read,
    }))
  );

  return { previews };
}

async function getPreviewText(messageId) {
  try {
    const parts = await browser.messages.listInlineTextParts(messageId);
    const part =
      parts.find((p) => p.contentType === "text/plain") ||
      parts.find((p) => p.contentType === "text/html") ||
      parts[0];
    if (!part) {
      return "";
    }

    let text = part.content;
    if (part.contentType === "text/html") {
      text = await htmlToPlainText(text);
    }

    text = text.replace(/\s+/g, " ").trim();
    return text.length > PREVIEW_TEXT_LENGTH
      ? `${text.slice(0, PREVIEW_TEXT_LENGTH)}…`
      : text;
  } catch (error) {
    console.error("Filter by sender: could not read message body", error);
    return "";
  }
}

async function htmlToPlainText(html) {
  // messengerUtilities.convertToPlainText exists since Thunderbird 137.
  if (browser.messengerUtilities?.convertToPlainText) {
    try {
      return await browser.messengerUtilities.convertToPlainText(html);
    } catch {
      // Fall through to the simple conversion below.
    }
  }
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}
