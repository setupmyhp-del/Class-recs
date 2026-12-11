(() => {
  const data = window.MAHAD_LIBRARY;
  if (!data || !Array.isArray(data.videos)) {
    document.getElementById('lessonTitle').textContent = 'Video data could not be loaded';
    return;
  }

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  // Storage keys (keep v1 progress key so existing users keep their checkmarks)
  const KEYS = {
    completed: 'mahad-course-player-progress-v1',
    notes: 'mahad-notes-v1',
    bookmarks: 'mahad-bookmarks-v1',
    meta: 'mahad-meta-v1',
    customVideos: 'mahad-custom-videos-v1'
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  let completed = readJSON(KEYS.completed, {}) || {};
  let notes = readJSON(KEYS.notes, {}) || {};
  let bookmarks = readJSON(KEYS.bookmarks, {}) || {};
  let meta = readJSON(KEYS.meta, { lastId: null, streak: 0, lastStudyDate: null, loginDismissedDate: null, theater: false }) || {};
  let customVideos = readJSON(KEYS.customVideos, []) || [];

  let sortAsc = true;
  let activeFilter = 'all';
  let searchTerm = '';
  let searchAllSubjects = false;
  let videos = [];
  let categories = [];
  let selectedId = null;
  let activeCategory = 'Lugha Class';

  function rebuildCatalog() {
    const merged = [...data.videos, ...customVideos];
    merged.sort((a, b) => {
      const dateA = Date.parse(a.date || '') || 0;
      const dateB = Date.parse(b.date || '') || 0;
      const cmp = dateA - dateB || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
      return sortAsc ? cmp : -cmp;
    });
    videos = merged;
    const baseCats = Array.isArray(data.courses) && data.courses.length ? [...data.courses] : [];
    const extraCats = [...new Set(videos.map(v => v.category || 'Uncategorized').filter(c => !baseCats.includes(c)))];
    categories = [...baseCats, ...extraCats];
  }

  rebuildCatalog();
  selectedId = (meta.lastId && videos.some(v => String(v.id) === String(meta.lastId)))
    ? meta.lastId
    : videos[0]?.id;
  activeCategory = (videos.find(v => String(v.id) === String(selectedId))?.category) || categories[0] || 'Uncategorized';

  const currentIndex = () => videos.findIndex(v => String(v.id) === String(selectedId));
  const countCompleted = list => list.filter(v => completed[v.id]).length;

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  // Daily study streak
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function touchStudyStreak() {
    const today = todayKey();
    if (meta.lastStudyDate === today) return;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    meta.streak = (meta.lastStudyDate === yKey) ? (meta.streak || 0) + 1 : 1;
    meta.lastStudyDate = today;
    writeJSON(KEYS.meta, meta);
    updateProgress();
  }

  function updateProgress() {
    const done = countCompleted(videos);
    const total = videos.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    $('overallPercent').textContent = pct + '%';
    $('overallBar').style.width = pct + '%';
    $('completedCount').textContent = `${done} of ${total} completed`;
    $('videoCount').textContent = `${total} videos`;
    $('streakBadge').textContent = `🔥 ${meta.streak || 0}d`;
  }

  function matchesFilters(v) {
    if (!searchAllSubjects && (v.category || 'Uncategorized') !== activeCategory) return false;
    if (activeFilter === 'unwatched' && completed[v.id]) return false;
    if (activeFilter === 'completed' && !completed[v.id]) return false;
    if (activeFilter === 'bookmarked' && !bookmarks[v.id]) return false;
    if (activeFilter === 'notes' && !(notes[v.id] && notes[v.id].trim())) return false;
    if (searchTerm) {
      const hay = `${v.title || ''} ${v.description || ''} ${v.date || ''} ${v.category || ''} ${notes[v.id] || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  }

  function renderTabs() {
    const tabs = $('subjectTabs');
    tabs.innerHTML = '';
    categories.forEach(category => {
      const list = videos.filter(v => (v.category || 'Uncategorized') === category);
      const done = countCompleted(list);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'subject-tab' + (category === activeCategory ? ' active' : '');
      button.setAttribute('aria-pressed', String(category === activeCategory));
      button.innerHTML = `<span class="subject-tab-name">${esc(category)}</span><span class="subject-tab-count">${done}/${list.length}</span>`;
      button.addEventListener('click', () => {
        activeCategory = category;
        if (searchAllSubjects) {
          searchAllSubjects = false;
          $('searchAllSubjects').checked = false;
        }
        renderList();
        const firstVisible = videos.find(matchesFilters);
        if (firstVisible && String(firstVisible.id) !== String(selectedId)) {
          selectVideo(firstVisible.id);
        }
      });
      tabs.appendChild(button);
    });
  }

  function renderList() {
    const host = $('courseList');
    host.innerHTML = '';
    const items = videos.filter(matchesFilters);
    $('recordingsHint').textContent = `${items.length} shown • ${sortAsc ? 'Oldest first' : 'Newest first'}`;

    if (!items.length) {
      host.innerHTML = '<div class="empty-list">No recordings match your current filter or search. Try switching filters or enabling "Search all subjects".</div>';
    } else {
      items.forEach(video => {
        const btn = document.createElement('button');
        const isCompleted = !!completed[video.id];
        const isBookmarked = !!bookmarks[video.id];
        const hasNote = !!(notes[video.id] && notes[video.id].trim());
        btn.className = 'video-item' + (String(video.id) === String(selectedId) ? ' active' : '') + (isCompleted ? ' completed' : '');
        btn.type = 'button';
        btn.dataset.id = video.id;

        const dateLabel = video.date || video.title || 'Undated recording';
        const subText = (video.title && video.title !== video.category && video.title !== dateLabel)
          ? video.title
          : (searchAllSubjects ? video.category : (video.durationMinutes ? `${video.durationMinutes} min` : ''));

        const badges = [
          isBookmarked ? '<span class="badge-star" title="Bookmarked">★</span>' : '',
          hasNote ? '<span class="badge-note" title="Has notes">✎</span>' : '',
          video.durationMinutes ? `<span>${video.durationMinutes}m</span>` : ''
        ].filter(Boolean).join('');

        btn.innerHTML = `
          <span class="item-state">${isCompleted ? '✓' : ''}</span>
          <span class="item-body">
            <span class="item-title">${esc(dateLabel)}</span>
            ${subText ? `<span class="item-sub">${esc(subText)}</span>` : ''}
          </span>
          <span class="item-badges">${badges}</span>
        `;
        btn.title = `${dateLabel}${video.title ? ' — ' + video.title : ''}`;
        btn.addEventListener('click', () => selectVideo(video.id));
        host.appendChild(btn);
      });
    }
    renderTabs();
    updateProgress();
  }

  function updateBookmarkUI(id) {
    const isSaved = !!bookmarks[id];
    const btn = $('bookmarkBtn');
    btn.classList.toggle('bookmarked', isSaved);
    btn.setAttribute('aria-pressed', String(isSaved));
    $('bookmarkIcon').textContent = isSaved ? '★' : '☆';
    $('bookmarkLabel').textContent = isSaved ? 'Bookmarked' : 'Bookmark';
  }

  function selectVideo(id) {
    const video = videos.find(v => String(v.id) === String(id));
    if (!video) return;
    selectedId = video.id;
    activeCategory = video.category || 'Uncategorized';
    meta.lastId = video.id;
    writeJSON(KEYS.meta, meta);

    $('lessonTitle').textContent = video.title || 'Untitled video';
    $('lessonCategory').textContent = (video.category || 'Uncategorized').toUpperCase();
    $('crumbCategory').textContent = video.category || 'Uncategorized';
    const details = [video.date, video.durationMinutes ? `${video.durationMinutes} min` : null].filter(Boolean);
    $('lessonMeta').textContent = details.join('  •  ');
    $('lessonDescription').textContent = video.description || '';
    $('playerFooterTitle').textContent = video.title || 'Selected lesson';
    $('externalLink').href = video.url;
    $('placeholderLink').href = video.url;

    const frame = $('videoFrame');
    frame.src = video.url;
    frame.style.display = 'block';
    $('playerPlaceholder').hidden = true;

    $('completeCheckbox').checked = !!completed[video.id];
    updateBookmarkUI(video.id);

    // Load lesson notes
    $('lessonNotesInput').value = notes[video.id] || '';
    $('notesStatus').textContent = notes[video.id] ? 'Saved on this device' : 'Auto-saved locally';

    const index = currentIndex();
    $('lessonPosition').textContent = `Lesson ${index + 1} of ${videos.length}`;
    $('prevBtn').disabled = index <= 0;
    $('nextBtn').disabled = index >= videos.length - 1;

    renderList();
    const active = document.querySelector('.video-item.active');
    if (active) active.scrollIntoView({ block: 'nearest' });
    closeMobileSidebar();

    window.dispatchEvent(new CustomEvent('mahad:lesson-change', { detail: { video, note: notes[video.id] || '' } }));
  }

  function markCompleted(value) {
    if (value) {
      completed[selectedId] = true;
      touchStudyStreak();
      showToast('Lesson marked completed ✓');
    } else {
      delete completed[selectedId];
    }
    writeJSON(KEYS.completed, completed);
    renderList();
    $('completeCheckbox').checked = !!completed[selectedId];
  }

  function toggleBookmark() {
    if (!selectedId) return;
    if (bookmarks[selectedId]) {
      delete bookmarks[selectedId];
      showToast('Removed from bookmarks');
    } else {
      bookmarks[selectedId] = true;
      showToast('Lesson bookmarked ★');
    }
    writeJSON(KEYS.bookmarks, bookmarks);
    updateBookmarkUI(selectedId);
    renderList();
  }

  function move(delta) {
    const next = currentIndex() + delta;
    if (next >= 0 && next < videos.length) selectVideo(videos[next].id);
  }

  // Notes auto-save & Arabic Harakat helper
  let noteSaveTimer = null;
  $('lessonNotesInput').addEventListener('input', e => {
    const val = e.target.value;
    $('notesStatus').textContent = 'Saving…';
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(() => {
      if (val.trim()) notes[selectedId] = val;
      else delete notes[selectedId];
      writeJSON(KEYS.notes, notes);
      $('notesStatus').textContent = 'Saved ✓';
      renderList();
    }, 350);
  });

  $('toggleArabicBarBtn').addEventListener('click', () => {
    $('harakatBar').hidden = !$('harakatBar').hidden;
  });

  $('harakatBar').addEventListener('click', e => {
    const btn = e.target.closest('.harakat-key');
    if (!btn) return;
    const ch = btn.dataset.char;
    const ta = $('lessonNotesInput');
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + ch + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + ch.length;
    ta.dispatchEvent(new Event('input'));
  });

  $('exportNotesBtn').addEventListener('click', () => {
    const lines = ['# Mahad Course Notes', ''];
    videos.forEach(v => {
      if (notes[v.id] && notes[v.id].trim()) {
        lines.push(`## ${v.category} — ${v.title} (${v.date || ''})`);
        lines.push(notes[v.id].trim(), '');
      }
    });
    if (lines.length <= 2) {
      showToast('No notes written yet to export.');
      return;
    }
    downloadFile('mahad-notes.md', lines.join('\n'), 'text/markdown');
    showToast('Notes exported as mahad-notes.md');
  });

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Filter chips, sort, and search
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeFilter = chip.dataset.filter;
      renderList();
    });
  });

  $('searchInput').addEventListener('input', e => {
    searchTerm = e.target.value.trim().toLowerCase();
    renderList();
  });

  $('searchAllSubjects').addEventListener('change', e => {
    searchAllSubjects = e.target.checked;
    renderList();
  });

  $('sortToggle').addEventListener('click', () => {
    sortAsc = !sortAsc;
    $('sortToggle').textContent = sortAsc ? '↑ Oldest first' : '↓ Newest first';
    rebuildCatalog();
    renderList();
    const index = currentIndex();
    $('lessonPosition').textContent = `Lesson ${index + 1} of ${videos.length}`;
  });

  $('jumpNextUnwatchedBtn').addEventListener('click', () => {
    const inSubject = videos.find(v => (v.category || 'Uncategorized') === activeCategory && !completed[v.id]);
    const anyUnwatched = inSubject || videos.find(v => !completed[v.id]);
    if (anyUnwatched) {
      selectVideo(anyUnwatched.id);
      showToast(`Jumped to next unwatched lesson`);
    } else {
      showToast('All lessons are completed! MashaAllah!');
    }
  });

  // Study Pomodoro Timer (25m focus / 5m break)
  let timerModes = [25 * 60, 15 * 60, 5 * 60];
  let timerModeIdx = 0;
  let timerSeconds = timerModes[0];
  let timerRunning = false;
  let timerInterval = null;

  function renderTimer() {
    const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const s = String(timerSeconds % 60).padStart(2, '0');
    $('timerDisplay').textContent = `${m}:${s}`;
    $('timerToggleBtn').textContent = timerRunning ? '⏸' : '▶';
    $('timerWidget').classList.toggle('running', timerRunning);
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (_) {}
  }

  $('timerToggleBtn').addEventListener('click', () => {
    timerRunning = !timerRunning;
    if (timerRunning) {
      touchStudyStreak();
      timerInterval = setInterval(() => {
        if (timerSeconds > 0) {
          timerSeconds--;
          renderTimer();
        } else {
          clearInterval(timerInterval);
          timerRunning = false;
          renderTimer();
          playChime();
          showToast('Study timer finished! Great focus.');
        }
      }, 1000);
    } else {
      clearInterval(timerInterval);
    }
    renderTimer();
  });

  $('timerResetBtn').addEventListener('click', () => {
    clearInterval(timerInterval);
    timerRunning = false;
    timerModeIdx = (timerModeIdx + 1) % timerModes.length;
    timerSeconds = timerModes[timerModeIdx];
    renderTimer();
    showToast(`Timer set to ${timerSeconds / 60} minutes`);
  });
  renderTimer();

  // Dashboard & Backup Modal
  function openModal(id) { $(id).hidden = false; }
  function closeModal(id) { $(id).hidden = true; }
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.hidden = true;
    });
  });

  $('openDashboardBtn').addEventListener('click', () => {
    const done = countCompleted(videos);
    const totalMins = videos.reduce((acc, v) => acc + (completed[v.id] ? (Number(v.durationMinutes) || 35) : 0), 0);
    const hours = (totalMins / 60).toFixed(1);
    const notesCount = Object.keys(notes).filter(k => notes[k]?.trim()).length;
    const bookmarksCount = Object.keys(bookmarks).length;

    const subjectRows = categories.map(cat => {
      const list = videos.filter(v => (v.category || 'Uncategorized') === cat);
      const d = countCompleted(list);
      const p = list.length ? Math.round((d / list.length) * 100) : 0;
      return `
        <div class="subject-stat-row">
          <div class="subject-stat-top"><span>${esc(cat)}</span><strong>${d}/${list.length} (${p}%)</strong></div>
          <div class="progress-track"><div class="progress-fill" style="width:${p}%"></div></div>
        </div>
      `;
    }).join('');

    $('dashboardBody').innerHTML = `
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-num">${done}/${videos.length}</div><div class="stat-label">Lessons Done</div></div>
        <div class="stat-box"><div class="stat-num">${hours}h</div><div class="stat-label">Watched</div></div>
        <div class="stat-box"><div class="stat-num">🔥 ${meta.streak || 0}d</div><div class="stat-label">Study Streak</div></div>
      </div>
      <div style="margin-bottom:14px;font-size:12px;color:#9ba3b4">★ ${bookmarksCount} bookmarked lessons &nbsp;•&nbsp; ✎ ${notesCount} lessons with notes</div>
      ${subjectRows}
    `;
    openModal('dashboardModal');
  });

  $('exportBackupBtn').addEventListener('click', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      completed,
      notes,
      bookmarks,
      meta,
      customVideos,
      customFlashcards: readJSON('mahad-custom-flashcards-v1', []),
      masteredFlashcards: readJSON('mahad-mastered-flashcards-v1', {})
    };
    downloadFile(`mahad-backup-${todayKey()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('Backup JSON downloaded');
  });

  $('importBackupInput').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (parsed.completed) { completed = parsed.completed; writeJSON(KEYS.completed, completed); }
        if (parsed.notes) { notes = parsed.notes; writeJSON(KEYS.notes, notes); }
        if (parsed.bookmarks) { bookmarks = parsed.bookmarks; writeJSON(KEYS.bookmarks, bookmarks); }
        if (parsed.meta) { meta = { ...meta, ...parsed.meta }; writeJSON(KEYS.meta, meta); }
        if (Array.isArray(parsed.customVideos)) { customVideos = parsed.customVideos; writeJSON(KEYS.customVideos, customVideos); }
        if (Array.isArray(parsed.customFlashcards)) writeJSON('mahad-custom-flashcards-v1', parsed.customFlashcards);
        if (parsed.masteredFlashcards) writeJSON('mahad-mastered-flashcards-v1', parsed.masteredFlashcards);
        rebuildCatalog();
        selectVideo(selectedId || videos[0]?.id);
        closeModal('dashboardModal');
        showToast('Backup restored successfully ✓');
      } catch (_) {
        showToast('Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Add Custom Recording Modal
  $('openAddVideoBtn').addEventListener('click', () => openModal('addVideoModal'));
  $('addVideoForm').addEventListener('submit', e => {
    e.preventDefault();
    const newVid = {
      id: 'custom-' + Date.now(),
      title: $('newVideoTitle').value.trim(),
      description: $('newVideoDesc').value.trim(),
      date: $('newVideoDate').value.trim(),
      durationMinutes: Number($('newVideoDuration').value) || 40,
      url: $('newVideoUrl').value.trim(),
      category: $('newVideoCategory').value
    };
    customVideos.push(newVid);
    writeJSON(KEYS.customVideos, customVideos);
    rebuildCatalog();
    selectVideo(newVid.id);
    e.target.reset();
    closeModal('addVideoModal');
    showToast('Recording added to your library ✓');
  });

  $('exportCatalogBtn').addEventListener('click', exportUpdatedCatalog);
  $('exportCatalogBtn2')?.addEventListener('click', exportUpdatedCatalog);

  function exportUpdatedCatalog() {
    const updated = { ...data, videos: [...data.videos, ...customVideos] };
    downloadFile('videos.js', 'window.MAHAD_LIBRARY = ' + JSON.stringify(updated) + ';\n', 'application/javascript');
    showToast('Updated videos.js downloaded');
  }

  // Modal tab switching (Single Recording vs Smart Import from eMahad HTML)
  document.querySelectorAll('[data-add-tab]').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-add-tab]').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const isSingle = tab.dataset.addTab === 'single';
      $('addVideoForm').hidden = !isSingle;
      $('smartImportPane').hidden = isSingle;
    });
  });

  const BN_TO_CATEGORY = { '1890': 'Sarf Class', '1892': 'Nahw Class', '1893': 'Fiqh Class', '1894': 'Lugha Class' };

  function extractRecordingsFromRawHtml(rawHtml, forcedCategory) {
    const existingIds = new Set(videos.map(v => String(v.id)));
    const added = [];
    const urlRegex = /(?:https?:\/\/campus\.emahad\.org)?\/mod\/bigbluebuttonbn\/bbb_view\.php\?[^"'\s<>\\]+/gi;
    let m;
    while ((m = urlRegex.exec(rawHtml)) !== null) {
      const cleanUrl = m[0].replace(/&amp;/g, '&').replace(/\\\//g, '/');
      const fullUrl = cleanUrl.startsWith('http') ? cleanUrl : `https://campus.emahad.org${cleanUrl}`;
      const ridMatch = fullUrl.match(/[?&]rid=(\d+)/i);
      if (!ridMatch) continue;
      const rid = ridMatch[1];
      if (existingIds.has(rid)) continue;
      existingIds.add(rid);

      const bnMatch = fullUrl.match(/[?&]bn=(\d+)/i);
      const detectedCat = (forcedCategory && forcedCategory !== 'auto')
        ? forcedCategory
        : (bnMatch && BN_TO_CATEGORY[bnMatch[1]]) || activeCategory || 'Lugha Class';

      const snippet = rawHtml.slice(Math.max(0, m.index - 1000), Math.min(rawHtml.length, m.index + 1000));
      const dateMatch = snippet.match(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+[A-Z][a-z]+\s+\d{1,2},\s+\d{4}\b/);
      const durMatch = snippet.match(/(\d{1,3})\s*(?:min|minutes)/i);

      added.push({
        id: rid,
        title: detectedCat,
        description: '',
        date: dateMatch ? dateMatch[0] : 'New recording',
        durationMinutes: durMatch ? Number(durMatch[1]) : 40,
        url: fullUrl,
        category: detectedCat
      });
    }
    return added;
  }

  function applyImportedRecordings(newItems) {
    if (!newItems.length) {
      $('importResultMsg').textContent = 'No brand-new recordings found (all links were already in your library or none matched).';
      return;
    }
    customVideos.push(...newItems);
    writeJSON(KEYS.customVideos, customVideos);
    rebuildCatalog();
    renderList();
    selectVideo(newItems[0].id);
    $('importResultMsg').textContent = `✓ Imported ${newItems.length} new recording(s)!`;
    showToast(`Imported ${newItems.length} new recording(s) ✓`);
  }

  $('importHtmlFile')?.addEventListener('change', async e => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    let combined = '';
    for (const f of files) combined += '\n' + (await f.text());
    const items = extractRecordingsFromRawHtml(combined, $('importCategory').value);
    applyImportedRecordings(items);
    e.target.value = '';
  });

  $('runSmartImportBtn')?.addEventListener('click', () => {
    const raw = $('importHtmlText').value;
    if (!raw.trim()) {
      $('importResultMsg').textContent = 'Paste eMahad HTML or choose a saved .html file first.';
      return;
    }
    const items = extractRecordingsFromRawHtml(raw, $('importCategory').value);
    applyImportedRecordings(items);
    $('importHtmlText').value = '';
  });

  // One-time eMahad Login Popup (campus.emahad.org sets X-Frame-Options: sameorigin, so we use a centered popup window + auto-reload)
  const loginNotice = $('loginNotice');
  const loginPopupStatus = $('loginPopupStatus');
  let loginPopupPoll = null;

  function finishLoginFlow(reloadFrame) {
    if ($('loginDontShowAgain')?.checked) {
      meta.emahadSignedIn = true;
      writeJSON(KEYS.meta, meta);
    }
    loginNotice.hidden = true;
    if (reloadFrame) {
      const frame = $('videoFrame');
      if (frame && frame.src) {
        const url = frame.src;
        frame.src = '';
        setTimeout(() => { frame.src = url; }, 80);
      }
      showToast('Welcome back! Loading your lesson video…');
    }
  }

  if (!meta.emahadSignedIn) {
    loginNotice.hidden = false;
  }

  $('openEmahadPopupBtn')?.addEventListener('click', () => {
    const w = 480;
    const h = 660;
    const left = Math.max(0, Math.round((window.screen.width - w) / 2));
    const top = Math.max(0, Math.round((window.screen.height - h) / 2));
    const popup = window.open(
      'https://campus.emahad.org/login/index.php',
      'emahadLoginPopup',
      `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,location=yes,status=no,resizable=yes,scrollbars=yes`
    );

    if (!popup || popup.closed) {
      window.open('https://campus.emahad.org/login/index.php', '_blank', 'noopener');
      loginPopupStatus.classList.add('waiting');
      loginPopupStatus.textContent = 'Opened eMahad Campus in a new tab. Once signed in, click "Continue to videos" below.';
      return;
    }

    popup.focus();
    loginPopupStatus.classList.add('waiting');
    loginPopupStatus.textContent = 'Sign in inside the eMahad popup window, then close it — your video will reload automatically.';

    clearInterval(loginPopupPoll);
    loginPopupPoll = setInterval(() => {
      if (popup.closed) {
        clearInterval(loginPopupPoll);
        loginPopupStatus.classList.remove('waiting');
        finishLoginFlow(true);
      }
    }, 500);
  });

  $('loginContinue').addEventListener('click', () => {
    clearInterval(loginPopupPoll);
    finishLoginFlow(false);
  });

  $('showLoginNoticeBtn').addEventListener('click', () => {
    loginPopupStatus.classList.remove('waiting');
    loginPopupStatus.textContent = 'Click below to open the eMahad sign-in window right over this page. Once you sign in and close it, your video loads automatically.';
    loginNotice.hidden = false;
  });

  // Theater Mode & Sidebar controls
  function setTheater(val) {
    meta.theater = !!val;
    $('appShell').classList.toggle('theater', meta.theater);
    writeJSON(KEYS.meta, meta);
  }
  if (meta.theater) $('appShell').classList.add('theater');
  $('theaterBtn').addEventListener('click', () => setTheater(!meta.theater));

  function openMobileSidebar() { $('sidebar').classList.add('open'); $('mobileScrim').classList.add('show'); }
  function closeMobileSidebar() { $('sidebar').classList.remove('open'); $('mobileScrim').classList.remove('show'); }
  $('openSidebar').addEventListener('click', openMobileSidebar);
  $('closeSidebar').addEventListener('click', closeMobileSidebar);
  $('mobileScrim').addEventListener('click', closeMobileSidebar);

  // Player controls
  $('completeCheckbox').addEventListener('change', e => markCompleted(e.target.checked));
  $('bookmarkBtn').addEventListener('click', toggleBookmark);
  $('prevBtn').addEventListener('click', () => move(-1));
  $('nextBtn').addEventListener('click', () => move(1));
  $('reloadFrameBtn').addEventListener('click', () => {
    const frame = $('videoFrame');
    if (frame.src) {
      const url = frame.src;
      frame.src = '';
      setTimeout(() => { frame.src = url; }, 60);
      showToast('Reloading lesson player…');
    }
  });
  $('fullscreenBtn').addEventListener('click', async () => {
    const frame = $('videoFrame');
    const target = $('playerCard');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.requestFullscreen) await frame.requestFullscreen();
      else if (target.requestFullscreen) await target.requestFullscreen();
    } catch (_) {
      showToast('Full screen was blocked—use the player’s own full-screen button.');
    }
  });
  document.addEventListener('fullscreenchange', () => {
    $('fullscreenBtn').innerHTML = document.fullscreenElement ? '⛶ <span>Exit full screen</span>' : '⛶ <span>Full screen</span>';
  });
  $('videoFrame').addEventListener('error', () => {
    $('videoFrame').style.display = 'none';
    $('playerPlaceholder').hidden = false;
  });

  // Shortcuts modal & global keyboard shortcuts
  $('openShortcutsBtn').addEventListener('click', () => openModal('shortcutsModal'));
  document.addEventListener('keydown', e => {
    const inField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') {
      closeMobileSidebar();
      document.querySelectorAll('.modal-overlay').forEach(m => { m.hidden = true; });
      return;
    }
    if (inField) return;
    if (e.key === '/') { e.preventDefault(); $('searchInput').focus(); }
    else if (e.key === '?') { e.preventDefault(); openModal('shortcutsModal'); }
    else if (e.key.toLowerCase() === 'm') { e.preventDefault(); markCompleted(!completed[selectedId]); }
    else if (e.key.toLowerCase() === 'b') { e.preventDefault(); toggleBookmark(); }
    else if (e.key.toLowerCase() === 't') { e.preventDefault(); setTheater(!meta.theater); }
    else if (e.key.toLowerCase() === 's') { e.preventDefault(); window.MAHAD_STUDY?.toggleStudio(); }
    else if (e.altKey && e.key === 'ArrowRight') move(1);
    else if (e.altKey && e.key === 'ArrowLeft') move(-1);
  });

  // Public API for arabic-study.js
  window.MAHAD_APP = {
    getCurrentLesson: () => videos.find(v => String(v.id) === String(selectedId)) || null,
    getCurrentNote: () => notes[selectedId] || '',
    showToast
  };

  renderList();
  if (videos.length) selectVideo(selectedId);
})();
