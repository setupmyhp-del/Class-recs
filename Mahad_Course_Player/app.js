(() => {
  const data = window.MAHAD_LIBRARY;
  if (!data || !Array.isArray(data.videos)) {
    document.getElementById('lessonTitle').textContent = 'Video data could not be loaded';
    return;
  }
  // Show recordings from oldest to newest, both in each sidebar section and in Previous/Next navigation.
  const videos = [...data.videos].sort((a, b) => {
    const dateA = Date.parse(a.date || '') || 0;
    const dateB = Date.parse(b.date || '') || 0;
    return dateA - dateB || String(a.id).localeCompare(String(b.id), undefined, {numeric:true});
  });
  const categories = Array.isArray(data.courses) && data.courses.length
    ? [...data.courses, ...new Set(videos.map(v => v.category || 'Uncategorized').filter(c => !data.courses.includes(c)))]
    : [...new Set(videos.map(v => v.category || 'Uncategorized'))];
  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'mahad-course-player-progress-v1';
  let completed = {};
  let selectedId = videos[0]?.id;
  let searchTerm = '';
  let activeCategory = categories[0] || 'Uncategorized';
  try { completed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) { completed = {}; }

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const currentIndex = () => videos.findIndex(v => String(v.id) === String(selectedId));
  const countCompleted = list => list.filter(v => completed[v.id]).length;
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(completed)); } catch (_) {} };

  function updateProgress() {
    const done = countCompleted(videos), total = videos.length, pct = total ? Math.round(done / total * 100) : 0;
    $('overallPercent').textContent = pct + '%'; $('overallBar').style.width = pct + '%';
    $('completedCount').textContent = `${done} of ${total} completed`; $('videoCount').textContent = `${total} videos`;
    categories.forEach(category => {
      const list = videos.filter(v => (v.category || 'Uncategorized') === category);
      const bar = document.querySelector(`[data-progress="${CSS.escape(category)}"]`);
      const label = document.querySelector(`[data-count="${CSS.escape(category)}"]`);
      if (bar) bar.style.width = (list.length ? countCompleted(list) / list.length * 100 : 0) + '%';
      if (label) label.textContent = `${countCompleted(list)}/${list.length}`;
    });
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
        const firstVisible = videos.find(v => (v.category || 'Uncategorized') === category && (!searchTerm || `${v.title} ${v.description} ${v.date}`.toLowerCase().includes(searchTerm)));
        renderTabs();
        renderList();
        if (firstVisible && (String(firstVisible.id) !== String(selectedId))) selectVideo(firstVisible.id);
      });
      tabs.appendChild(button);
    });
  }

  function renderList() {
    const host = $('courseList'); host.innerHTML = '';
    const items = videos.filter(v => (v.category || 'Uncategorized') === activeCategory && (!searchTerm || `${v.title} ${v.description} ${v.date}`.toLowerCase().includes(searchTerm)));
    if (!items.length) {
      host.innerHTML = '<div class="empty-list">No recordings match your search in this subject.</div>';
    } else {
      items.forEach(video => {
        const btn = document.createElement('button');
        btn.className = 'video-item' + (String(video.id) === String(selectedId) ? ' active' : '') + (completed[video.id] ? ' completed' : '');
        btn.type = 'button'; btn.dataset.id = video.id;
        const listLabel = video.date || video.title || 'Undated recording';
        btn.innerHTML = `<span class="item-state">${completed[video.id] ? '✓' : ''}</span><span class="item-title">${esc(listLabel)}</span>`;
        btn.title = `${listLabel}${video.title ? ' — ' + video.title : ''}`;
        btn.addEventListener('click', () => selectVideo(video.id));
        host.appendChild(btn);
      });
    }
    renderTabs();
    updateProgress();
  }

  function selectVideo(id) {
    const video = videos.find(v => String(v.id) === String(id)); if (!video) return;
    selectedId = video.id;
    activeCategory = video.category || 'Uncategorized';
    $('lessonTitle').textContent = video.title || 'Untitled video';
    $('lessonCategory').textContent = (video.category || 'Uncategorized').toUpperCase();
    $('crumbCategory').textContent = video.category || 'Uncategorized';
    const details = [video.date, video.durationMinutes ? `${video.durationMinutes} min` : null].filter(Boolean);
    $('lessonMeta').textContent = details.join('  •  ');
    $('lessonDescription').textContent = video.description || '';
    $('playerFooterTitle').textContent = video.title || 'Selected lesson';
    $('externalLink').href = video.url; $('placeholderLink').href = video.url;
    $('videoFrame').src = video.url;
    $('videoFrame').style.display = 'block'; $('playerPlaceholder').hidden = true;
    $('completeCheckbox').checked = !!completed[video.id];
    const index = currentIndex(); $('lessonPosition').textContent = `Lesson ${index + 1} of ${videos.length}`;
    $('prevBtn').disabled = index <= 0; $('nextBtn').disabled = index >= videos.length - 1;
    renderList();
    const active = document.querySelector('.video-item.active');
    if (active) active.scrollIntoView({block:'nearest'});
    closeMobileSidebar();
  }

  function markCompleted(value) {
    if (value) completed[selectedId] = true; else delete completed[selectedId];
    save(); renderList(); $('completeCheckbox').checked = !!completed[selectedId];
  }
  function move(delta) { const next = currentIndex() + delta; if (next >= 0 && next < videos.length) selectVideo(videos[next].id); }

  // Show the eMahad login reminder before users proceed to the course player.
  const loginNotice = $('loginNotice');
  $('loginContinue').addEventListener('click', () => {
    loginNotice.hidden = true;
  });
  // Keep the reminder visible until the user acknowledges it.

  $('searchInput').addEventListener('input', e => { searchTerm = e.target.value.trim().toLowerCase(); renderList(); });
  $('completeCheckbox').addEventListener('change', e => markCompleted(e.target.checked));
  $('prevBtn').addEventListener('click', () => move(-1)); $('nextBtn').addEventListener('click', () => move(1));
  function openMobileSidebar(){ $('sidebar').classList.add('open'); $('mobileScrim').classList.add('show'); }
  function closeMobileSidebar(){ $('sidebar').classList.remove('open'); $('mobileScrim').classList.remove('show'); }
  $('openSidebar').addEventListener('click', openMobileSidebar); $('closeSidebar').addEventListener('click', closeMobileSidebar); $('mobileScrim').addEventListener('click', closeMobileSidebar);
  $('fullscreenBtn').addEventListener('click', async () => {
    const frame = $('videoFrame');
    const target = $('playerCard');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.requestFullscreen) await frame.requestFullscreen();
      else if (target.requestFullscreen) await target.requestFullscreen();
    } catch (err) { alert('Full screen was blocked by the browser. Try using the player’s own full-screen control.'); }
  });
  document.addEventListener('fullscreenchange', () => { $('fullscreenBtn').innerHTML = document.fullscreenElement ? '⛶ <span>Exit full screen</span>' : '⛶ <span>Full screen</span>'; });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !['INPUT','TEXTAREA'].includes(document.activeElement.tagName)) { e.preventDefault(); $('searchInput').focus(); }
    if (e.key === 'Escape') closeMobileSidebar();
    if (e.altKey && e.key === 'ArrowRight') move(1);
    if (e.altKey && e.key === 'ArrowLeft') move(-1);
  });
  // The eMahad player is cross-origin, so playback-end events cannot be read here.
  // If the embed refuses to load, show a direct link after a short grace period only when iframe reports an error.
  $('videoFrame').addEventListener('error', () => { $('videoFrame').style.display='none'; $('playerPlaceholder').hidden=false; });
  renderList();
  if (videos.length) selectVideo(selectedId);
})();
