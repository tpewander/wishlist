const shareListBtn = document.getElementById('share-list-btn');
const editorBarEl = document.getElementById('inline-editor-bar');
const toggleEditBtn = document.getElementById('toggle-edit-btn');
const editActionsEl = document.getElementById('edit-actions');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const saveHtmlBtn = document.getElementById('save-html-btn');
const toastEl = document.getElementById('toast');
const toastMsgEl = document.getElementById('toast-message');

// Show inline editor only on local preview (hide on GitHub Pages / public hosting)
const isLocalPreview =
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname === 'localhost' ||
  window.location.protocol === 'file:';
if (editorBarEl && !isLocalPreview) {
  editorBarEl.hidden = true;
}

let isEditing = false;
let toastTimer = null;

function showToast(msg) {
  toastMsgEl.textContent = msg;
  toastEl.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function getEditableTextNodes() {
  return Array.from(document.querySelectorAll('[data-editable]'));
}

function getEditableLinks() {
  return Array.from(document.querySelectorAll('[data-editable-link]'));
}

function setEditMode(enabled) {
  isEditing = enabled;
  document.body.classList.toggle('is-editing', enabled);
  toggleEditBtn.hidden = enabled;
  editActionsEl.hidden = !enabled;

  for (const el of getEditableTextNodes()) {
    if (enabled) {
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'false');
    } else {
      el.removeAttribute('contenteditable');
      el.removeAttribute('spellcheck');
    }
  }
}

function serializeCleanHtml() {
  const clone = document.documentElement.cloneNode(true);

  // Strip runtime Tailwind CDN injected <style> tags so saved HTML stays clean
  clone.querySelectorAll('head style').forEach((styleEl) => {
    if (styleEl.textContent && styleEl.textContent.includes('--tw-')) {
      styleEl.remove();
    }
  });

  // Reset edit mode and transient UI states in the saved snapshot
  const clonedBody = clone.querySelector('body');
  if (clonedBody) clonedBody.classList.remove('is-editing');

  clone.querySelectorAll('[data-editable]').forEach((el) => {
    el.removeAttribute('contenteditable');
    el.removeAttribute('spellcheck');
  });

  const clonedToggle = clone.querySelector('#toggle-edit-btn');
  const clonedActions = clone.querySelector('#edit-actions');
  const clonedToast = clone.querySelector('#toast');
  if (clonedToggle) clonedToggle.hidden = false;
  if (clonedActions) clonedActions.hidden = true;
  if (clonedToast) clonedToast.hidden = true;

  return '<!DOCTYPE html>\n' + clone.outerHTML + '\n';
}

function downloadHtmlFallback(html) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'index.html';
  a.click();
  URL.revokeObjectURL(url);
}

async function saveHtml() {
  // Sync card image alt text with updated title
  document.querySelectorAll('article').forEach((card) => {
    const title = card.querySelector('h3')?.textContent?.trim();
    const img = card.querySelector('img');
    if (title && img) img.setAttribute('alt', title);
  });

  const html = serializeCleanHtml();

  try {
    const res = await fetch('/__save_html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html }),
    });
    if (!res.ok) throw new Error('Save endpoint unavailable');
    const result = await res.json();
    if (!result.ok) throw new Error(result.error || 'Save failed');

    setEditMode(false);
    showToast('已儲存變更回 index.html');
  } catch {
    downloadHtmlFallback(html);
    setEditMode(false);
    showToast('已下載更新後的 index.html');
  }
}

// Intercept link clicks in edit mode to allow updating URL
for (const link of getEditableLinks()) {
  link.addEventListener('click', (e) => {
    if (!isEditing) return;
    e.preventDefault();
    const current = link.getAttribute('href') || '';
    const next = window.prompt('編輯商品連結網址（留空取消）：', current);
    if (next && next.trim()) {
      link.setAttribute('href', next.trim());
      showToast('已更新商品連結，記得按「儲存 HTML」');
    }
  });
}

// Prevent Enter from inserting unexpected block divs inside headings/labels
for (const el of getEditableTextNodes()) {
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && el.tagName !== 'P') {
      e.preventDefault();
      el.blur();
    }
  });
}

toggleEditBtn.addEventListener('click', () => {
  setEditMode(true);
  showToast('已進入編輯模式：點文字可直接改，點商品連結可改網址');
});

cancelEditBtn.addEventListener('click', () => {
  window.location.reload();
});

saveHtmlBtn.addEventListener('click', saveHtml);

// Keyboard shortcut: Cmd/Ctrl + S saves while in edit mode
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && isEditing) {
    e.preventDefault();
    saveHtml();
  }
});

// Share button
shareListBtn.addEventListener('click', async () => {
  const isHttp = window.location.protocol === 'http:' || window.location.protocol === 'https:';
  const cards = Array.from(document.querySelectorAll('#wishlist-grid article'));
  const summaryLines = cards.map((card) => {
    const title = card.querySelector('h3')?.textContent?.trim() || '';
    const url = card.querySelector('a')?.getAttribute('href') || '';
    return `• ${title} ${url}`;
  });
  const shareText = isHttp
    ? window.location.href
    : `${document.querySelector('h1')?.textContent?.trim() || '心願禮單'}\n${summaryLines.join('\n')}`;

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareText);
      showToast(isHttp ? '已複製禮單分享連結' : '已複製禮單文字清單');
      return;
    }
  } catch {
    // Fallback below
  }
  showToast('已複製禮單分享連結');
});
