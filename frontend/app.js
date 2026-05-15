/* Patrick's Caddy — frontend logic */

const API_URL = '/api/caddie';

// ── Club data ─────────────────────────────────────────────────
const CLUBS_KEY = 'sassy_caddie_clubs';

const DEFAULT_CLUBS = [
  { name: 'Driver',  yards: 210 },
  { name: '3-wood',  yards: 190 },
  { name: '5-wood',  yards: 175 },
  { name: '3-iron',  yards: 170 },
  { name: '4-iron',  yards: 160 },
  { name: '5-iron',  yards: 150 },
  { name: '6-iron',  yards: 140 },
  { name: '7-iron',  yards: 130 },
  { name: '8-iron',  yards: 118 },
  { name: '9-iron',  yards: 105 },
  { name: 'PW',      yards:  90 },
  { name: '58°',     yards:  70 },
  { name: 'Putter',  yards:   0 },
];

function getClubs() {
  try {
    const stored = localStorage.getItem(CLUBS_KEY);
    return stored ? JSON.parse(stored) : DEFAULT_CLUBS;
  } catch {
    return DEFAULT_CLUBS;
  }
}

function saveClubs(clubs) {
  localStorage.setItem(CLUBS_KEY, JSON.stringify(clubs));
}

function clubsAsDict(clubs) {
  const dict = {};
  clubs.forEach(c => { if (c.yards > 0) dict[c.name] = c.yards; });
  return dict;
}

// ── DOM refs ──────────────────────────────────────────────────
const caddieBtn         = document.getElementById('caddie-btn');
const btnLabel          = document.getElementById('btn-label');
const iconMic           = document.getElementById('icon-mic');
const iconSpin          = document.getElementById('icon-spin');
const iconSpeak         = document.getElementById('icon-speak');
const statusDot         = document.getElementById('status-dot');
const listeningText     = document.getElementById('listening-text');
const interimText       = document.getElementById('interim-text');
const idleCard          = document.getElementById('idle-card');
const transcriptWrapper = document.getElementById('transcript-wrapper');
const transcriptText    = document.getElementById('transcript-text');
const loadingCard       = document.getElementById('loading-card');
const responseCard      = document.getElementById('response-card');
const responseText      = document.getElementById('response-text');
const errorCard         = document.getElementById('error-card');
const errorTextEl       = document.getElementById('error-text');
const toggleClubs       = document.getElementById('toggle-clubs');
const clubsPanel        = document.getElementById('clubs-panel');
const editBagBtn        = document.getElementById('edit-bag-btn');
const editModal         = document.getElementById('edit-modal');
const modalBackdrop     = document.getElementById('modal-backdrop');
const modalSheet        = document.getElementById('modal-sheet');
const closeModalBtn     = document.getElementById('close-modal');
const cancelEdit        = document.getElementById('cancel-edit');
const saveEdit          = document.getElementById('save-edit');
const clubEditList      = document.getElementById('club-edit-list');

// ── State ────────────────────────────────────────────────────
const State = { IDLE: 'idle', LISTENING: 'listening', PROCESSING: 'processing', SPEAKING: 'speaking' };
let appState   = State.IDLE;
let recognition = null;
const synth    = window.speechSynthesis;
let voices     = [];
let ttsKeepAlive = null;

function loadVoices() { voices = synth.getVoices(); }
loadVoices();
if (typeof synth.onvoiceschanged !== 'undefined') synth.onvoiceschanged = loadVoices;

// ── State machine ─────────────────────────────────────────────
function setState(next) {
  appState = next;

  caddieBtn.className = [
    'caddie-btn relative flex items-center justify-center rounded-full focus:outline-none',
    next !== State.IDLE ? next : '',
  ].filter(Boolean).join(' ');

  const cfg = {
    [State.IDLE]:       { label: 'Speak Yer Mind', dot: '#2a1e3a', listen: false, mic: true,  spin: false, speak: false, disabled: false },
    [State.LISTENING]:  { label: 'Aye, gaun...',  dot: '#f85149', listen: true,  mic: true,  spin: false, speak: false, disabled: false },
    [State.PROCESSING]: { label: "Haudin' on...", dot: '#d29922', listen: false, mic: false, spin: true,  speak: false, disabled: true  },
    [State.SPEAKING]:   { label: 'Seumas Speaks', dot: '#9a6eb8', listen: false, mic: false, spin: false, speak: true,  disabled: false },
  }[next];

  btnLabel.textContent             = cfg.label;
  statusDot.style.backgroundColor  = cfg.dot;
  listeningText.style.opacity      = cfg.listen ? '1' : '0';
  iconMic.classList.toggle('hidden',  !cfg.mic);
  iconSpin.classList.toggle('hidden', !cfg.spin);
  iconSpeak.classList.toggle('hidden',!cfg.speak);
  caddieBtn.disabled               = cfg.disabled;
}

// ── UI helpers ────────────────────────────────────────────────
function reflow(el) { void el.offsetHeight; }

function hideAll() {
  [idleCard, loadingCard, responseCard, errorCard].forEach(el => {
    el.style.display = 'none';
    el.classList.remove('animate-fade-in', 'animate-slide-up');
  });
  transcriptWrapper.style.display = 'none';
  transcriptWrapper.classList.remove('animate-slide-up');
}

function showTranscript(text) {
  transcriptText.textContent = text;
  transcriptWrapper.style.display = 'none';
  transcriptWrapper.classList.remove('animate-slide-up');
  reflow(transcriptWrapper);
  transcriptWrapper.style.display = 'flex';
  transcriptWrapper.classList.add('animate-slide-up');
}

function showLoading() {
  loadingCard.style.display = 'none';
  loadingCard.classList.remove('animate-fade-in');
  reflow(loadingCard);
  loadingCard.style.display = 'block';
  loadingCard.classList.add('animate-fade-in');
}

function showResponse(text) {
  loadingCard.style.display = 'none';
  responseText.textContent = text;
  responseCard.style.display = 'none';
  responseCard.classList.remove('animate-slide-up');
  reflow(responseCard);
  responseCard.style.display = 'block';
  responseCard.classList.add('animate-slide-up');
}

function showError(msg) {
  hideAll();
  errorTextEl.textContent = msg;
  reflow(errorCard);
  errorCard.style.display = 'block';
  errorCard.classList.add('animate-fade-in');
}

// ── Club panel ─────────────────────────────────────────────────
function renderClubPanel() {
  const clubs = getClubs();
  clubsPanel.innerHTML = '';
  clubs.forEach(c => {
    const chip = document.createElement('div');
    chip.className = 'club-chip';
    chip.textContent = c.yards > 0 ? `${c.name}\n${c.yards}y` : `${c.name}\n—`;
    chip.style.whiteSpace = 'pre-line';
    clubsPanel.appendChild(chip);
  });
}

// ── Edit modal ─────────────────────────────────────────────────
function openEditModal() {
  const clubs = getClubs();
  clubEditList.innerHTML = '';

  clubs.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-3 py-2 border-b border-[#1a2718]';
    row.innerHTML = `
      <span class="text-[#d4c8a8] text-sm font-semibold tracking-wide w-20 cinzel">${c.name}</span>
      <div class="flex items-center gap-2 flex-1 justify-end">
        <input
          type="number"
          data-index="${i}"
          value="${c.yards}"
          min="0"
          max="400"
          class="club-yard-input w-20 bg-[#0a0c10] border border-[#1a1e2a] rounded-lg px-3 py-2 text-[#e8dfc8] text-sm text-right focus:outline-none focus:border-[#c9a84c]"
        />
        <span class="text-[#4a3a28] text-xs cinzel">yds</span>
      </div>
    `;
    clubEditList.appendChild(row);
  });

  editModal.style.display = 'flex';
  reflow(modalSheet);
  modalSheet.classList.add('modal-open');
}

function closeEditModal() {
  modalSheet.classList.remove('modal-open');
  setTimeout(() => { editModal.style.display = 'none'; }, 250);
}

function saveEditedClubs() {
  const clubs = getClubs();
  const inputs = clubEditList.querySelectorAll('.club-yard-input');
  inputs.forEach(input => {
    const i = parseInt(input.dataset.index, 10);
    const val = parseInt(input.value, 10);
    if (!isNaN(i) && !isNaN(val) && val >= 0 && val <= 400) {
      clubs[i].yards = val;
    }
  });
  saveClubs(clubs);
  renderClubPanel();
  closeEditModal();
}

// Modal event listeners
editBagBtn.addEventListener('click', openEditModal);
closeModalBtn.addEventListener('click', closeEditModal);
cancelEdit.addEventListener('click', closeEditModal);
saveEdit.addEventListener('click', saveEditedClubs);
modalBackdrop.addEventListener('click', closeEditModal);

// ── Speech Recognition ────────────────────────────────────────
function buildRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;

  const r = new SR();
  r.continuous      = false;
  r.interimResults  = true;
  r.lang            = 'en-US';
  r.maxAlternatives = 1;

  r.onstart = () => setState(State.LISTENING);

  r.onresult = (e) => {
    const results = Array.from(e.results);
    const text    = results.map(res => res[0].transcript).join('');
    interimText.textContent = text || 'Listening…';

    if (results[results.length - 1].isFinal) {
      r.stop();
      handleFinalTranscript(text.trim());
    }
  };

  r.onerror = (e) => {
    const msgs = {
      'not-allowed': 'Mic access denied — tap Allow when the browser asks.',
      'no-speech':   "Didn't catch that. Tap again and speak clearly.",
      'network':     'Network error during voice recognition.',
      'aborted':     null,
    };
    const msg = msgs[e.error] ?? `Voice error: ${e.error}`;
    if (msg) showError(msg);
    setState(State.IDLE);
  };

  r.onend = () => {
    if (appState === State.LISTENING) setState(State.IDLE);
  };

  return r;
}

// ── Core flow ─────────────────────────────────────────────────
function handleFinalTranscript(text) {
  if (!text) {
    showError("Didn't catch anything. Tap and speak clearly.");
    setState(State.IDLE);
    return;
  }
  hideAll();
  showTranscript(text);
  showLoading();
  setState(State.PROCESSING);
  fetchAdvice(text);
}

async function fetchAdvice(transcript) {
  try {
    const res = await fetch(API_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ transcript, clubs: clubsAsDict(getClubs()) }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `Server error ${res.status}`);
    }

    const { advice } = await res.json();
    showResponse(advice);
    speakText(advice);

  } catch (err) {
    showError(err.message || 'Hamish went dark. Check your connection and API key.');
    setState(State.IDLE);
  }
}

// ── Text-to-Speech ────────────────────────────────────────────
function speakText(text) {
  synth.cancel();
  if (ttsKeepAlive) { clearInterval(ttsKeepAlive); ttsKeepAlive = null; }

  const utt    = new SpeechSynthesisUtterance(text);
  utt.lang     = 'en-US';
  utt.rate     = 0.91;
  utt.pitch    = 0.80;
  utt.volume   = 1.0;

  const preferred = ['Daniel', 'Google US English Male', 'Fred', 'Ralph', 'Bruce'];
  const voice = voices.find(v => preferred.some(p => v.name.includes(p)))
             ?? voices.find(v => v.lang.startsWith('en') && v.name.toLowerCase().includes('male'))
             ?? voices.find(v => v.lang.startsWith('en-US'))
             ?? voices.find(v => v.lang.startsWith('en'))
             ?? null;
  if (voice) utt.voice = voice;

  const onDone = () => {
    if (ttsKeepAlive) { clearInterval(ttsKeepAlive); ttsKeepAlive = null; }
    setState(State.IDLE);
  };

  utt.onend   = onDone;
  utt.onerror = onDone;

  setState(State.SPEAKING);
  synth.speak(utt);

  ttsKeepAlive = setInterval(() => {
    if (!synth.speaking) { clearInterval(ttsKeepAlive); ttsKeepAlive = null; return; }
    synth.pause();
    synth.resume();
  }, 10000);
}

// ── Button interactions ───────────────────────────────────────
function handleCaddiePress() {
  if (appState === State.PROCESSING) return;

  if (appState === State.SPEAKING) {
    synth.cancel();
    setState(State.IDLE);
    return;
  }

  if (appState === State.LISTENING) {
    recognition?.abort();
    setState(State.IDLE);
    return;
  }

  interimText.textContent = 'Listening…';
  recognition = buildRecognition();

  if (!recognition) {
    showError('Speech recognition not supported. Use Chrome on Android.');
    return;
  }

  try {
    recognition.start();
  } catch (e) {
    showError('Could not start mic. Is another app using it?');
  }
}

let touchHandled = false;

caddieBtn.addEventListener('touchend', (e) => {
  e.preventDefault();
  touchHandled = true;
  handleCaddiePress();
  setTimeout(() => { touchHandled = false; }, 500);
}, { passive: false });

caddieBtn.addEventListener('click', () => {
  if (touchHandled) return;
  handleCaddiePress();
});

// ── Club panel toggle ─────────────────────────────────────────
toggleClubs.addEventListener('click', () => {
  const isHidden = clubsPanel.style.display === 'none' || clubsPanel.style.display === '';
  clubsPanel.style.display = isHidden ? 'grid' : 'none';
  toggleClubs.textContent   = isHidden ? '▴ Club Yardages' : '▾ Club Yardages';
});

// ── Init ──────────────────────────────────────────────────────
renderClubPanel();
setInterval(() => fetch('/health').catch(() => {}), 4 * 60 * 1000);
