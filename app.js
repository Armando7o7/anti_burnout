
const STORE_KEY = 'tishe-wellbeing-v1';
const defaultState = {
  accepted: false,
  diary: [],
  checklist: [],
  view: 'home',
  screening: null,
  answers: [],
  groundingStep: 0,
  longExhaleCount: 0,
  breathing: null,
  jacobson: null
};
let appState = loadState();
let timerHandle = null;
let toastHandle = null;

function loadState() {
  try { return { ...defaultState, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') }; }
  catch { return { ...defaultState }; }
}
function saveState() {
  const persist = { accepted: appState.accepted, diary: appState.diary, checklist: appState.checklist };
  try { localStorage.setItem(STORE_KEY, JSON.stringify(persist)); } catch (e) { console.warn('Не удалось сохранить данные', e); }
}
function stopTimer() { if (timerHandle) clearInterval(timerHandle); timerHandle = null; }
function setView(view) {
  stopTimer();
  appState.view = view;
  appState.screening = null;
  appState.answers = [];
  appState.groundingStep = 0;
  appState.breathing = null;
  appState.jacobson = null;
  render();
}
function showToast(message) {
  let toast = document.querySelector('.toast');
  if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; document.body.appendChild(toast); }
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => toast.classList.remove('show'), 2400);
}
function dateLabel(date = new Date()) {
  return new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function formatDate(iso) {
  const [y,m,d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(y, m-1, d));
}

const screenings = {
  hads: {
    title: 'Шкала HADS', subtitle: 'Тревога и депрессивные проявления · 14 вопросов', icon: '◌',
    note: 'Вопросы и варианты ответов перенесены из исходного кода. Результат — ориентир для самонаблюдения, а не диагноз.',
    options: ['Совсем нет / редко', 'Время от времени', 'Довольно часто', 'Почти всё время / выраженно'],
    questions: [
      'Я испытываю напряжение, мне не по себе.',
      'То, что раньше приносило радость, вызывает сейчас такое же чувство.',
      'Я испытываю страх, кажется, что что-то ужасное может вот-вот случиться.',
      'Я способен рассмеяться и увидеть в том или ином событии смешное.',
      'Беспокойные мысли крутятся у меня в голове.',
      'Я чувствую себя бодрым.',
      'Я легко могу сесть и расслабиться.',
      'Мне кажется, что стал медлительным.',
      'Я испытываю внутреннее напряжение или дрожь.',
      'Я не слежу за своей внешностью.',
      'Я испытываю непоседливость, мне постоянно нужно двигаться.',
      'Я считаю, что мои дела (занятия, увлечения) могут принести чувство удовлетворения.',
      'У меня бывает внезапное чувство паники.',
      'Я могу получить удовольствие от хорошей книги или радио-/телепрограммы.'
    ],
    evaluate(score) {
      if (score <= 10) return ['Низкая выраженность симптомов', 'По выбранным ответам выраженность симптомов невысокая. Продолжайте наблюдать за самочувствием.', 'low'];
      if (score <= 21) return ['Умеренный уровень выраженности', 'Стоит обратить внимание на состояние, нагрузку и качество восстановления. При беспокойстве обсудите результат со специалистом.', 'mid'];
      return ['Повышенный уровень выраженности', 'Рекомендуется обсудить состояние со специалистом для очной оценки.', 'high'];
    }
  },
  fatigue: {
    title: 'Скрининг усталости', subtitle: 'Сокращённый опрос · 6 вопросов', icon: '☼',
    note: 'В исходном коде использованы 6 вопросов под названием MFI-20 / Маслач. Это не полная стандартизированная версия этих методик; интерпретация носит ориентировочный характер.',
    options: ['Совсем не про меня', 'Иногда', 'Часто', 'Постоянно'],
    questions: [
      'Я чувствую себя уставшим с самого утра.',
      'Даже небольшие нагрузки требуют от меня значительных усилий.',
      'Мне трудно сосредоточиться и удерживать внимание.',
      'Я чувствую эмоциональное истощение после общения или работы.',
      'Отношение к задачам стало более отстранённым или циничным.',
      'После отдыха восстановление сил происходит медленно.'
    ],
    evaluate(score) {
      if (score <= 5) return ['Низкий уровень истощения', 'По выбранным ответам выраженных признаков накопленной усталости немного.', 'low'];
      if (score <= 11) return ['Умеренный уровень истощения', 'Возможно, накопилась усталость. Обратите внимание на отдых, нагрузку и восстановление.', 'mid'];
      return ['Высокий уровень истощения', 'Похоже, ресурсы заметно истощены. Важно пересмотреть нагрузку и при необходимости обратиться за профессиональной оценкой.', 'high'];
    }
  },
  isi: {
    title: 'Индекс тяжести инсомнии', subtitle: 'Качество сна · 7 вопросов', icon: '☾',
    note: 'Опрос помогает оценить выраженность проблем со сном. Он не устанавливает диагноз и не заменяет консультацию врача.',
    options: ['Нет / полностью удовлетворён', 'Незначительно', 'Умеренно', 'Сильно / крайне выражено'],
    questions: [
      'Трудности с засыпанием.',
      'Трудности с поддержанием сна (частые ночные пробуждения).',
      'Проблемы со слишком ранним пробуждением.',
      'Насколько вы удовлетворены или неудовлетворены своим текущим режимом сна?',
      'Насколько проблемы со сном заметны окружающим по вашему виду или состоянию?',
      'Насколько вас тревожат или расстраивают текущие проблемы со сном?',
      'В какой степени проблемы со сном мешают дневной активности?'
    ],
    evaluate(score) {
      if (score <= 7) return ['Низкая выраженность проблем', 'По ответам проявления проблем со сном невелики.', 'low'];
      if (score <= 14) return ['Подпороговая выраженность', 'Проблемы со сном могут требовать внимания. Попробуйте вести дневник и наблюдать за динамикой.', 'mid'];
      if (score <= 21) return ['Умеренно выраженные проблемы', 'Рекомендуется обсудить нарушения сна с врачом или сомнологом.', 'high'];
      return ['Высокая выраженность проблем', 'Рекомендуется обратиться к врачу или сомнологу для оценки состояния.', 'high'];
    }
  }
};

const navItems = [
  ['home', '⌂', 'Обзор'],
  ['screening', '▤', 'Чек-ап состояния'],
  ['stress', '✳', 'Помощь при стрессе'],
  ['sleep', '☾', 'Лаборатория сна'],
  ['doctor', '♡', 'Когда к врачу?']
];

function sidebarMarkup() {
  return `<aside class="sidebar" id="sidebar">
    <div class="brand"><div class="brand-mark">т.</div><div><div class="brand-name">АнтиВыгорание</div><div class="brand-caption">пространство заботы</div></div></div>
    <div class="nav-label">Ваше пространство</div>
    <nav class="nav-list" aria-label="Главная навигация">${navItems.map(([id,icon,label]) => `<button class="nav-item ${(appState.view===id || (id==='stress' && appState.view==='stress-exhale') || (id==='sleep' && appState.view.startsWith('sleep-')))?'active':''}" data-nav="${id}"><span class="nav-icon">${icon}</span>${label}</button>`).join('')}</nav>
    <div class="sidebar-bottom"><div class="sidebar-note"><strong>Маленький шаг — уже забота</strong>Не обязательно менять всё сразу. Выберите то, что поддержит вас именно сегодня.</div><div class="sidebar-foot">АнтиВыгорание · пространство самопомощи</div></div>
  </aside>`;
}
function topbarMarkup() {
  const active = navItems.find(x=>x[0]===appState.view) || (appState.view==='stress-exhale' ? navItems.find(x=>x[0]==='stress') : appState.view.startsWith('sleep-') ? navItems.find(x=>x[0]==='sleep') : null);
  return `<header class="topbar"><button class="menu-toggle" data-action="toggle-menu" aria-label="Открыть меню">☰</button><div class="mobile-brand"><span class="mobile-brand-mark">т.</span> АнтиВыгорание</div><div class="breadcrumb">Пространство заботы <span style="color:#c1c9c1"> / </span> ${active?active[2]:'Обзор'}</div><div class="top-actions"><div class="today-pill">${dateLabel()}</div><div class="avatar">ти</div></div></header>`;
}
function mobileNavMarkup() {
  return `<nav class="mobile-nav" aria-label="Быстрая навигация">${[['home','⌂','Главная'],['screening','▤','Чек-ап'],['stress','✳','Стресс'],['sleep','☾','Сон'],['doctor','♡','Помощь']].map(([id,icon,label])=>`<button data-nav="${id}" class="${(appState.view===id || (id==='stress' && appState.view==='stress-exhale') || (id==='sleep' && appState.view.startsWith('sleep-')))?'active':''}"><span>${icon}</span>${label}</button>`).join('')}</nav>`;
}
function footerMarkup() { return `<div class="footer-note">Материалы сайта носят информационно-образовательный характер и не заменяют медицинскую помощь.<br>Ваши записи сохраняются только в этом браузере на этом устройстве.</div>`; }

function homeView() {
  return `<section class="hero"><div class="hero-copy"><div class="eyebrow">Пространство заботы о себе</div><h1>Пусть сегодня<br>станет немного тише.</h1><p class="lead">Инструменты, которые помогут прислушаться к себе, снизить напряжение и бережнее относиться ко сну.</p></div><div class="hero-art" aria-hidden="true"><div class="sun"></div><div class="hill one"></div><div class="hill two"></div><div class="stem"></div><div class="leaf a"></div><div class="leaf b"></div></div></section>
    <div class="section-heading"><div><div class="eyebrow">Выберите направление</div><h2>С чего начнём?</h2></div><p>Можно возвращаться к разделам в любое время</p></div>
    <div class="grid module-grid">
      <article class="module-card" data-open="screening"><div class="module-top"><div class="module-icon icon-green">▤</div><span class="arrow">↗</span></div><h3>Чек-ап состояния</h3><p>Короткие опросы о тревоге, усталости и качестве сна.</p><span class="card-link">Пройти опрос →</span></article>
      <article class="module-card" data-open="stress"><div class="module-top"><div class="module-icon icon-yellow">✳</div><span class="arrow">↗</span></div><h3>Скорая помощь при стрессе</h3><p>Дыхательные практики, заземление и мышечная релаксация.</p><span class="card-link">Найти опору →</span></article>
      <article class="module-card" data-open="sleep"><div class="module-top"><div class="module-icon icon-blue">☾</div><span class="arrow">↗</span></div><h3>Лаборатория сна</h3><p>Подготовка ко сну, дневник и наблюдение за динамикой.</p><span class="card-link">Наладить режим →</span></article>
      <article class="module-card" data-open="doctor"><div class="module-top"><div class="module-icon icon-pink">♡</div><span class="arrow">↗</span></div><h3>Когда пора к врачу?</h3><p>Тревожные признаки, роли специалистов и телефоны помощи.</p><span class="card-link">Разобраться →</span></article>
    </div>
    <div class="grid lower-grid">
      <section class="panel"><div class="panel-head"><h3>Бережный маршрут</h3><span class="tag">без спешки</span></div><div class="mini-steps"><div class="mini-step"><b>01</b><span>Заметьте,<br>что чувствуете</span></div><div class="mini-step"><b>02</b><span>Выберите один<br>небольшой шаг</span></div><div class="mini-step"><b>03</b><span>Отметьте,<br>что изменилось</span></div></div></section>
      <section class="panel quote-panel"><div class="eyebrow">Напоминание дня</div><p>«Забота о себе — это не награда. Это часть пути».</p><small>Можно начать с малого.</small></section>
    </div>${footerMarkup()}`;
}

function screeningView() {
  if (appState.screening && appState.screening.done) return screeningResultView();
  if (appState.screening) return screeningQuestionView();
  return `<div class="page-intro"><div class="eyebrow">Модуль 01 · самонаблюдение</div><h1>Чек-ап состояния</h1><p class="lead">Выберите опрос, который ближе к вашему запросу. После завершения вы увидите сумму баллов и ориентировочную интерпретацию.</p></div>
    <div class="content-layout"><div class="content-main"><div class="grid choice-grid">
      <button class="choice-card" data-screen="hads"><div class="choice-mark">◌</div><h3>Тревога и настроение</h3><p>Шкала HADS · 14 вопросов о напряжении, тревоге и эмоциональном состоянии.</p><span>Около 4 минут →</span></button>
      <button class="choice-card" data-screen="fatigue"><div class="choice-mark">☼</div><h3>Усталость и истощение</h3><p>Сокращённый опрос из исходного кода · 6 вопросов о нагрузке и восстановлении.</p><span>Около 2 минут →</span></button>
      <button class="choice-card" data-screen="isi"><div class="choice-mark">☾</div><h3>Качество сна</h3><p>Индекс тяжести инсомнии (ISI) · 7 вопросов о трудностях со сном.</p><span>Около 3 минут →</span></button>
    </div></div><aside class="side-info"><div class="panel"><div class="panel-head"><h3>Важно помнить</h3><span>ⓘ</span></div><p style="font-size:11px;line-height:1.7;color:#78847b;margin:0 0 14px">Опросы предназначены для первичного самонаблюдения. Они не ставят диагноз и не определяют необходимость лечения.</p><div class="note">Отвечайте так, как действительно ощущаете себя. Здесь нет правильных или неправильных ответов.</div></div></aside></div>${footerMarkup()}`;
}
function screeningQuestionView() {
  const s = screenings[appState.screening.kind];
  const index = appState.screening.index;
  const total = s.questions.length;
  return `<div class="page-intro"><div class="eyebrow">Модуль 01 · ${s.subtitle}</div><h1>${s.title}</h1><p class="lead">Выберите один вариант ответа, который лучше всего отражает ваше состояние.</p></div>
    <div class="content-layout"><div class="content-main"><section class="question-card"><div class="progress-row"><span>Вопрос ${index+1} из ${total}</span><span>${Math.round((index/total)*100)}% завершено</span></div><div class="progress-track"><div class="progress-fill" style="width:${((index+1)/total)*100}%"></div></div><p class="question-text">${s.questions[index]}</p><div class="answer-list">${s.options.map((label,points)=>`<button class="answer-btn" data-answer="${points}">${points} — ${label}</button>`).join('')}</div><div class="button-row"><button class="btn btn-quiet" data-action="cancel-screen">← Вернуться к выбору</button></div></section></div><aside class="side-info"><div class="panel"><div class="panel-head"><h3>Как это работает</h3><span>✦</span></div><div class="note">${s.note}</div><p style="font-size:10px;color:#97a198;line-height:1.6;margin:13px 0 0">Ваши ответы не отправляются на сервер и не передаются третьим лицам.</p></div></aside></div>${footerMarkup()}`;
}
function screeningResultView() {
  const result = appState.screening;
  const s = screenings[result.kind];
  const [title, description, tone] = s.evaluate(result.score);
  return `<div class="page-intro"><div class="eyebrow">Модуль 01 · результат</div><h1>Вы завершили опрос</h1><p class="lead">Спасибо, что уделили время своему состоянию.</p></div><section class="question-card"><span class="tag">${s.title}</span><div class="result-score"><div class="score-circle">${result.score}<span>баллов</span></div><div class="result-copy"><h3>${title}</h3><p>${description}</p></div></div><div class="note ${tone==='high'?'warning':''}">Это скрининговый результат, а не медицинский диагноз. Интерпретация основана на порогах, заложенных в предоставленном коде. При ухудшении самочувствия обратитесь к специалисту независимо от баллов.</div><div class="button-row"><button class="btn btn-primary" data-action="retry-screen">Пройти ещё раз</button><button class="btn btn-secondary" data-action="cancel-screen">К списку опросов</button></div></section>${footerMarkup()}`;
}

function stressView() {
  if (appState.view === 'stress-exhale') return exhaleView();
  const b = appState.breathing;
  if (b) return breathingView();
  if (appState.groundingStep > 0) return groundingView();
  if (appState.jacobson) return jacobsonView();
  return `<div class="page-intro"><div class="eyebrow">Модуль 02 · вернуться в момент</div><h1>Скорая помощь при стрессе</h1><p class="lead">Выберите практику, которая подходит вам сейчас. Не нужно выполнять упражнения через силу — остановитесь, если почувствуете дискомфорт.</p></div>
    <div class="grid stress-grid">
      <article class="practice-card"><div class="practice-icon">▦</div><h3>Дыхание по квадрату</h3><p>Четыре равных этапа: вдох, пауза, выдох и ещё одна пауза. Три спокойных цикла с таймером.</p><button class="btn btn-primary" data-stress="box">Начать практику →</button></article>
      <article class="practice-card"><div class="practice-icon">〰</div><h3>Удлинённый выдох</h3><p>Мягкий вдох на 4 счёта и спокойный выдох на 6–8. Без задержек и форсирования.</p><button class="btn btn-secondary" data-stress="exhale">Открыть упражнение →</button></article>
      <article class="practice-card"><div class="practice-icon">⌖</div><h3>Заземление 5–4–3–2–1</h3><p>Переключите внимание на то, что видите, ощущаете, слышите и замечаете вокруг.</p><button class="btn btn-secondary" data-stress="grounding">Начать заземление →</button></article>
      <article class="practice-card"><div class="practice-icon">☁</div><h3>Мышечная релаксация</h3><p>Последовательно мягко напрягайте группы мышц и отпускайте напряжение.</p><button class="btn btn-secondary" data-stress="jacobson">Перейти к практике →</button></article>
    </div><div class="note warning" style="margin-top:16px">Дыхательные упражнения не должны вызывать головокружение или нехватку воздуха. Дышите комфортно, не старайтесь сделать вдох глубже, чем вам удобно.</div>${footerMarkup()}`;
}
function breathingView() {
  const b = appState.breathing;
  const labels = ['Вдох', 'Пауза после вдоха', 'Выдох', 'Пауза после выдоха'];
  const label = b.complete ? 'Практика завершена' : labels[b.step];
  const helper = b.complete ? 'Обратите внимание, изменилось ли напряжение в теле.' : 'Дышите спокойно, в своём естественном темпе.';
  return `<div class="page-intro"><div class="eyebrow">Практика · дыхание</div><h1>Дыхание по квадрату</h1><p class="lead">Три цикла по схеме 4–4–4–4. Не задерживайте дыхание, если это неприятно.</p></div><div class="content-layout"><div class="content-main"><div class="timer-card"><div class="eyebrow">Цикл ${b.complete?3:b.cycle} из 3</div><div class="timer-orbit"><div><div class="timer-count">${b.complete?'✓':b.remaining}</div><div class="timer-label">${b.complete?'готово':'секунд'}</div></div></div><h2 style="color:#f4f8f1">${label}</h2><p style="color:#b7c8b7;font-size:12px">${helper}</p>${b.running?'<button class="btn btn-primary" data-action="pause-breath">Пауза</button>':b.complete?'<button class="btn btn-primary" data-action="restart-breath">Повторить</button>':'<button class="btn btn-primary" data-action="start-breath">'+(b.started?'Продолжить':'Начать')+'</button>'}</div></div><aside class="side-info"><div class="panel"><h3>Последовательность</h3><div class="instruction-list">${labels.map((l,i)=>`<div class="instruction-item"><div class="instruction-number">${i+1}</div><div><b>${l} · 4 сек</b><span>${['Неспешно вдохните','Останьтесь в комфортной паузе','Мягко выдохните','Спокойная пауза'][i]}</span></div></div>`).join('')}</div></div></aside></div><div class="button-row"><button class="btn btn-quiet" data-action="back-stress">← Все практики</button></div>${footerMarkup()}`;
}
function startBreathing() {
  const b = appState.breathing;
  if (!b || b.complete || b.running) return;
  b.running = true; b.started = true;
  render();
  timerHandle = setInterval(() => {
    const x = appState.breathing;
    if (!x || !x.running) { stopTimer(); return; }
    x.remaining -= 1;
    if (x.remaining <= 0) {
      x.step += 1;
      if (x.step >= 4) { x.step = 0; x.cycle += 1; }
      if (x.cycle > 3) { x.complete = true; x.running = false; stopTimer(); }
      else x.remaining = 4;
    }
    render();
  }, 1000);
}
function exhaleView() {
  const count = appState.longExhaleCount || 0;
  return `<div class="page-intro"><div class="eyebrow">Практика · дыхание</div><h1>Удлинённый выдох</h1><p class="lead">Мягкое дыхание без задержек. Важно, чтобы ритм оставался комфортным.</p></div><div class="content-layout"><div class="content-main"><section class="question-card"><div class="tag">4–6 спокойных повторов</div><div class="result-score"><div class="score-circle">${count}<span>из 6</span></div><div class="result-copy"><h3>Один мягкий цикл</h3><p>Вдохните через нос примерно на 4 счёта. Затем плавно выдохните через рот или нос на 6–8 счётов.</p></div></div><div class="note">Не нужно набирать слишком много воздуха. Если появляется головокружение, вернитесь к обычному дыханию и сделайте паузу.</div><div class="button-row"><button class="btn btn-primary" data-action="exhale-count">Отметить цикл +1</button><button class="btn btn-secondary" data-action="exhale-reset">Сбросить</button></div></section></div><aside class="side-info"><div class="panel"><h3>Небольшая подсказка</h3><p style="color:#7b877f;font-size:11px;line-height:1.7">Пусть выдох будет чуть длиннее вдоха, но не напряжённым. Не нужно добиваться строгого ритма любой ценой.</p></div></aside></div><div class="button-row"><button class="btn btn-quiet" data-action="back-stress">← Все практики</button></div>${footerMarkup()}`;
}
const groundingPrompts = [
  ['5', 'вещей, которые вы видите', 'Медленно осмотритесь вокруг и отметьте пять предметов, цветов или деталей.'],
  ['4', 'вещи, к которым можете прикоснуться', 'Почувствуйте одежду на коже, опору под ногами, поверхность стола или другой предмет.'],
  ['3', 'звука, которые вы слышите', 'Прислушайтесь к близким и дальним звукам вокруг вас.'],
  ['2', 'запаха, которые вы замечаете', 'Отметьте запахи вокруг или вспомните два приятных запаха.'],
  ['1', 'ощущение во рту или теле', 'Обратите внимание на одно ощущение прямо сейчас — без оценки и попытки его изменить.']
];
function groundingView() {
  const idx = appState.groundingStep - 1;
  if (idx >= 5) return `<div class="page-intro"><div class="eyebrow">Практика · заземление</div><h1>Вы здесь, в настоящем</h1><p class="lead">Практика завершена. Сделайте спокойный вдох и отметьте, что изменилось.</p></div><div class="question-card"><div class="result-score"><div class="score-circle">✓</div><div class="result-copy"><h3>5–4–3–2–1 завершено</h3><p>Спасибо, что уделили себе это время.</p></div></div><button class="btn btn-primary" data-action="back-stress">Вернуться к практикам</button></div>${footerMarkup()}`;
  const [n,title,desc] = groundingPrompts[idx];
  return `<div class="page-intro"><div class="eyebrow">Практика · заземление</div><h1>Техника 5–4–3–2–1</h1><p class="lead">Не спешите. Переходите дальше в своём темпе.</p></div><section class="question-card"><div class="progress-row"><span>Шаг ${idx+1} из 5</span><span>${idx*20}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${(idx+1)*20}%"></div></div><div class="result-score"><div class="score-circle">${n}<span>заметьте</span></div><div class="result-copy"><h3>${title}</h3><p>${desc}</p></div></div><div class="note">Можно просто назвать это про себя. Не нужно писать ответы или делать всё идеально.</div><div class="button-row"><button class="btn btn-primary" data-action="ground-next">${idx===4?'Завершить практику':'Следующий шаг →'}</button><button class="btn btn-quiet" data-action="back-stress">Завершить</button></div></section>${footerMarkup()}`;
}
const jacobsonGroups = ['Стопы и икры', 'Бёдра и ягодицы', 'Живот и поясница', 'Плечи', 'Лицо и челюсти'];
function jacobsonView() {
  const j = appState.jacobson;
  if (j.complete) return `<div class="page-intro"><div class="eyebrow">Практика · расслабление</div><h1>Практика завершена</h1><p class="lead">Побудьте несколько секунд в покое и отметьте ощущения в теле.</p></div><div class="question-card"><div class="result-score"><div class="score-circle">✓</div><div class="result-copy"><h3>Вы прошли все группы мышц</h3><p>Не нужно удерживать напряжение. Позвольте телу отдохнуть.</p></div></div><button class="btn btn-primary" data-action="back-stress">Готово</button></div>${footerMarkup()}`;
  const phaseLabel = j.phase === 'tense' ? 'Мягко напрягите' : 'Полностью расслабьте';
  const seconds = j.phase === 'tense' ? 5 : 12;
  return `<div class="page-intro"><div class="eyebrow">Практика · расслабление</div><h1>Мышечная релаксация</h1><p class="lead">Напряжение должно быть мягким и безболезненным. Если есть боль или ограничения движений, пропустите соответствующую группу мышц.</p></div><div class="content-layout"><div class="content-main"><div class="timer-card"><div class="eyebrow">Группа ${j.index+1} из 5</div><div class="timer-orbit"><div><div class="timer-count">${j.running?j.remaining:'—'}</div><div class="timer-label">${j.running?'секунд':'готовы?'}</div></div></div><h2 style="color:#f4f8f1">${jacobsonGroups[j.index]}</h2><p style="color:#b7c8b7;font-size:12px">${j.running?phaseLabel+' '+jacobsonGroups[j.index].toLowerCase(): 'Сначала — напряжение на 5 секунд, затем расслабление на 12 секунд.'}</p><button class="btn btn-primary" data-action="${j.running?'pause-jacobson':'start-jacobson'}">${j.running?'Пауза':j.started?'Продолжить':'Начать'}</button></div></div><aside class="side-info"><div class="panel"><h3>Последовательность</h3><div class="instruction-list">${jacobsonGroups.map((g,i)=>`<div class="instruction-item"><div class="instruction-number">${i+1}</div><div><b>${g}</b><span>${i===0?'Подтяните пальцы ног на себя, затем отпустите.':i===1?'Мягко напрягите мышцы, затем расслабьте.':i===2?'Слегка напрягите живот, затем отпустите.':i===3?'Поднимите плечи к ушам, затем опустите.':'Мягко зажмурьтесь, затем расслабьте лицо.'}</span></div></div>`).join('')}</div></div></aside></div><div class="button-row"><button class="btn btn-quiet" data-action="back-stress">← Все практики</button></div>${footerMarkup()}`;
}
function startJacobson() {
  const j = appState.jacobson;
  if (!j || j.complete || j.running) return;
  j.running = true; j.started = true;
  render();
  timerHandle = setInterval(() => {
    const x = appState.jacobson;
    if (!x || !x.running) { stopTimer(); return; }
    x.remaining -= 1;
    if (x.remaining <= 0) {
      if (x.phase === 'tense') { x.phase = 'relax'; x.remaining = 12; }
      else {
        x.index += 1;
        if (x.index >= jacobsonGroups.length) { x.complete = true; x.running = false; stopTimer(); }
        else { x.phase = 'tense'; x.remaining = 5; }
      }
    }
    render();
  }, 1000);
}

function sleepView() {
  return `<div class="page-intro"><div class="eyebrow">Модуль 03 · восстановление</div><h1>Лаборатория здорового сна</h1><p class="lead">Небольшие привычки и наблюдения помогают лучше понимать свой сон. Выберите инструмент на сегодня.</p></div>
    <div class="grid choice-grid" style="margin-bottom:17px">
      <button class="choice-card" data-sleep="checklist"><div class="choice-mark">✓</div><h3>Подготовка ко сну</h3><p>Короткий чек-лист вечерних привычек.</p><span>Открыть чек-лист →</span></button>
      <button class="choice-card" data-sleep="diary"><div class="choice-mark">▤</div><h3>Дневник сна</h3><p>Запишите время в постели, пробуждение и качество сна.</p><span>Добавить запись →</span></button>
      <button class="choice-card" data-sleep="efficiency"><div class="choice-mark">◷</div><h3>Эффективность сна</h3><p>Посмотрите соотношение времени сна и времени в постели за 7 записей.</p><span>Посмотреть динамику →</span></button>
      <button class="choice-card" data-sleep="myths"><div class="choice-mark">✧</div><h3>Мифы о сне и препаратах</h3><p>Коротко о влиянии алкоголя и рисках самостоятельного приёма средств.</p><span>Читать материалы →</span></button>
    </div>${footerMarkup()}`;
}
const checklistItems = [
  ['Температура и воздух', 'Проветрите спальню и поддерживайте комфортную, скорее прохладную температуру (в исходном коде указано около 17–19 °C).'],
  ['Свет и экраны', 'За 60–90 минут до сна приглушите яркий свет и включите ночной режим на экранах.'],
  ['Кофеин и никотин', 'Учитывайте стимулирующее действие кофеина во второй половине дня и никотина вечером.'],
  ['Спокойный переход ко сну', 'Выделите немного времени на спокойное занятие без спешки и рабочих задач.'],
  ['Комфортное пространство', 'Подготовьте спальню так, чтобы вам было удобно и ничто не отвлекало.']
];
function sleepChecklistView() {
  const checked = appState.checklist || [];
  const count = checked.length;
  return `<div class="page-intro"><div class="eyebrow">Лаборатория сна · вечерний ритуал</div><h1>Подготовка ко сну</h1><p class="lead">Не стремитесь выполнить всё идеально. Отметьте только те пункты, которые подходят вам сегодня.</p></div><div class="content-layout"><div class="content-main"><section class="question-card"><div class="progress-row"><span>Ваш чек-лист</span><span>${count} из ${checklistItems.length}</span></div><div class="progress-track"><div class="progress-fill" style="width:${count/checklistItems.length*100}%"></div></div><div class="checklist">${checklistItems.map(([t,d],i)=>`<label class="check-row"><input type="checkbox" data-check="${i}" ${checked.includes(i)?'checked':''}><span><b>${t}</b>${d}</span></label>`).join('')}</div><div class="button-row"><button class="btn btn-secondary" data-action="reset-checklist">Сбросить отметки</button></div></section></div><aside class="side-info"><div class="panel"><h3>Напоминание</h3><p style="font-size:11px;line-height:1.7;color:#78847b">Хороший вечерний ритуал — тот, который реалистично повторять. Начните с одного пункта.</p></div></aside></div>${footerMarkup()}`;
}
function sleepDiaryView() {
  const logs = appState.diary.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  return `<div class="page-intro"><div class="eyebrow">Лаборатория сна · наблюдения</div><h1>Дневник сна</h1><p class="lead">Добавьте утреннюю запись. Время сна можно указать приблизительно — важнее регулярность наблюдений.</p></div><div class="diary-layout"><section class="form-card"><h3>Новая запись</h3><form id="sleep-form"><div class="field"><label for="bed-time">Во сколько легли?</label><input id="bed-time" name="bed" type="time" required value="23:00"></div><div class="field"><label for="wake-time">Во сколько проснулись?</label><input id="wake-time" name="wake" type="time" required value="07:00"></div><div class="field"><label for="sleep-hours">Примерная длительность сна (необязательно)</label><input id="sleep-hours" name="hours" type="number" min="0.5" max="24" step="0.1" placeholder="Например, 7.5"><small>Если не заполнять, длительность будет рассчитана по времени в постели.</small></div><div class="field"><label for="sleep-quality">Как вы оцениваете качество сна?</label><div class="range-row"><input id="sleep-quality" name="quality" type="range" min="1" max="5" value="4"><span class="range-value" id="quality-value">4/5</span></div><small>1 — очень плохо · 5 — отлично</small></div><button class="btn btn-primary" type="submit">Сохранить запись</button></form></section><section class="history-card"><div class="panel-head"><h3>Последние записи</h3><span class="tag">${appState.diary.length} всего</span></div>${logs.length?`<div class="log-list">${logs.map(log=>`<div class="log-item"><div><div class="log-date">${formatDate(log.date)}</div><div class="log-meta">${log.bed} → ${log.wake} · ${Number(log.sleep).toFixed(1)} ч</div></div><div style="display:flex;align-items:center;gap:6px"><span class="log-quality">${log.quality}/5</span><button class="icon-button" data-delete-log="${log.id}" aria-label="Удалить запись">×</button></div></div>`).join('')}</div>`:`<div class="empty-state"><div class="empty-icon">☾</div><h3>Записей пока нет</h3><p>После первой записи здесь появится ваша история сна.</p></div>`}</section></div>${footerMarkup()}`;
}
function sleepEfficiencyView() {
  const logs = appState.diary.slice(-7);
  if (logs.length < 7) return `<div class="page-intro"><div class="eyebrow">Лаборатория сна · динамика</div><h1>Эффективность сна</h1><p class="lead">Для расчёта нужны 7 записей в дневнике сна.</p></div><section class="question-card"><div class="result-score"><div class="score-circle">${logs.length}<span>из 7</span></div><div class="result-copy"><h3>Нужно ещё ${7-logs.length} ${pluralRu(7-logs.length,['запись','записи','записей'])}</h3><p>Продолжайте заполнять дневник по утрам. Когда будет 7 записей, здесь появится расчёт.</p></div></div><div class="progress-track"><div class="progress-fill" style="width:${logs.length/7*100}%"></div></div><button class="btn btn-primary" data-sleep="diary">Перейти в дневник</button></section>${footerMarkup()}`;
  const totalSleep = logs.reduce((sum,x)=>sum+Number(x.sleep),0);
  const totalBed = logs.reduce((sum,x)=>sum+Number(x.inBed),0);
  const efficiency = totalBed ? totalSleep/totalBed*100 : 0;
  return `<div class="page-intro"><div class="eyebrow">Лаборатория сна · динамика</div><h1>Эффективность сна</h1><p class="lead">Расчёт по последним семи сохранённым записям дневника.</p></div><div class="content-layout"><div class="content-main"><section class="question-card"><div class="tag">Последние 7 записей</div><div class="result-score"><div class="score-circle">${efficiency.toFixed(0)}<span>%</span></div><div class="result-copy"><h3>Эффективность сна</h3><p>Отношение суммарного времени сна к суммарному времени в постели.</p></div></div><div class="grid mini-steps"><div class="mini-step"><b>${totalSleep.toFixed(1)}</b><span>часов сна</span></div><div class="mini-step"><b>${totalBed.toFixed(1)}</b><span>часов в постели</span></div><div class="mini-step"><b>7</b><span>записей учтено</span></div></div><div class="note" style="margin-top:15px">Показатель полезнее рассматривать в динамике, а не как оценку «хорошо» или «плохо». Сам по себе он не является диагнозом.</div></section></div><aside class="side-info"><div class="panel"><h3>Длительность сна</h3><div class="bar-chart">${logs.map((x,i)=>`<div class="bar-column"><div class="bar" style="height:${Math.max(6,Math.min(100,Number(x.sleep)/12*100))}%"></div><small>${i+1}</small></div>`).join('')}</div><p style="font-size:9px;color:#929d94;margin:22px 0 0">По порядку записей · часы</p></div></aside></div>${footerMarkup()}`;
}
function sleepMythsView() {
  return `<div class="page-intro"><div class="eyebrow">Лаборатория сна · полезно знать</div><h1>Мифы о сне и препаратах</h1><p class="lead">Короткие напоминания из материалов исходного бота. Не используйте их для самостоятельного выбора или отмены лекарств.</p></div><div class="article-grid"><article class="article-card"><div class="article-icon">🍷</div><h3>«Алкоголь помогает выспаться»</h3><p>Алкоголь может ускорять засыпание, но способен фрагментировать сон во второй половине ночи и ухудшать его восстановительные свойства.</p></article><article class="article-card"><div class="article-icon">💊</div><h3>«Снотворное можно подобрать самому»</h3><p>Бесконтрольный приём феназепама, доксиламина и других средств может быть связан с дневной сонливостью, нарушением координации и памяти, привыканием и лекарственными взаимодействиями. Подбор препаратов — задача врача.</p></article></div><div class="note warning" style="margin-top:16px">Не начинайте, не меняйте дозировку и не отменяйте назначенные препараты на основании информации на этом сайте. Обсудите лечение с врачом.</div><div class="button-row"><button class="btn btn-quiet" data-sleep="home">← К лаборатории сна</button></div>${footerMarkup()}`;
}
function doctorView() {
  return `<div class="page-intro"><div class="eyebrow">Модуль 04 · поддержка и маршрутизация</div><h1>Когда пора к врачу?</h1><p class="lead">Информация поможет сориентироваться в тревожных признаках и понять, к какому специалисту можно обратиться.</p></div>
    <div class="content-layout"><div class="content-main"><section class="question-card"><div class="eyebrow" style="color:#b36c5e">Важно · красные флаги</div><h2 style="margin-top:9px">Не откладывайте обращение за помощью</h2><p style="font-size:12px;color:#78847b;line-height:1.65">В исходном боте перечислены следующие признаки:</p><div class="instruction-list"><div class="instruction-item"><div class="instruction-number" style="background:#fae9e5;color:#aa6257">!</div><div><b>Мысли о самоубийстве или намерение причинить себе вред</b><span>Не оставайтесь с этим в одиночестве. Обратитесь за экстренной помощью или к человеку, которому доверяете.</span></div></div><div class="instruction-item"><div class="instruction-number" style="background:#fae9e5;color:#aa6257">!</div><div><b>Необъяснимая потеря веса</b><span>Обсудите изменения состояния с врачом.</span></div></div><div class="instruction-item"><div class="instruction-number" style="background:#fae9e5;color:#aa6257">!</div><div><b>Панические атаки с потерей сознания</b><span>Нужна медицинская оценка, особенно при обмороке.</span></div></div><div class="instruction-item"><div class="instruction-number" style="background:#fae9e5;color:#aa6257">!</div><div><b>Бессонница дольше трёх недель</b><span>Обратитесь к врачу или специалисту по сну.</span></div></div></div><div class="note danger" style="margin-top:15px"><b>При непосредственной угрозе жизни</b> обратитесь в местную экстренную службу. Номера экстренных служб зависят от страны и региона.</div></section>
      <div class="section-heading"><div><div class="eyebrow">Навигация</div><h2>К кому обратиться?</h2></div></div><div class="specialist-list"><details class="specialist-item"><summary>Психолог</summary><p>Помогает с адаптацией, стрессом, коммуникациями и немедицинским консультированием. Не ставит медицинские диагнозы и не назначает лекарства.</p></details><details class="specialist-item"><summary>Клинический психолог</summary><p>Специализируется на психодиагностике и психологической помощи в контексте здоровья, в том числе при стрессовых и психосоматических состояниях. Не назначает медикаменты.</p></details><details class="specialist-item"><summary>Психотерапевт</summary><p>Специалист, который проводит психотерапевтическую работу. Врач-психотерапевт также может оценивать состояние с медицинской точки зрения.</p></details><details class="specialist-item"><summary>Психиатр</summary><p>Врач, который проводит медицинскую диагностику психических расстройств, исключает другие причины симптомов и при необходимости назначает медикаментозное лечение.</p></details></div>
      </div><aside class="side-info"><div class="panel"><h3>Горячие линии из исходного кода</h3><p style="font-size:10px;line-height:1.6;color:#78847b">Контакты ниже относятся к России. Перед публикацией замените их на проверенные контакты для страны, в которой будет работать сайт.</p><div class="hotline-card"><div><strong>МЧС России · психологическая помощь</strong><span>Контакт указан в исходном боте</span></div><a href="tel:+74959895050">+7 495 989‑50‑50</a></div><div class="hotline-card"><div><strong>Экстренная помощь РФ</strong><span>Номер из исходного кода</span></div><a href="tel:112">112 / 103</a></div><div class="note warning" style="margin-top:12px">Не полагайтесь на этот список при экстренной ситуации за пределами РФ. Используйте местный номер экстренной помощи.</div></div></aside></div>${footerMarkup()}`;
}
function pluralRu(n, words) { const a=n%10,b=n%100; if(a===1&&b!==11)return words[0]; if(a>=2&&a<=4&&(b<12||b>14))return words[1]; return words[2]; }

function contentView() {
  switch(appState.view) {
    case 'screening': return screeningView();
    case 'stress':
    case 'stress-exhale': return stressView();
    case 'sleep': return sleepView();
    case 'sleep-checklist': return sleepChecklistView();
    case 'sleep-diary': return sleepDiaryView();
    case 'sleep-efficiency': return sleepEfficiencyView();
    case 'sleep-myths': return sleepMythsView();
    case 'doctor': return doctorView();
    default: return homeView();
  }
}
function render() {
  const app = document.getElementById('app');
  app.innerHTML = `<div class="app-shell">${sidebarMarkup()}<main class="main-area">${topbarMarkup()}${contentView()}</main></div>${mobileNavMarkup()}${appState.accepted?'':agreementModal()}`;
  const side = document.getElementById('sidebar');
  // Keep the mobile menu closed after each navigation render.
  if (side) side.classList.remove('open');
  const quality = document.getElementById('sleep-quality');
  if (quality) quality.addEventListener('input', () => { const out=document.getElementById('quality-value'); if(out)out.textContent=quality.value+'/5'; });
}
function agreementModal() {
  return `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="agreement-title"><div class="modal-mark">т.</div><div class="eyebrow">Перед началом</div><h2 id="agreement-title">Добро пожаловать в АнтиВыгорание</h2><p style="font-size:12px;line-height:1.6;color:#77837a">Пожалуйста, ознакомьтесь с важной информацией перед использованием сайта.</p><div class="terms-box"><b>Информационный характер.</b> Материалы сайта предназначены для самообразования и самонаблюдения. Они не являются медицинской консультацией, не ставят диагнозы и не заменяют очную помощь врача.<br><br><b>Экстренные ситуации.</b> При непосредственной угрозе жизни, мыслях о причинении вреда себе или другим обратитесь за срочной помощью в местные экстренные службы и к человеку, которому доверяете.<br><br><b>Локальное хранение.</b> Записи дневника сохраняются в локальном хранилище браузера на вашем устройстве. Очистка данных браузера может удалить их.</div><label class="modal-check"><input id="agreement-check" type="checkbox"><span>Я ознакомился(ась) с информацией и понимаю, что сайт не заменяет медицинскую помощь.</span></label><button class="btn btn-primary" style="width:100%" data-action="accept" disabled id="accept-button">Продолжить</button><p style="font-size:9px;color:#a0aaa2;line-height:1.5;margin:13px 0 0">Это базовый информационный экран. Перед публичным запуском замените его полноценным пользовательским соглашением и политикой конфиденциальности.</p></section></div>`;
}

// Global interactions

document.addEventListener('click', (event) => {
  const target = event.target.closest('button, [data-open], [data-nav], [data-screen], [data-stress], [data-sleep], [data-action], [data-delete-log]');
  if (!target) return;
  if (target.dataset.nav) { setView(target.dataset.nav); return; }
  if (target.dataset.open) { setView(target.dataset.open); return; }
  if (target.dataset.screen) {
    appState.screening = { kind: target.dataset.screen, index: 0, score: 0, done: false };
    appState.answers = [];
    render(); return;
  }
  if (target.dataset.stress) {
    const which = target.dataset.stress;
    if (which === 'box') appState.breathing = { cycle:1, step:0, remaining:4, running:false, started:false, complete:false };
    if (which === 'exhale') { appState.longExhaleCount=0; appState.view='stress-exhale'; render(); return; }
    if (which === 'grounding') appState.groundingStep = 1;
    if (which === 'jacobson') appState.jacobson = { index:0, phase:'tense', remaining:5, running:false, started:false, complete:false };
    render(); return;
  }
  if (target.dataset.sleep) {
    const which = target.dataset.sleep;
    const map = {home:'sleep', checklist:'sleep-checklist', diary:'sleep-diary', efficiency:'sleep-efficiency', myths:'sleep-myths'};
    setView(map[which] || 'sleep'); return;
  }
  if (target.dataset.answer !== undefined) {
    const s = screenings[appState.screening.kind];
    const points = Number(target.dataset.answer);
    appState.screening.score += points;
    appState.answers.push(points);
    appState.screening.index += 1;
    if (appState.screening.index >= s.questions.length) appState.screening.done = true;
    render(); return;
  }
  if (target.dataset.deleteLog) {
    appState.diary = appState.diary.filter(x => x.id !== target.dataset.deleteLog);
    saveState(); render(); showToast('Запись удалена'); return;
  }
  const action = target.dataset.action;
  if (!action) return;
  switch(action) {
    case 'toggle-menu': document.getElementById('sidebar')?.classList.toggle('open'); break;
    case 'accept':
      if (!document.getElementById('agreement-check')?.checked) return;
      appState.accepted = true; saveState(); render(); break;
    case 'cancel-screen': appState.screening=null; render(); break;
    case 'retry-screen': appState.screening={kind:appState.screening.kind,index:0,score:0,done:false}; appState.answers=[]; render(); break;
    case 'back-stress': setView('stress'); break;
    case 'start-breath': startBreathing(); break;
    case 'pause-breath': stopTimer(); appState.breathing.running=false; render(); break;
    case 'restart-breath': appState.breathing={cycle:1,step:0,remaining:4,running:false,started:false,complete:false}; render(); break;
    case 'exhale-count': appState.longExhaleCount=Math.min(6,(appState.longExhaleCount||0)+1); render(); break;
    case 'exhale-reset': appState.longExhaleCount=0; render(); break;
    case 'ground-next': appState.groundingStep += 1; render(); break;
    case 'start-jacobson': startJacobson(); break;
    case 'pause-jacobson': stopTimer(); appState.jacobson.running=false; render(); break;
    case 'reset-checklist': appState.checklist=[]; saveState(); render(); break;
  }
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'agreement-check') {
    const button=document.getElementById('accept-button'); if(button)button.disabled=!event.target.checked;
  }
  if (event.target.matches('[data-check]')) {
    const index=Number(event.target.dataset.check);
    const set=new Set(appState.checklist||[]);
    if(event.target.checked)set.add(index);else set.delete(index);
    appState.checklist=[...set].sort((a,b)=>a-b); saveState(); render();
  }
});

document.addEventListener('submit', (event) => {
  if(event.target.id!=='sleep-form')return;
  event.preventDefault();
  const form=new FormData(event.target);
  const bed=String(form.get('bed')||''); const wake=String(form.get('wake')||'');
  const quality=Number(form.get('quality'));
  if(!bed||!wake){showToast('Укажите время отхода ко сну и пробуждения');return;}
  const toMin=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
  let inBedMin=toMin(wake)-toMin(bed); if(inBedMin<=0)inBedMin+=1440;
  const inBed=inBedMin/60;
  const rawHours=String(form.get('hours')||'').trim().replace(',','.');
  let sleep=rawHours?Number(rawHours):inBed;
  if(!Number.isFinite(sleep)||sleep<=0||sleep>24){showToast('Проверьте длительность сна');return;}
  sleep=Math.min(sleep,inBed);
  const entry={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),date:todayISO(),bed,wake,inBed:Number(inBed.toFixed(2)),sleep:Number(sleep.toFixed(2)),quality};
  appState.diary.push(entry); saveState(); render(); showToast('Запись сохранена');
});

render();
