/* Bangla literature reader: loads content/chapters.json and content/revision.json,
   renders chapters, search, quiz (−0.25 negative marking) and quick revision. */
(function () {
  'use strict';

  const ERAS = [
    ['ancient', 'প্রাচীন যুগ'],
    ['medieval', 'মধ্যযুগ'],
    ['modern', 'আধুনিক যুগ'],
    ['bangladesh', 'বাংলাদেশের সাহিত্য'],
    ['topic', 'বিশেষ বিষয়'],
  ];
  const ERA_NAME = Object.fromEntries(ERAS);
  const BN = '০১২৩৪৫৬৭৮৯';
  const bn = n => String(n).replace(/\d/g, d => BN[d]);
  const LETTERS = ['ক', 'খ', 'গ', 'ঘ'];

  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem('bl:' + k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('bl:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  let chapters = [];
  let revision = [];
  const app = document.getElementById('app');

  // ---------- helpers ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const norm = s => String(s ?? '').normalize('NFC').toLowerCase();
  const byId = id => chapters.find(c => c.id === id);
  const isRead = id => (store.get('read', [])).includes(id);
  function toggleRead(id) {
    const r = store.get('read', []);
    store.set('read', r.includes(id) ? r.filter(x => x !== id) : r.concat(id));
  }
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function chapterText(c) {
    const parts = [c.title, c.writer, c.summary, ...(c.notes || []), ...(c.facts || [])];
    (c.works || []).forEach(w => parts.push(w.type, ...(w.items || [])));
    (c.questions || []).forEach(q => parts.push(q.q, ...(q.options || [])));
    return parts.filter(Boolean);
  }
  function setNav(name) {
    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  }

  // ---------- home + search ----------
  function renderHome(query) {
    setNav('home');
    const totalQ = chapters.reduce((n, c) => n + (c.questions || []).length, 0);
    const readN = chapters.filter(c => isRead(c.id)).length;
    app.innerHTML = `
      <h1>বাংলা সাহিত্য</h1>
      <p class="muted">বাংলাদেশ ব্যাংক প্রিলিমিনারি পরীক্ষার জন্য গুরুত্বপূর্ণ লেখক, রচনা ও তথ্য। যুগ ধরে পড়ুন, অথবা খুঁজুন।</p>
      <input id="q" class="search" type="search" placeholder="লেখক, বই, চরিত্র, ছদ্মনাম খুঁজুন…" value="${esc(query || '')}" autocomplete="off">
      <div class="stats">
        <div class="stat"><b>${bn(chapters.length)}</b>অধ্যায়</div>
        <div class="stat"><b>${bn(readN)}</b>পড়া শেষ</div>
        <div class="stat"><b>${bn(totalQ)}</b>প্রশ্ন</div>
      </div>
      <div id="list"></div>`;
    const input = document.getElementById('q');
    input.addEventListener('input', () => {
      history.replaceState(null, '', input.value ? '#/search/' + encodeURIComponent(input.value) : '#/');
      renderList(input.value);
    });
    renderList(query || '');
    if (query) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }

  function card(c, hit) {
    const tags = [];
    if (c.day) tags.push(`<span class="tag">দিন ${bn(c.day)}</span>`);
    if ((c.questions || []).length) tags.push(`<span class="tag">${bn(c.questions.length)} প্রশ্ন</span>`);
    if (isRead(c.id)) tags.push('<span class="tag done">✓ পড়া</span>');
    return `<a class="card" href="#/c/${encodeURIComponent(c.id)}">
      <div class="t">${esc(c.title)}</div>
      ${c.summary ? `<div class="s">${rich(c.summary)}</div>` : ''}
      ${hit ? `<div class="hit">${hit}</div>` : ''}
      <div class="tags">${tags.join('')}</div></a>`;
  }

  function renderList(query) {
    const list = document.getElementById('list');
    const q = norm(query).trim();
    if (!q) {
      list.innerHTML = ERAS.map(([key, name]) => {
        const items = chapters.filter(c => c.era === key);
        if (!items.length) return '';
        return `<h2>${name}</h2><div class="grid">${items.map(c => card(c)).join('')}</div>`;
      }).join('') + (chapters.some(c => !ERA_NAME[c.era])
        ? `<h2>অন্যান্য</h2><div class="grid">${chapters.filter(c => !ERA_NAME[c.era]).map(c => card(c)).join('')}</div>` : '');
      return;
    }
    const terms = q.split(/\s+/);
    const results = [];
    chapters.forEach(c => {
      const texts = chapterText(c);
      const all = norm(texts.join(' '));
      if (!terms.every(t => all.includes(t))) return;
      const line = texts.find(t => norm(t).includes(terms[0])) || '';
      const score = (norm(c.title).includes(q) ? 10 : 0) + (norm(c.writer).includes(q) ? 5 : 0);
      results.push({ c, score, hit: highlight(line, terms) });
    });
    // Revision lines are searchable too.
    const revHits = [];
    revision.forEach(sec => (sec.items || []).forEach(it => {
      if (terms.every(t => norm(it).includes(t) || norm(sec.title).includes(t))) revHits.push({ sec: sec.title, it });
    }));
    results.sort((a, b) => b.score - a.score);
    list.innerHTML = (results.length || revHits.length)
      ? `<p class="muted">${bn(results.length)}টি অধ্যায়ে পাওয়া গেছে</p><div class="grid">${results.map(r => card(r.c, r.hit)).join('')}</div>` +
        (revHits.length ? `<h2>রিভিশন তালিকায়</h2><div class="box"><ul class="facts">${revHits.slice(0, 40).map(h =>
          `<li>${highlight(h.it, terms)} <span class="muted">(${esc(h.sec)})</span></li>`).join('')}</ul></div>` : '')
      : '<p class="muted">কিছু পাওয়া যায়নি। অন্য বানানে চেষ্টা করুন।</p>';
  }

  function highlight(text, terms) {
    let s = esc(String(text).replace(/\*\*/g, ''));
    if (s.length > 160) {
      const i = norm(s).indexOf(terms[0]);
      const start = Math.max(0, i - 60);
      s = (start ? '…' : '') + s.slice(start, start + 160) + '…';
    }
    terms.forEach(t => {
      if (!t) return;
      const re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      s = s.replace(re, m => `<mark>${m}</mark>`);
    });
    return s;
  }

  // ---------- chapter ----------
  function renderChapter(id) {
    setNav('home');
    const c = byId(id);
    if (!c) { app.innerHTML = '<p>অধ্যায়টি পাওয়া যায়নি। <a href="#/">ফিরে যান</a></p>'; return; }
    const i = chapters.indexOf(c);
    const prev = chapters[i - 1], next = chapters[i + 1];
    const qs = c.questions || [];
    app.innerHTML = `
      <p class="muted"><a href="#/">অধ্যায়</a> · ${esc(ERA_NAME[c.era] || '')}${c.day ? ' · দিন ' + bn(c.day) : ''}</p>
      <h1>${esc(c.title)}</h1>
      ${c.writer && c.writer !== c.title ? `<p class="muted">${esc(c.writer)}</p>` : ''}
      ${c.summary ? `<p>${rich(c.summary)}</p>` : ''}
      ${(c.notes || []).length ? `<h2>মূল কথা</h2><div class="box"><ul class="facts">${c.notes.map(n => `<li>${rich(n)}</li>`).join('')}</ul></div>` : ''}
      ${(c.works || []).length ? `<h2>রচনাবলি</h2><div class="works">${c.works.map(w =>
        `<div class="work"><div class="wt">${esc(w.type)}</div>${(w.items || []).map(rich).join(', ')}</div>`).join('')}</div>` : ''}
      ${(c.facts || []).length ? `<h2>পরীক্ষার তথ্য</h2><div class="box"><ul class="facts">${c.facts.map(f => `<li>${rich(f)}</li>`).join('')}</ul></div>` : ''}
      ${qs.length ? `<h2>অনুশীলন (${bn(qs.length)})</h2><div id="qs"></div>
        <div class="row"><a class="btn ghost" href="#/quiz/${encodeURIComponent(c.id)}">এই অধ্যায়ের কুইজ</a></div>` : ''}
      <div class="row"><button class="btn" id="mark">${isRead(c.id) ? '✓ পড়া হয়েছে' : 'পড়া শেষ চিহ্নিত করুন'}</button></div>
      <div class="pager">
        ${prev ? `<a class="card" href="#/c/${encodeURIComponent(prev.id)}"><div class="s">← আগের</div><div class="t">${esc(prev.title)}</div></a>` : '<span></span>'}
        ${next ? `<a class="card next" href="#/c/${encodeURIComponent(next.id)}"><div class="s">পরের →</div><div class="t">${esc(next.title)}</div></a>` : '<span></span>'}
      </div>`;
    if (qs.length) {
      const box = document.getElementById('qs');
      qs.forEach((q, n) => box.appendChild(questionEl(q, n, null)));
    }
    document.getElementById('mark').onclick = e => {
      toggleRead(c.id);
      e.target.textContent = isRead(c.id) ? '✓ পড়া হয়েছে' : 'পড়া শেষ চিহ্নিত করুন';
    };
    window.scrollTo(0, 0);
  }

  // One MCQ. onAnswer(correct:boolean|null) is called once when answered or skipped.
  function questionEl(q, n, onAnswer) {
    const el = document.createElement('div');
    el.className = 'q';
    el.innerHTML = `<div class="qt">${bn(n + 1)}. ${rich(q.q)}</div>
      <div class="src">${q.source ? esc(q.source) : ''}${q.disputed ? ' <span class="warn">⚠️ উত্তর নিয়ে মতভেদ আছে</span>' : ''}</div>
      <div class="opts">${(q.options || []).map((o, i) => `<button class="opt" data-i="${i}">${LETTERS[i] || i + 1}) ${rich(o)}</button>`).join('')}</div>
      ${q.explain ? `<div class="hit" hidden>${rich(q.explain)}</div>` : ''}`;
    const btns = el.querySelectorAll('.opt');
    btns.forEach(b => b.addEventListener('click', () => {
      const pick = Number(b.dataset.i);
      btns.forEach(x => { x.disabled = true; if (Number(x.dataset.i) === q.answer) x.classList.add('right'); });
      if (pick !== q.answer) b.classList.add('wrong');
      const ex = el.querySelector('.hit'); if (ex) ex.hidden = false;
      if (onAnswer) onAnswer(pick === q.answer);
    }));
    return el;
  }

  // ---------- quiz ----------
  function renderQuizSetup(preset) {
    setNav('quiz');
    const withQ = chapters.filter(c => (c.questions || []).length);
    if (!withQ.length) { app.innerHTML = '<h1>কুইজ</h1><p class="muted">এখনো কোনো প্রশ্ন যোগ হয়নি।</p>'; return; }
    const picked = new Set(preset ? [preset] : withQ.map(c => c.id));
    const best = store.get('best', null);
    app.innerHTML = `
      <h1>কুইজ</h1>
      <p class="muted">প্রতি সঠিক উত্তরে ১, ভুলে −০.২৫। উত্তর না দিলে ০। পরীক্ষার মতো অনুশীলন করুন।</p>
      ${best ? `<p class="muted">আগের সেরা: ${bn(best.score)} / ${bn(best.total)}</p>` : ''}
      <h3>অধ্যায় বাছুন</h3>
      <div class="row"><button class="chip" id="all">সব</button><button class="chip" id="none">কোনোটি না</button></div>
      <div class="chips" id="chips">${withQ.map(c => `<button class="chip ${picked.has(c.id) ? 'on' : ''}" data-id="${esc(c.id)}">${esc(c.title)} (${bn(c.questions.length)})</button>`).join('')}</div>
      <div class="row">
        <label>প্রশ্ন সংখ্যা <input type="number" id="n" min="1" value="25" style="width:90px"></label>
        <label><input type="checkbox" id="timer" checked> সময় (প্রশ্নপ্রতি ৩৬ সেকেন্ড)</label>
      </div>
      <div class="row"><button class="btn" id="start">শুরু করুন</button><span class="muted" id="avail"></span></div>`;
    const chips = document.getElementById('chips');
    const avail = () => {
      const n = withQ.filter(c => picked.has(c.id)).reduce((s, c) => s + c.questions.length, 0);
      document.getElementById('avail').textContent = `মোট ${bn(n)}টি প্রশ্ন আছে`;
    };
    chips.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      picked.has(b.dataset.id) ? picked.delete(b.dataset.id) : picked.add(b.dataset.id);
      b.classList.toggle('on'); avail();
    });
    document.getElementById('all').onclick = () => { withQ.forEach(c => picked.add(c.id)); chips.querySelectorAll('.chip').forEach(b => b.classList.add('on')); avail(); };
    document.getElementById('none').onclick = () => { picked.clear(); chips.querySelectorAll('.chip').forEach(b => b.classList.remove('on')); avail(); };
    avail();
    document.getElementById('start').onclick = () => {
      const pool = withQ.filter(c => picked.has(c.id)).flatMap(c => c.questions.map(q => ({ ...q, chapter: c.title })));
      if (!pool.length) return;
      const n = Math.max(1, Math.min(pool.length, Number(document.getElementById('n').value) || 25));
      runQuiz(shuffle(pool).slice(0, n), document.getElementById('timer').checked);
    };
  }

  function runQuiz(list, timed) {
    let right = 0, wrong = 0, answered = 0;
    let secs = list.length * 36, timerId = null;
    app.innerHTML = `
      <div class="row" style="position:sticky;top:56px;background:var(--bg);z-index:5;padding:6px 0;margin:0">
        <b id="prog">০ / ${bn(list.length)}</b>${timed ? '<span class="muted" id="clock"></span>' : ''}
        <button class="btn" id="finish" style="margin-left:auto">জমা দিন</button>
      </div><div id="qs"></div>`;
    const box = document.getElementById('qs');
    list.forEach((q, i) => {
      const el = questionEl({ ...q, source: [q.chapter, q.source].filter(Boolean).join(' · ') }, i, ok => {
        answered++; ok ? right++ : wrong++;
        document.getElementById('prog').textContent = `${bn(answered)} / ${bn(list.length)}`;
      });
      box.appendChild(el);
    });
    const finish = () => {
      clearInterval(timerId);
      const score = right - wrong * 0.25;
      const best = store.get('best', null);
      if (!best || score / list.length > best.score / best.total) store.set('best', { score, total: list.length });
      app.innerHTML = `
        <h1>ফলাফল</h1>
        <div class="score">${bn(score.toFixed(2).replace(/\.00$/, ''))} / ${bn(list.length)}</div>
        <p>সঠিক ${bn(right)} · ভুল ${bn(wrong)} · উত্তর দেননি ${bn(list.length - answered)}</p>
        <p class="muted">${wrong * 0.25 ? `ভুলের জন্য কাটা গেছে ${bn(wrong * 0.25)}। ` : ''}নিশ্চিত না হলে অন্তত ২টি অপশন বাদ দিতে পারলে তবেই উত্তর দিন।</p>
        <div class="row"><a class="btn" href="#/quiz">আবার কুইজ</a><a class="btn ghost" href="#/">অধ্যায়ে ফিরুন</a></div>`;
      window.scrollTo(0, 0);
    };
    document.getElementById('finish').onclick = finish;
    if (timed) {
      const clock = document.getElementById('clock');
      const tick = () => {
        clock.textContent = `⏱ ${bn(Math.floor(secs / 60))}:${bn(String(secs % 60).padStart(2, '0'))}`;
        if (secs-- <= 0) finish();
      };
      tick(); timerId = setInterval(tick, 1000);
      window.addEventListener('hashchange', () => clearInterval(timerId), { once: true });
    }
    window.scrollTo(0, 0);
  }

  // ---------- revision ----------
  function renderRevision() {
    setNav('revision');
    app.innerHTML = `<h1>দ্রুত রিভিশন</h1>
      <p class="muted">পরীক্ষার আগের দিন এক নজরে দেখার তালিকা।</p>
      ${revision.length ? `<div class="chips">${revision.map((s, i) => `<a class="chip" href="#/revision" data-jump="r${i}">${esc(s.title)}</a>`).join('')}</div>` : '<p class="muted">এখনো কিছু যোগ হয়নি।</p>'}
      ${revision.map((s, i) => `<h2 id="r${i}">${esc(s.title)}</h2><div class="box"><ul class="facts">${(s.items || []).map(it => `<li>${rich(it)}</li>`).join('')}</ul></div>`).join('')}`;
    app.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' });
    }));
    window.scrollTo(0, 0);
  }

  // ---------- router ----------
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const [page, ...rest] = h.split('/');
    const arg = rest.join('/');
    if (page === 'c') return renderChapter(arg);
    if (page === 'quiz') return renderQuizSetup(arg || null);
    if (page === 'revision') return renderRevision();
    if (page === 'search') return renderHome(arg);
    renderHome('');
  }

  // ---------- theme ----------
  const themeBtn = document.getElementById('theme');
  const applyTheme = t => document.documentElement.setAttribute('data-theme', t);
  applyTheme(store.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  themeBtn.onclick = () => {
    const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(t); store.set('theme', t);
  };

  // ---------- boot ----------
  const load = p => fetch(p, { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []);
  Promise.all([load('content/chapters.json'), load('content/revision.json')]).then(([c, r]) => {
    chapters = Array.isArray(c) ? c : (c.chapters || []);
    revision = Array.isArray(r) ? r : (r.sections || []);
    window.addEventListener('hashchange', route);
    route();
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
