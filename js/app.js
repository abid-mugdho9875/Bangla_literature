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
  let mnemonics = [];
  let stories = [];

  // Literature track of the 30-day plan (from the 3-year question analysis PDF).
  const PLAN = [
    'চর্যাপদ', 'চর্যাপদ + অন্ধকার যুগ, খনার বচন', 'শ্রীকৃষ্ণকীর্তন', 'বৈষ্ণব পদাবলি (বিদ্যাপতি, চণ্ডীদাস)',
    'মঙ্গলকাব্য (মনসা, চণ্ডী, অন্নদা)', 'অনুবাদ ও রোমান্টিক প্রণয়োপাখ্যান', 'রিভিশন: সপ্তাহ ১', 'মধুসূদন',
    'বঙ্কিমচন্দ্র, প্রথম উপন্যাস', 'রবীন্দ্রনাথ: কাব্য', 'রবীন্দ্রনাথ: ছোটগল্প ও চরিত্র', 'রবীন্দ্রনাথ: উপন্যাস ও নাটক',
    'নজরুল (পত্রিকা, কাব্য)', 'রিভিশন: সপ্তাহ ২', 'শরৎচন্দ্র (চরিত্র)', 'প্রমথ চৌধুরী, রাজশেখর বসু, রম্যরচনা',
    'জীবনানন্দ + পঞ্চপাণ্ডব', 'জসীমউদ্‌দীন, ফররুখ, শামসুর রাহমান', 'সৈয়দ ওয়ালীউল্লাহ, শওকত ওসমান',
    'মুক্তিযুদ্ধ ও ভাষা আন্দোলন সাহিত্য', 'রিভিশন: সপ্তাহ ৩', 'আখতারুজ্জামান ইলিয়াস, হাসান আজিজুল হক',
    'শহীদুল জহির, হুমায়ূন আহমেদ, সেলিনা হোসেন', 'আধুনিক কবি (নির্মলেন্দু গুণ, আবদুল মান্নান সৈয়দ, আল মাহমুদ)',
    'সাময়িকপত্র', 'ছদ্মনাম + "প্রথম" তথ্য', 'পূর্ণ রিভিশন', 'পূর্ণ মক টেস্ট', 'দুর্বল অংশের রিভিশন', 'চূড়ান্ত রিভিশন',
  ];
  const DAILY_N = 20;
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
    mnemonics.filter(m => m.chapter === c.id).forEach(m => parts.push(m.title, m.trick, m.how, ...(m.list || [])));
    stories.filter(t => t.chapter === c.id).forEach(t => parts.push(t.title, ...(t.story || [])));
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
      ${stories.filter(t => t.chapter === c.id).length
        ? `<h2>গল্পে মনে রাখা</h2>${stories.filter(t => t.chapter === c.id).map(storyEl).join('')}` : ''}
      ${mnemonics.filter(m => m.chapter === c.id).map(mnemonicEl).join('')
        ? `<h2>মনে রাখার কৌশল</h2>${mnemonics.filter(m => m.chapter === c.id).map(mnemonicEl).join('')}` : ''}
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
  // Which exam a question came from: bank-questions.json sets `exam`; chapter questions with a
  // "BB …" source are Bangladesh Bank, the rest are practice questions.
  const EXAMS = [['all', 'সব প্রশ্ন'], ['bb', 'বাংলাদেশ ব্যাংক'], ['combined', 'সমন্বিত/সরকারি ব্যাংক'], ['private', 'বেসরকারি ব্যাংক']];
  const examOf = q => q.exam || (/^BB/.test(q.source || '') ? 'bb' : 'practice');
  function renderQuizSetup(preset) {
    setNav('quiz');
    let exam = 'all';
    if (preset && preset.startsWith('exam:')) { exam = preset.slice(5); preset = null; }
    if (!EXAMS.some(e => e[0] === exam)) exam = 'all';
    const inExam = c => (c.questions || []).filter(q => exam === 'all' || examOf(q) === exam);
    const books = factQuestions().filter(q => BOOKS.test(q.source));
    const withQ = chapters.filter(c => (c.questions || []).length)
      .concat(books.length ? [{ id: '__books', title: 'কার লেখা? (গ্রন্থ ও লেখক)', questions: books.map(q => ({ ...q, source: '' })) }] : []);
    if (!withQ.length) { app.innerHTML = '<h1>কুইজ</h1><p class="muted">এখনো কোনো প্রশ্ন যোগ হয়নি।</p>'; return; }
    const picked = new Set(preset ? [preset] : withQ.map(c => c.id));
    const best = store.get('best', null);
    app.innerHTML = `
      <h1>কুইজ</h1>
      <p class="muted">প্রতি সঠিক উত্তরে ১, ভুলে −০.২৫। উত্তর না দিলে ০। পরীক্ষার মতো অনুশীলন করুন।</p>
      ${best ? `<p class="muted">আগের সেরা: ${bn(best.score)} / ${bn(best.total)}</p>` : ''}
      <h3>কোন পরীক্ষার প্রশ্ন</h3>
      <div class="chips" id="exams">${EXAMS.map(([k, name]) => `<button class="chip ${k === exam ? 'on' : ''}" data-exam="${k}">${name} (${bn(chapters.reduce((n, c) => n + (c.questions || []).filter(q => k === 'all' || examOf(q) === k).length, 0))})</button>`).join('')}</div>
      <h3>অধ্যায় বাছুন</h3>
      <div class="row"><button class="chip" id="all">সব</button><button class="chip" id="none">কোনোটি না</button></div>
      <div class="chips" id="chips">${withQ.map(c => `<button class="chip ${picked.has(c.id) ? 'on' : ''}" data-id="${esc(c.id)}">${esc(c.title)} (<span class="cn">${bn(inExam(c).length)}</span>)</button>`).join('')}</div>
      <div class="row">
        <label>প্রশ্ন সংখ্যা <input type="number" id="n" min="1" value="25" style="width:90px"></label>
        <label><input type="checkbox" id="timer" checked> সময় (প্রশ্নপ্রতি ৩৬ সেকেন্ড)</label>
      </div>
      <div class="row"><button class="btn" id="start">শুরু করুন</button><span class="muted" id="avail"></span></div>`;
    const chips = document.getElementById('chips');
    const avail = () => {
      const n = withQ.filter(c => picked.has(c.id)).reduce((s, c) => s + inExam(c).length, 0);
      document.getElementById('avail').textContent = `মোট ${bn(n)}টি প্রশ্ন আছে`;
    };
    document.getElementById('exams').addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      exam = b.dataset.exam;
      document.querySelectorAll('#exams .chip').forEach(x => x.classList.toggle('on', x === b));
      chips.querySelectorAll('.chip').forEach(x => { x.querySelector('.cn').textContent = bn(inExam(withQ.find(c => c.id === x.dataset.id)).length); });
      avail();
    });
    chips.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      picked.has(b.dataset.id) ? picked.delete(b.dataset.id) : picked.add(b.dataset.id);
      b.classList.toggle('on'); avail();
    });
    document.getElementById('all').onclick = () => { withQ.forEach(c => picked.add(c.id)); chips.querySelectorAll('.chip').forEach(b => b.classList.add('on')); avail(); };
    document.getElementById('none').onclick = () => { picked.clear(); chips.querySelectorAll('.chip').forEach(b => b.classList.remove('on')); avail(); };
    avail();
    document.getElementById('start').onclick = () => {
      const pool = withQ.filter(c => picked.has(c.id)).flatMap(c => inExam(c).map(q => ({ ...q, chapter: c.title })));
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

  // ---------- mnemonics ----------
  function mnemonicEl(m) {
    return `<div class="box trick">
      <div class="wt">${esc(m.title)}</div>
      <div class="big">${rich(m.trick)}</div>
      ${m.how ? `<p class="how">${rich(m.how)}</p>` : ''}
      <details><summary>তালিকা দেখুন (আগে নিজে মনে করার চেষ্টা করুন)</summary>
        <ul class="facts">${(m.list || []).map(x => `<li>${rich(x)}</li>`).join('')}</ul></details>
    </div>`;
  }

  function renderTricks() {
    setNav('tricks');
    app.innerHTML = `<h1>মনে রাখার কৌশল</h1>
      <p class="muted">কঠিন তালিকা মনে রাখার ছোট ছোট বাক্য। আগে কৌশলটি পড়ুন, তারপর তালিকা না দেখে বলার চেষ্টা করুন।</p>
      ${chapters.filter(c => mnemonics.some(m => m.chapter === c.id)).map(c =>
        `<h2><a href="#/c/${encodeURIComponent(c.id)}" style="color:inherit;text-decoration:none">${esc(c.title)}</a></h2>
         ${mnemonics.filter(m => m.chapter === c.id).map(mnemonicEl).join('')}`).join('')}
      ${mnemonics.filter(m => !byId(m.chapter)).map(mnemonicEl).join('')}`;
    window.scrollTo(0, 0);
  }

  // ---------- stories ----------
  function storyEl(t) {
    return `<div class="box story">
      <div class="big">${esc(t.title)}</div>
      ${(t.story || []).map(p => `<p>${rich(p)}</p>`).join('')}
      ${(t.recall || []).length ? `<div class="recall"><div class="wt">গল্প থেকে মনে করুন</div>
        ${t.recall.map(r => `<details><summary>${rich(r.q)}</summary><div class="ans">${rich(r.a)}</div></details>`).join('')}</div>` : ''}
    </div>`;
  }

  function renderStories(id) {
    setNav('stories');
    if (id) {
      const t = stories.find(x => x.id === id);
      if (!t) { app.innerHTML = '<p>গল্পটি পাওয়া যায়নি। <a href="#/stories">সব গল্প</a></p>'; return; }
      const i = stories.indexOf(t), prev = stories[i - 1], next = stories[i + 1], c = byId(t.chapter);
      app.innerHTML = `<p class="muted"><a href="#/stories">গল্পে মনে রাখা</a>${c ? ` · <a href="#/c/${encodeURIComponent(c.id)}">${esc(c.title)}</a>` : ''}</p>
        ${storyEl(t)}
        <div class="pager">
          ${prev ? `<a class="card" href="#/stories/${encodeURIComponent(prev.id)}"><div class="s">← আগের গল্প</div><div class="t">${esc(prev.title)}</div></a>` : '<span></span>'}
          ${next ? `<a class="card next" href="#/stories/${encodeURIComponent(next.id)}"><div class="s">পরের গল্প →</div><div class="t">${esc(next.title)}</div></a>` : '<span></span>'}
        </div>`;
      window.scrollTo(0, 0);
      return;
    }
    app.innerHTML = `<h1>গল্পে মনে রাখা</h1>
      <p class="muted">প্রতিটি অধ্যায়ের মূল তথ্য একটি ছোট গল্পে বোনা। গল্পটা মাথায় ছবি হয়ে থাকলে লেখক, বই, চরিত্র আর সাল নিজে থেকেই মনে পড়বে। পড়ার পর নিচের প্রশ্নগুলো দিয়ে নিজেকে যাচাই করুন।</p>
      ${ERAS.map(([key, name]) => {
        const items = stories.filter(t => (byId(t.chapter) || {}).era === key);
        return items.length ? `<h2>${name}</h2><div class="grid">${items.map(t => `<a class="card" href="#/stories/${encodeURIComponent(t.id)}">
          <div class="t">${esc(t.title)}</div><div class="s">${esc((byId(t.chapter) || {}).title || '')}</div></a>`).join('')}</div>` : '';
      }).join('')}`;
    window.scrollTo(0, 0);
  }

  // ---------- daily revision ----------
  // Seeded RNG so a day's set stays the same when reopened.
  function rng(seed) {
    let t = seed >>> 0;
    return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function seededShuffle(a, rand) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const BOOKS = /কার লেখা/;
  // Quick-fact MCQs built from "X: Y" lines of the ছদ্মনাম / উপাধি / প্রথম / কার লেখা revision lists.
  function factQuestions() {
    const out = [];
    revision.filter(s => /ছদ্মনাম|উপাধি|প্রথম|কার লেখা/.test(s.title) && !/অধ্যায়ভিত্তিক|বিবি/.test(s.title)).forEach(sec => {
      const pairs = (sec.items || []).map(it => {
        const i = it.indexOf(':'); return i > 0 ? [it.slice(0, i).trim(), it.slice(i + 1).trim()] : null;
      }).filter(Boolean);
      pairs.forEach(([k, v], n) => {
        const others = [...new Set(pairs.filter(p => p[1] !== v).map(p => p[1]))];
        if (others.length < 3) return;
        const r = rng(n * 7919 + k.length);
        const opts = seededShuffle([v, ...seededShuffle(others, r).slice(0, 3)], r);
        out.push({ key: 'f:' + k, q: BOOKS.test(sec.title) ? `‘${k}’ কার লেখা?` : k + (sec.title === 'ছদ্মনাম' ? ' কার ছদ্মনাম?' : sec.title === 'উপাধি' ? ' কার উপাধি?' : ': কোনটি?'),
          options: opts, answer: opts.indexOf(v), source: sec.title });
      });
    });
    return out;
  }
  function allQuestions() {
    return chapters.flatMap(c => (c.questions || []).map((q, i) => ({ ...q, key: q.id ? 'b:' + q.id : c.id + '#' + i, chapter: c.title, day: c.day || 0 })));
  }
  function planStart() { return store.get('planStart', null); }
  function todayNum() {
    const s = planStart(); if (!s) return null;
    const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(s).setHours(0, 0, 0, 0)) / 86400000) + 1;
    return Math.min(30, Math.max(1, d));
  }
  function dailySet(day, seed) {
    const all = allQuestions();
    const wrong = store.get('wrong', []);
    const rand = rng(day * 1000 + (seed || 0));
    const today = all.filter(q => q.day === day);
    // Review days and the final days, or days without their own chapter, draw from everything read so far.
    const covered = all.filter(q => q.day && q.day < day);
    const picked = [], seen = new Set();
    const take = (list, n) => { for (const q of list) { if (picked.length >= DAILY_N || n <= 0) break; if (!seen.has(q.key)) { seen.add(q.key); picked.push(q); n--; } } };
    take(seededShuffle(today, rand), 10);
    take(seededShuffle(all.filter(q => wrong.includes(q.key) && q.day <= day), rand), 5);
    // A few সমন্বিত/বেসরকারি ব্যাংকের প্রশ্ন from chapters read so far.
    take(seededShuffle(all.filter(q => q.exam && q.day <= day), rand), 3);
    take(seededShuffle(covered, rand), DAILY_N);
    if (day >= 26) take(seededShuffle(all, rand), DAILY_N);
    take(seededShuffle(factQuestions(), rand), DAILY_N);
    take(seededShuffle(all, rand), DAILY_N);
    return seededShuffle(picked.slice(0, DAILY_N), rand);
  }

  function renderDailyHome() {
    setNav('daily');
    const t = todayNum();
    const results = store.get('daily', {});
    if (!t) {
      app.innerHTML = `<h1>প্রতিদিনের রিভিশন</h1>
        <p>৩০ দিনের পরিকল্পনা ধরে প্রতিদিন ${bn(DAILY_N)}টি ছোট প্রশ্ন: সেদিনের বিষয়, আগের দিনগুলোর রিভিশন, আর আগে ভুল করা প্রশ্ন।</p>
        <div class="row"><button class="btn" id="go">আজ থেকে দিন ১ শুরু করুন</button></div>
        <p class="muted">অথবা নিচে যেকোনো দিন বেছে নিন।</p><div id="days"></div>`;
      document.getElementById('go').onclick = () => { store.set('planStart', new Date().toISOString().slice(0, 10)); renderDailyHome(); };
    } else {
      app.innerHTML = `<h1>প্রতিদিনের রিভিশন</h1>
        <div class="box"><div class="wt">আজ দিন ${bn(t)}</div><div class="big">${esc(PLAN[t - 1])}</div>
        <div class="row"><a class="btn" href="#/daily/${t}">আজকের ${bn(DAILY_N)}টি প্রশ্ন</a>
        ${chapters.filter(c => c.day === t).map(c => `<a class="btn ghost" href="#/c/${encodeURIComponent(c.id)}">অধ্যায় পড়ুন</a>`).join('')}</div></div>
        <div id="days"></div>
        <div class="row"><button class="chip" id="reset">পরিকল্পনা আবার শুরু করুন</button></div>`;
      document.getElementById('reset').onclick = () => { store.set('planStart', null); renderDailyHome(); };
    }
    document.getElementById('days').innerHTML = `<h2>৩০ দিন</h2><div class="days">${PLAN.map((p, i) => {
      const d = i + 1, r = results[d];
      return `<a class="day ${d === t ? 'today' : ''} ${r ? 'done' : ''}" href="#/daily/${d}" title="${esc(p)}">
        <b>${bn(d)}</b><span>${r ? bn(r.score) + '/' + bn(r.total) : esc(p.split(/[,(+:]/)[0].trim())}</span></a>`;
    }).join('')}</div>`;
    window.scrollTo(0, 0);
  }

  function runDaily(day, seed) {
    setNav('daily');
    const list = dailySet(day, seed);
    let right = 0, wrongN = 0, answered = 0;
    const wrongKeys = new Set(store.get('wrong', []));
    app.innerHTML = `
      <p class="muted"><a href="#/daily">প্রতিদিনের রিভিশন</a> · দিন ${bn(day)}</p>
      <h1>${esc(PLAN[day - 1])}</h1>
      <div class="row sticky"><b id="prog">০ / ${bn(list.length)}</b><span class="muted" id="sc"></span>
        <button class="btn" id="finish" style="margin-left:auto">শেষ করুন</button></div>
      <div id="qs"></div>`;
    const box = document.getElementById('qs');
    list.forEach((q, i) => box.appendChild(questionEl({ ...q, source: [q.chapter, q.source].filter(Boolean).join(' · ') }, i, ok => {
      answered++; ok ? right++ : wrongN++;
      if (!q.key.startsWith('f:')) { ok ? wrongKeys.delete(q.key) : wrongKeys.add(q.key); store.set('wrong', [...wrongKeys]); }
      document.getElementById('prog').textContent = `${bn(answered)} / ${bn(list.length)}`;
      document.getElementById('sc').textContent = `✓ ${bn(right)} · ✗ ${bn(wrongN)}`;
      if (answered === list.length) finish();
    })));
    function finish() {
      const score = right - wrongN * 0.25;
      const res = store.get('daily', {});
      res[day] = { score: Number(score.toFixed(2)), total: list.length };
      store.set('daily', res);
      const card = document.createElement('div');
      card.className = 'box';
      card.innerHTML = `<div class="score">${bn(String(res[day].score))} / ${bn(list.length)}</div>
        <p>সঠিক ${bn(right)} · ভুল ${bn(wrongN)} · উত্তর দেননি ${bn(list.length - answered)}</p>
        <p class="muted">ভুল প্রশ্নগুলো পরের দিনগুলোতে আবার আসবে।</p>
        <div class="row">${day < 30 ? `<a class="btn" href="#/daily/${day + 1}">দিন ${bn(day + 1)}</a>` : ''}
        <a class="btn ghost" href="#/daily/${day}/${Math.floor(Math.random() * 1e6)}">নতুন সেট</a>
        <a class="btn ghost" href="#/daily">৩০ দিনের তালিকা</a></div>`;
      box.after(card);
      document.getElementById('finish').disabled = true;
      card.scrollIntoView({ behavior: 'smooth' });
    }
    document.getElementById('finish').onclick = finish;
    window.scrollTo(0, 0);
  }

  // ---------- other bank exams ----------
  // content/bank-questions.json: past literature MCQs from সমন্বিত and বেসরকারি ব্যাংক exams, each
  // tagged with its chapter, so they show on chapter pages, in the quiz and in the daily set.
  const bankLoad = fetch('content/bank-questions.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []);
  function addBankQuestions(list) {
    (Array.isArray(list) ? list : []).forEach(q => {
      const c = byId(q.chapter);
      if (c) (c.questions = c.questions || []).push(q);
    });
  }

  // ---------- highlighter ----------
  // Select text with the mouse (or long-press on a phone) on a chapter, story, কৌশল or
  // রিভিশন page and pick a colour. Highlights are kept in localStorage under 'hl', keyed by
  // page, as character offsets into the page's readable text plus the text itself, so they
  // can be found again even if the content around them changes a little.
  const HL_COLORS = [['red', 'লাল'], ['yellow', 'হলুদ'], ['green', 'সবুজ'], ['blue', 'নীল']];
  const HL_SKIP = 'button, input, textarea, select, a.card, .pager, .chips, .no-hl';
  let hlKey = null, hlSel = null, hlActive = null, hlScrollTo = null;
  const hlAll = () => store.get('hl', {});
  const hlSave = all => store.set('hl', all);
  const hlList = key => (hlAll()[key] || []);

  function hlPageKey() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const [page, ...rest] = h.split('/');
    const arg = rest.join('/');
    if (page === 'c' && byId(arg)) return 'c/' + arg;
    if (page === 'stories' && arg && stories.some(t => t.id === arg)) return 'stories/' + arg;
    if (page === 'revision' || page === 'tricks') return page;
    return null;
  }
  function hlPageName(key) {
    const [page, ...rest] = key.split('/');
    const arg = rest.join('/');
    if (page === 'c') return (byId(arg) || {}).title || arg;
    if (page === 'stories') { const t = stories.find(x => x.id === arg); return t ? 'গল্প: ' + t.title : arg; }
    return page === 'revision' ? 'দ্রুত রিভিশন' : 'মনে রাখার কৌশল';
  }
  function hlNodes() {
    const out = [];
    const w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest(HL_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    for (let n; (n = w.nextNode());) out.push(n);
    return out;
  }
  // Character offset of a DOM boundary point within the readable text.
  function hlPos(node, off, nodes) {
    const p = document.createRange();
    p.setStart(node, off);
    let acc = 0;
    for (const t of nodes) {
      if (t === node) return acc + off;
      if (p.comparePoint(t, t.length) <= 0) acc += t.length; else break;
    }
    return acc;
  }
  function hlWrap(h) {
    let acc = 0;
    for (const t of hlNodes()) {
      const a = acc, b = acc + t.length;
      acc = b;
      if (b <= h.start || a >= h.end || !t.data.trim()) continue;
      const s = Math.max(0, h.start - a), e = Math.min(t.length, h.end - a);
      if (e <= s) continue;
      let node = t;
      if (s > 0) node = node.splitText(s);
      if (e - s < node.length) node.splitText(e - s);
      const m = document.createElement('mark');
      m.className = 'hl hl-' + h.color;
      m.dataset.hl = h.id;
      node.before(m);
      m.appendChild(node);
    }
    hlPaint(h);
  }
  // Marking the same text again in the same colour counts one more mistake (×২, ×৩ …).
  const hlClass = h => 'hl-' + h.color + ((h.count || 1) >= 4 ? ' hl-c4' : (h.count || 1) >= 2 ? ' hl-c' + h.count : '');
  const hlBadge = h => (h.count || 1) > 1 ? `<span class="hl-n">×${bn(h.count)}</span>` : '';
  function hlPaint(h) {
    const ms = app.querySelectorAll(`mark.hl[data-hl="${h.id}"]`);
    ms.forEach(m => { m.className = 'hl ' + hlClass(h); delete m.dataset.n; });
    if (ms.length && (h.count || 1) > 1) ms[ms.length - 1].dataset.n = '×' + bn(h.count);
  }
  function hlUnwrap(id) {
    app.querySelectorAll(`mark.hl[data-hl="${id}"]`).forEach(m => m.replaceWith(...m.childNodes));
    app.normalize();
  }
  function hlApplyPage() {
    hlKey = hlPageKey();
    if (!hlKey) return;
    const list = hlList(hlKey);
    if (!list.length && !Object.keys(hlAll()).length) {
      const tip = document.createElement('p');
      tip.className = 'tip no-hl';
      tip.textContent = '🖍️ টিপস: যেকোনো লেখা মাউস দিয়ে টেনে (ফোনে আঙুল চেপে ধরে) সিলেক্ট করুন, তারপর লাল, হলুদ, সবুজ বা নীল রং বেছে দাগ দিন। দাগ দেওয়া লেখায় চাপ দিলে রং বদলানো বা মোছা যায়।';
      app.prepend(tip);
    }
    if (!list.length) return;
    const full = hlNodes().map(t => t.data).join('');
    let moved = false;
    list.forEach(h => {
      if (full.slice(h.start, h.end) !== h.text) {
        // Content changed: find the same text nearest to where it used to be.
        let best = -1;
        for (let i = full.indexOf(h.text); i >= 0; i = full.indexOf(h.text, i + 1)) {
          if (best < 0 || Math.abs(i - h.start) < Math.abs(best - h.start)) best = i;
        }
        h.lost = best < 0;
        if (best >= 0) { h.start = best; h.end = best + h.text.length; moved = true; }
      } else h.lost = false;
      if (!h.lost) hlWrap(h);
    });
    if (moved) { const all = hlAll(); all[hlKey] = list; hlSave(all); }
    if (hlScrollTo) {
      const m = app.querySelector(`mark.hl[data-hl="${hlScrollTo}"]`);
      hlScrollTo = null;
      if (m) m.scrollIntoView({ block: 'center' });
    }
  }

  const bar = document.createElement('div');
  bar.className = 'hl-bar';
  bar.hidden = true;
  bar.innerHTML = HL_COLORS.map(([c, name]) => `<button class="hl-dot hl-${c}" data-color="${c}" title="${name}" aria-label="${name} দাগ"></button>`).join('') +
    '<span class="hl-info"></span>' +
    '<button class="hl-reset" data-reset="1" title="গণনা রিসেট" aria-label="গণনা রিসেট">↺</button>' +
    '<button class="hl-del" data-del="1" title="দাগ মুছুন" aria-label="দাগ মুছুন">🗑</button>';
  document.body.appendChild(bar);
  function hideBar() { bar.hidden = true; hlActive = null; }
  function showBar(rect, h) {
    bar.querySelector('.hl-del').hidden = !h;
    bar.querySelector('.hl-reset').hidden = !h || (h.count || 1) < 2;
    const info = bar.querySelector('.hl-info');
    info.hidden = !h;
    if (h) info.textContent = ((h.count || 1) > 1 ? 'ভুল ×' + bn(h.count) + ' · ' : '') + 'আবার একই রং = +১';
    bar.hidden = false;
    const w = bar.offsetWidth;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), document.documentElement.clientWidth - w - 8);
    // Below the selection, so it does not cover the phone's own copy menu above it.
    bar.style.left = (left + scrollX) + 'px';
    bar.style.top = (rect.bottom + scrollY + 10) + 'px';
  }
  let selTimer = null;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      if (!hlKey) return;
      const s = getSelection();
      if (!s.rangeCount || s.isCollapsed) { if (!hlActive) bar.hidden = true; return; }
      const r = s.getRangeAt(0);
      if (!app.contains(r.commonAncestorContainer)) { bar.hidden = true; return; }
      const nodes = hlNodes();
      const full = nodes.map(t => t.data).join('');
      let start = hlPos(r.startContainer, r.startOffset, nodes), end = hlPos(r.endContainer, r.endOffset, nodes);
      while (start < end && /\s/.test(full[start])) start++;
      while (end > start && /\s/.test(full[end - 1])) end--;
      if (end <= start) { bar.hidden = true; return; }
      hlSel = { start, end, text: full.slice(start, end) };
      hlActive = null;
      showBar(r.getBoundingClientRect(), null);
    }, 120);
  });
  // Act on pointerdown so a tap on the bar works before the phone clears the selection.
  ['mousedown', 'touchstart'].forEach(ev => bar.addEventListener(ev, e => e.preventDefault(), { passive: false }));
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('button');
    if (!b || !hlKey) return;
    e.preventDefault();
    const all = hlAll();
    let list = all[hlKey] || [];
    if (hlActive) {
      const h = list.find(x => x.id === hlActive);
      if (h && b.dataset.del) { list = list.filter(x => x !== h); hlUnwrap(h.id); }
      else if (h && b.dataset.reset) { h.count = 1; hlPaint(h); }
      else if (h) {
        h.count = h.color === b.dataset.color ? (h.count || 1) + 1 : (h.count || 1);
        h.color = b.dataset.color;
        h.at = Date.now();
        hlPaint(h);
      }
    } else if (hlSel && b.dataset.color) {
      // A new highlight replaces any it overlaps; marking over the same colour again adds one to its count.
      const over = list.filter(x => x.start < hlSel.end && x.end > hlSel.start);
      const same = over.filter(x => x.color === b.dataset.color);
      over.forEach(x => hlUnwrap(x.id));
      list = list.filter(x => !over.includes(x));
      const h = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...hlSel, color: b.dataset.color, at: Date.now(),
        count: same.length ? Math.max(...same.map(x => x.count || 1)) + 1 : 1 };
      list.push(h);
      hlWrap(h);
      getSelection().removeAllRanges();
      const tip = app.querySelector('.tip'); if (tip) tip.remove();
    }
    list.sort((a, b2) => a.start - b2.start);
    if (list.length) all[hlKey] = list; else delete all[hlKey];
    hlSave(all);
    hideBar();
  });
  app.addEventListener('click', e => {
    const m = e.target.closest('mark.hl');
    if (!m || !hlKey || !getSelection().isCollapsed) return;
    hlActive = m.dataset.hl;
    showBar(m.getBoundingClientRect(), hlList(hlKey).find(x => x.id === hlActive));
  });
  document.addEventListener('pointerdown', e => {
    if (hlActive && !bar.contains(e.target) && !e.target.closest('mark.hl')) hideBar();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideBar(); });

  function renderHighlights(filter) {
    setNav('highlights');
    const all = hlAll();
    const cnt = h => h.count || 1;
    const keep = h => !filter || (filter === 'again' ? cnt(h) > 1 : h.color === filter);
    const flat = Object.keys(all).flatMap(k => all[k].map(h => ({ k, h })));
    const total = flat.length;
    const againN = flat.filter(x => cnt(x.h) > 1).length;
    const item = (k, h, showPage) => `<li><span class="hl ${hlClass(h)}">${esc(h.text)}</span>${hlBadge(h)}
      ${showPage ? `<span class="muted hl-pg">${esc(hlPageName(k))}</span>` : ''}
      <span class="hl-acts"><a href="#/${esc(k)}" data-goto="${esc(h.id)}">দেখুন</a>
      ${cnt(h) > 1 ? ` · <a href="#" data-reset="${esc(k)}|${esc(h.id)}">গণনা রিসেট</a>` : ''}
      · <a href="#" data-rm="${esc(k)}|${esc(h.id)}">মুছুন</a></span></li>`;
    // Pages ordered by their most-repeated mark; inside a page, most repeated first.
    const keys = Object.keys(all).filter(k => all[k].some(keep))
      .sort((a, b) => Math.max(...all[b].map(cnt)) - Math.max(...all[a].map(cnt)));
    const byCount = list => list.slice().sort((a, b) => cnt(b) - cnt(a) || a.start - b.start);
    app.innerHTML = `<h1>আমার দাগ</h1>
      <p class="muted">অধ্যায়, গল্প, কৌশল বা রিভিশন পাতায় যে লেখাগুলো রং দিয়ে দাগিয়েছেন, সব এক জায়গায়। যেটা বারবার ভুল হয়, সেটায় আবার একই রং দিলে গণনা বাড়ে (×২, ×৩…), আর সবচেয়ে বেশি ভুলগুলো ওপরে থাকে।</p>
      ${total ? `<div class="chips"><a class="chip ${filter ? '' : 'on'}" href="#/highlights">সব (${bn(total)})</a>
        ${againN ? `<a class="chip ${filter === 'again' ? 'on' : ''}" href="#/highlights/again">🔁 বারবার ভুল (${bn(againN)})</a>` : ''}
        ${HL_COLORS.map(([c, name]) => {
          const n = flat.filter(x => x.h.color === c).length;
          return n ? `<a class="chip ${filter === c ? 'on' : ''}" href="#/highlights/${c}"><span class="hl-dot hl-${c} sm"></span> ${name} (${bn(n)})</a>` : '';
        }).join('')}</div>
        ${againN ? `<div class="row"><button class="chip" id="resetAll">সব গণনা রিসেট করুন</button></div>` : ''}`
        : `<div class="box">এখনো কোনো দাগ দেননি। কোনো অধ্যায় খুলে লেখা সিলেক্ট করুন (ফোনে আঙুল চেপে ধরুন), তারপর রং বেছে নিন। <a href="#/">অধ্যায়ে যান</a></div>`}
      ${filter === 'again'
        ? `<div class="box"><ul class="hl-list">${flat.filter(x => cnt(x.h) > 1).sort((a, b) => cnt(b.h) - cnt(a.h)).map(x => item(x.k, x.h, true)).join('')}</ul></div>`
        : keys.map(k => `<h2><a href="#/${esc(k)}" style="color:inherit;text-decoration:none">${esc(hlPageName(k))}</a></h2>
        <div class="box"><ul class="hl-list">${byCount(all[k].filter(keep)).map(h => item(k, h, false)).join('')}</ul></div>`).join('')}`;
    const edit = (sel, fn) => app.querySelectorAll(sel).forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const [k, id] = a.getAttribute(sel.slice(1, -1)).split('|');
      const cur = hlAll();
      cur[k] = fn(cur[k] || [], id);
      if (!cur[k].length) delete cur[k];
      hlSave(cur);
      renderHighlights(filter);
    }));
    app.querySelectorAll('[data-goto]').forEach(a => a.addEventListener('click', () => { hlScrollTo = a.dataset.goto; }));
    edit('[data-rm]', (l, id) => l.filter(h => h.id !== id));
    edit('[data-reset]', (l, id) => l.map(h => h.id === id ? { ...h, count: 1 } : h));
    const ra = document.getElementById('resetAll');
    if (ra) ra.onclick = () => {
      // Two taps, so one stray tap does not wipe every count.
      if (!ra.dataset.sure) { ra.dataset.sure = '1'; ra.textContent = 'নিশ্চিত? আবার চাপুন'; ra.classList.add('on'); return; }
      const cur = hlAll();
      Object.keys(cur).forEach(k => { cur[k] = cur[k].map(h => ({ ...h, count: 1 })); });
      hlSave(cur);
      renderHighlights(filter === 'again' ? null : filter);
    };
    if (!hlScrollTo) window.scrollTo(0, 0);
  }

  // ---------- router ----------
  function route() {
    hideBar();
    renderRoute();
    hlApplyPage();
  }
  function renderRoute() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const [page, ...rest] = h.split('/');
    const arg = rest.join('/');
    if (page === 'c') return renderChapter(arg);
    if (page === 'quiz') return renderQuizSetup(arg || null);
    if (page === 'revision') return renderRevision();
    if (page === 'tricks') return renderTricks();
    if (page === 'stories') return renderStories(arg || null);
    if (page === 'daily') {
      const [d, seed] = arg.split('/').map(Number);
      return d >= 1 && d <= 30 ? runDaily(d, seed || 0) : renderDailyHome();
    }
    if (page === 'highlights') return renderHighlights(arg === 'again' || HL_COLORS.some(c => c[0] === arg) ? arg : null);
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
  Promise.all([load('content/chapters.json'), load('content/revision.json'), load('content/mnemonics.json'), load('content/stories.json')]).then(([c, r, m, st]) => {
    mnemonics = Array.isArray(m) ? m : [];
    stories = Array.isArray(st) ? st : [];
    chapters = Array.isArray(c) ? c : (c.chapters || []);
    revision = Array.isArray(r) ? r : (r.sections || []);
    bankLoad.then(b => { addBankQuestions(b); window.addEventListener('hashchange', route); route(); });
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // Check for a new version on every visit; when a new worker takes over, reload once
    // so the page, script and content all come from the same version.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(reg => reg.update()).catch(() => {});
  }
})();
