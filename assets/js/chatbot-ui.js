/**
 * Project Intelligence — Chatbot UI
 * Floating animated robot button, chat modal with bot avatars,
 * full-screen on mobile, light/dark theme compatible.
 *
 * Features: structured-card responses, conversation persistence across page
 * navigation (sessionStorage), new-chat reset, per-message copy, jump-to-latest,
 * a one-time discovery nudge, and animated card bars.
 * Author: Ajaykumar K
 */

// Inline robot SVG with animation hooks:
//   .pi-head        → head group (tilt/wiggle)
//   .pi-eye         → idle eye rects (blink)
//   .pi-eye-group-l/r → eye wrapper groups (cursor tracking via translate)
//   .pi-eye-idle    → shown in default state, hidden when .is-open
//   .pi-eye-happy   → arc eyes, shown when .is-open
//   .pi-cheek       → blush circles, fade in on hover / open
//   .pi-mouth-neutral/.pi-mouth-open → expression mouth paths
//   .pi-arm-r       → right arm; piArmWave when .is-waving, piArmCarry when .is-hatting
//   .pi-hat         → hard-hat group; piHatPlace (lifted onto head) when .is-hatting
//   .pi-body        → body
function piIconSVG(extraClass) {
  return '' +
    '<svg class="pi-bot-svg ' + (extraClass || '') + '" viewBox="360 165 310 700" fill="none" overflow="visible" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<defs>' +
    '<radialGradient id="piHeadGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(465 270) rotate(70) scale(245)">' +
    '<stop offset="0" stop-color="#00C8E0"/><stop offset="0.45" stop-color="#0090C8"/><stop offset="0.78" stop-color="#0055A8"/><stop offset="1" stop-color="#003080"/>' +
    '</radialGradient>' +
    '<linearGradient id="piBodyGrad" x1="408" y1="460" x2="620" y2="845" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#00B8D4"/><stop offset="0.43" stop-color="#0077CC"/><stop offset="1" stop-color="#003DA6"/>' +
    '</linearGradient>' +
    '<linearGradient id="piEyeGrad" x1="460" y1="333" x2="565" y2="375" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#B8F0FF"/>' +
    '</linearGradient>' +
    '<linearGradient id="piHatGrad" x1="415" y1="173" x2="610" y2="270" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#FDE68A"/><stop offset="1" stop-color="#D97706"/>' +
    '</linearGradient>' +
    '<linearGradient id="piArmGrad" x1="578" y1="488" x2="640" y2="648" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="#2AA8E8"/><stop offset="1" stop-color="#0A6CB8"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<g class="pi-bot-root">' +
    // Right arm — tucked behind the body at rest (it is drawn BEFORE the body,
    // so the body silhouette hides it). The wave / hat animations rotate it out
    // from the shoulder (view-box pivot 588,505) so it sweeps up beside the head.
    '<g class="pi-arm-r">' +
    '<rect x="571" y="500" width="34" height="134" rx="17" fill="url(#piArmGrad)"/>' +
    '<ellipse cx="588" cy="642" rx="28" ry="30" fill="#36ABEE"/>' +
    '<ellipse cx="579" cy="633" rx="9" ry="12" fill="#FFFFFF" opacity="0.22"/>' +
    '</g>' +
    '<path class="pi-body" d="M407 506C407 484 414 465 427 453L512 542L596 453C610 466 617 486 617 508V724C617 789 571 833 512 833C453 833 407 789 407 724V506Z" fill="url(#piBodyGrad)"/>' +
    '<ellipse cx="469" cy="575" rx="42" ry="98" fill="#007AB5" opacity="0.18"/>' +
    '<g class="pi-head">' +
    '<circle cx="512" cy="352" r="108" fill="url(#piHeadGrad)"/>' +
    '<circle class="pi-cheek" cx="440" cy="388" r="28" fill="#FF8896"/>' +
    '<circle class="pi-cheek" cx="584" cy="388" r="28" fill="#FF8896"/>' +
    '<g class="pi-eye-group-l">' +
    '<rect class="pi-eye pi-eye-idle" x="466" y="328" width="22" height="42" rx="11" fill="url(#piEyeGrad)"/>' +
    '<path class="pi-eye-happy" d="M460 355 Q477 338 494 355" fill="none" stroke="url(#piEyeGrad)" stroke-width="7" stroke-linecap="round"/>' +
    '</g>' +
    '<g class="pi-eye-group-r">' +
    '<rect class="pi-eye pi-eye-idle" x="536" y="328" width="22" height="42" rx="11" fill="url(#piEyeGrad)"/>' +
    '<path class="pi-eye-happy" d="M530 355 Q547 338 564 355" fill="none" stroke="url(#piEyeGrad)" stroke-width="7" stroke-linecap="round"/>' +
    '</g>' +
    '<path class="pi-mouth-neutral" d="M490 395 Q512 408 534 395" fill="none" stroke="url(#piEyeGrad)" stroke-width="5" stroke-linecap="round"/>' +
    '<path class="pi-mouth-open" d="M485 391 Q512 416 539 391" fill="none" stroke="url(#piEyeGrad)" stroke-width="6" stroke-linecap="round"/>' +
    '<ellipse cx="472" cy="296" rx="67" ry="42" fill="#FFFFFF" opacity="0.12"/>' +
    '</g>' +
    '<g class="pi-hat">' +
    '<path d="M416 265 Q420 183 512 172 Q604 183 608 265Z" fill="url(#piHatGrad)"/>' +
    '<rect x="397" y="259" width="230" height="22" rx="11" fill="url(#piHatGrad)"/>' +
    '<rect x="500" y="175" width="24" height="10" rx="5" fill="#92400E" opacity="0.65"/>' +
    '<ellipse cx="512" cy="270" rx="88" ry="7" fill="#92400E" opacity="0.22"/>' +
    '</g>' +
    '</g>' +
    '</svg>';
}

// Small inline icons
const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

class ChatbotUI {
  constructor() {
    this.engine = new ChatbotEngine();
    this.messages = [];          // [{ isUser, text? , html? }]
    this.lastSuggestions = [];
    this.isOpen = false;

    // sessionStorage = survives in-tab page navigation, clears on tab close.
    // The nudge "seen" flag uses localStorage so it never re-nags.
    this.KEY = {
      hist: 'prdb_chat_history',
      open: 'prdb_chat_open',
      sugg: 'prdb_chat_suggestions',
      nudge: 'prdb_chat_nudge_seen'
    };

    this.init();
  }

  init() {
    this.createFloatingButton();
    this.createChatContainer();
    this.attachEventListeners();
    this.restore();
    this.maybeShowNudge();
  }

  // ==================== FLOATING BUTTON ====================
  createFloatingButton() {
    const button = document.createElement('button');
    button.id = 'chatbot-floating-btn';
    button.className = 'chatbot-floating-btn';
    button.setAttribute('aria-label', 'Open Project Intelligence chat');
    button.title = 'Project Intelligence';
    button.innerHTML = piIconSVG('pi-float-icon') + '<span class="pi-nudge-dot" aria-hidden="true"></span>';
    document.body.appendChild(button);
  }

  // ==================== CHAT CONTAINER ====================
  createChatContainer() {
    const container = document.createElement('div');
    container.id = 'chatbot-container';
    container.className = 'chatbot-container';
    container.setAttribute('role', 'dialog');
    container.setAttribute('aria-label', 'Project Intelligence chat');
    container.innerHTML =
      '<div class="chatbot-modal">' +
      '  <div class="chatbot-header">' +
      '    <div class="chatbot-title">' +
      '      <div class="chatbot-icon">' + piIconSVG('pi-header-icon') + '</div>' +
      '      <div>' +
      '        <h3>Project Intelligence</h3>' +
      '        <span class="chatbot-subtitle">iFluids project assistant</span>' +
      '      </div>' +
      '    </div>' +
      '    <div class="chatbot-header-actions">' +
      '      <button class="chatbot-icon-btn" id="chatbot-newchat-btn" aria-label="Start a new chat" title="New chat">' +
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
      '      </button>' +
      '      <button class="chatbot-icon-btn chatbot-close-btn" id="chatbot-close-btn" aria-label="Close chat" title="Close">' +
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '      </button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="chatbot-body">' +
      '    <div class="chatbot-messages" id="chatbot-messages" role="log" aria-live="polite" aria-relevant="additions"></div>' +
      '    <button class="chatbot-jump" id="chatbot-jump" type="button" aria-label="Jump to latest message">' +
      '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg>' +
      '      Latest' +
      '    </button>' +
      '  </div>' +
      '  <div class="chatbot-suggestions" id="chatbot-suggestions"></div>' +
      '  <div class="chatbot-input-area">' +
      '    <input type="text" id="chatbot-input" class="chatbot-input" placeholder="Ask about projects, budgets, employees..." autocomplete="off" />' +
      '    <button class="chatbot-send-btn" id="chatbot-send-btn" aria-label="Send message">' +
      '      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>' +
      '    </button>' +
      '  </div>' +
      '</div>';
    document.body.appendChild(container);
  }

  // ==================== EVENT LISTENERS ====================
  attachEventListeners() {
    document.getElementById('chatbot-floating-btn').addEventListener('click', () => this.toggleChat());
    document.getElementById('chatbot-close-btn').addEventListener('click', () => this.closeChat());
    document.getElementById('chatbot-newchat-btn').addEventListener('click', () => this.clearChat());
    document.getElementById('chatbot-send-btn').addEventListener('click', () => this.sendMessage());
    document.getElementById('chatbot-jump').addEventListener('click', () => this.scrollToBottom(true));

    document.getElementById('chatbot-input').addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Track scroll position to show/hide the jump-to-latest button.
    document.getElementById('chatbot-messages').addEventListener('scroll', () => this.updateJump(), { passive: true });

    // Close on outside click (desktop only — mobile is full-screen).
    // composedPath() is captured at dispatch so clicks on elements re-rendered
    // during their own handler (e.g. suggestion chips) still count as "inside".
    document.addEventListener('click', (e) => {
      if (window.innerWidth < 768) return;
      if (!this.isOpen) return;
      const container = document.getElementById('chatbot-container');
      const floatingBtn = document.getElementById('chatbot-floating-btn');
      const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
      const insideChat = path.includes(container) || path.includes(floatingBtn) ||
        (container && container.contains(e.target)) ||
        (floatingBtn && floatingBtn.contains(e.target));
      if (!insideChat) this.closeChat();
    });

    // Close on Escape
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.closeChat();
    });

    // Cross-tab data sync: refresh engine cache if dashboard data changes elsewhere.
    window.addEventListener('storage', (e) => {
      if (!e.key || /^prdb_(projects|manhours|expenses|employees)$/.test(e.key)) {
        this.engine.reload();
      }
    });

    this.piInitInteractions();
  }

  // ==================== PERSISTENCE ====================
  save() {
    try {
      sessionStorage.setItem(this.KEY.hist, JSON.stringify(this.messages));
      sessionStorage.setItem(this.KEY.sugg, JSON.stringify(this.lastSuggestions || []));
    } catch (e) { /* quota / disabled — non-fatal */ }
  }

  persistOpen() {
    try { sessionStorage.setItem(this.KEY.open, this.isOpen ? '1' : '0'); } catch (e) {}
  }

  restore() {
    let hist = [];
    try { hist = JSON.parse(sessionStorage.getItem(this.KEY.hist) || '[]'); } catch (e) {}

    if (Array.isArray(hist) && hist.length) {
      this.messages = hist;
      hist.forEach(m => m.isUser ? this.renderUser(m.text) : this.renderBot(m.html, { restore: true, card: !!m.card }));

      let sugg = [];
      try { sugg = JSON.parse(sessionStorage.getItem(this.KEY.sugg) || '[]'); } catch (e) {}
      this.lastSuggestions = sugg;
      this.renderSuggestions(sugg, true);

      this.scrollToBottom();
    }

    if (sessionStorage.getItem(this.KEY.open) === '1') {
      this.openChat(true);
    }
  }

  // ==================== OPEN / CLOSE ====================
  toggleChat() {
    this.isOpen ? this.closeChat() : this.openChat();
  }

  openChat(restoring) {
    this.isOpen = true;
    document.getElementById('chatbot-container').classList.add('open');
    document.getElementById('chatbot-floating-btn').classList.add('chat-open');
    this.dismissNudge(); // opening implies discovery
    this.persistOpen();
    var floatSvg = document.querySelector('#chatbot-floating-btn .pi-bot-svg');
    if (floatSvg) {
      floatSvg.classList.add('is-open');
      floatSvg.classList.remove('is-waving', 'is-hatting');
    }
    this._botBusy = false;

    if (this.messages.length === 0) {
      this.showWelcomeMessage();
    }

    requestAnimationFrame(() => this.updateJump());

    if (!restoring) {
      setTimeout(() => {
        if (window.innerWidth >= 768) document.getElementById('chatbot-input').focus();
      }, 300);
    }
  }

  closeChat() {
    this.isOpen = false;
    document.getElementById('chatbot-container').classList.remove('open');
    document.getElementById('chatbot-floating-btn').classList.remove('chat-open');
    this.persistOpen();
    var floatSvg = document.querySelector('#chatbot-floating-btn .pi-bot-svg');
    if (floatSvg) floatSvg.classList.remove('is-open');
  }

  // ==================== ROBOT INTERACTIONS ====================
  piInitInteractions() {
    var self = this;
    var btn = document.getElementById('chatbot-floating-btn');
    if (!btn) return;

    // Honour the user's "reduce motion" OS/browser setting. When set, we skip
    // the cursor-tracking and the periodic wave/hat greetings entirely (CSS
    // separately disables the idle bob/blink). Re-evaluated live if toggled.
    this._reduceMotion = false;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var applyMotionPref = function() {
      self._reduceMotion = !!(mq && mq.matches);
      if (self._reduceMotion) {
        self.piStopGreetings();
        var svg = btn.querySelector('.pi-bot-svg');
        if (svg) svg.classList.remove('is-waving', 'is-hatting');
      } else if (!document.hidden) {
        self.piStartGreetings();
      }
    };
    if (mq) {
      // addEventListener on MediaQueryList isn't in older Safari; fall back.
      if (mq.addEventListener) mq.addEventListener('change', applyMotionPref);
      else if (mq.addListener) mq.addListener(applyMotionPref);
    }

    // Cursor-aware eye tracking — coalesced onto a single animation frame so
    // it never does layout work more than once per repaint.
    var pendingEvt = null, rafId = 0;
    var applyEyes = function() {
      rafId = 0;
      var e = pendingEvt; pendingEvt = null;
      if (!e || self.isOpen || self._reduceMotion || document.hidden) return;
      var svg = btn.querySelector('.pi-bot-svg');
      if (!svg) return;
      var rect = btn.getBoundingClientRect();
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height * 0.38; // eye area is upper third
      var dx = e.clientX - cx;
      var dy = e.clientY - cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 1) return;
      var maxMove = 7; // SVG user-units
      var influence = Math.min(dist / 350, 1);
      var nx = (dx / dist) * maxMove * influence;
      var ny = (dy / dist) * maxMove * influence;
      var eyeL = svg.querySelector('.pi-eye-group-l');
      var eyeR = svg.querySelector('.pi-eye-group-r');
      if (eyeL) eyeL.setAttribute('transform', 'translate(' + nx.toFixed(1) + ',' + ny.toFixed(1) + ')');
      if (eyeR) eyeR.setAttribute('transform', 'translate(' + nx.toFixed(1) + ',' + ny.toFixed(1) + ')');
    };
    document.addEventListener('mousemove', function(e) {
      if (self.isOpen || self._reduceMotion || document.hidden) return;
      pendingEvt = e;
      if (!rafId) rafId = requestAnimationFrame(applyEyes);
    }, { passive: true });

    // Pause the greeting timers while the tab is hidden — no point waving to an
    // empty tab, and it keeps the background CPU cost at zero.
    document.addEventListener('visibilitychange', function() {
      if (document.hidden) self.piStopGreetings();
      else if (!self._reduceMotion) self.piStartGreetings();
    });

    applyMotionPref(); // kicks off the greetings unless motion is reduced
  }

  // Schedule the attention wave + hat greetings. Idempotent — clears any
  // existing timers first so it can be safely called on tab re-show.
  piStartGreetings() {
    if (this._reduceMotion) return;
    this.piStopGreetings();
    var self = this;
    // A quick wave shortly after (re)start, an early wave+hat demo so the hat
    // is easy to catch, then a steady cadence: a plain wave every ~13s and the
    // full hat sequence every ~24s.
    this._botTimers = [
      setTimeout(function() { self.piGreet(false); }, 3500),
      setTimeout(function() { self.piGreet(true); }, 9000),
      setInterval(function() { self.piGreet(false); }, 13000),
      setInterval(function() { self.piGreet(true); }, 24000)
    ];
  }

  piStopGreetings() {
    (this._botTimers || []).forEach(function(id) { clearTimeout(id); clearInterval(id); });
    this._botTimers = [];
  }

  // Play the attention wave, optionally followed by the robot lifting its
  // hard hat onto its head. Guarded so sequences never overlap and never run
  // while the chat panel is open, the tab is hidden, or motion is reduced.
  piGreet(withHat) {
    if (this.isOpen || this._botBusy || this._reduceMotion || document.hidden) return;
    var btn = document.getElementById('chatbot-floating-btn');
    var svg = btn && btn.querySelector('.pi-bot-svg');
    if (!svg) return;

    var self = this;
    this._botBusy = true;
    svg.classList.add('is-waving');

    setTimeout(function() {
      svg.classList.remove('is-waving');
      if (withHat && !self.isOpen) {
        svg.classList.add('is-hatting');
        setTimeout(function() {
          svg.classList.remove('is-hatting');
          self._botBusy = false;
        }, 2800);
      } else {
        self._botBusy = false;
      }
    }, 2600);
  }

  // ==================== NEW CHAT ====================
  clearChat() {
    this.messages = [];
    this.lastSuggestions = [];
    try {
      sessionStorage.removeItem(this.KEY.hist);
      sessionStorage.removeItem(this.KEY.sugg);
    } catch (e) {}
    document.getElementById('chatbot-messages').innerHTML = '';
    this.showWelcomeMessage();
    this.updateJump();
  }

  // ==================== WELCOME ====================
  showWelcomeMessage() {
    const welcome =
      'Hi! I\'m **Project Intelligence**, your iFluids project assistant.\n\n' +
      'Ask me about project budgets, man-hour costs, expenses, timelines, ' +
      'forecasts or employees — I read your live dashboard data. Tap a suggestion to begin.';

    this.addBotMessage({ html: this.textToHtml(welcome) });
    this.renderSuggestions(this.engine.defaultSuggestions());
  }

  // Render the contextual suggestion chips returned by the engine.
  renderSuggestions(suggestions, skipSave) {
    const box = document.getElementById('chatbot-suggestions');
    if (!box) return;

    this.lastSuggestions = suggestions || [];
    if (!skipSave) this.save();

    if (!suggestions || !suggestions.length) {
      box.innerHTML = '';
      box.style.display = 'none';
      return;
    }

    box.style.display = 'block';
    box.innerHTML = '<div class="chatbot-suggestions-label">Try next</div>' +
      suggestions.map(s =>
        '<button class="suggestion-btn" type="button" data-q="' + this.escapeAttr(s.q) + '">' +
        this.escapeHtml(s.label) + '</button>'
      ).join('');

    box.querySelectorAll('.suggestion-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sendQuery(btn.getAttribute('data-q'));
      });
    });
  }

  // ==================== MESSAGING ====================
  sendMessage() {
    const input = document.getElementById('chatbot-input');
    const userText = input.value.trim();
    if (!userText) return;
    input.value = '';
    this.sendQuery(userText);
  }

  // Single entry point for typed and tapped queries.
  sendQuery(userText) {
    userText = (userText || '').trim();
    if (!userText) return;

    this.addUserMessage(userText);
    const box = document.getElementById('chatbot-suggestions');
    if (box) { box.innerHTML = ''; box.style.display = 'none'; }

    this.showTypingIndicator();

    setTimeout(() => {
      const response = this.engine.processQuery(userText);
      this.removeTypingIndicator();
      this.addBotMessage(response);
      this.renderSuggestions(response.suggestions);
    }, 320);
  }

  // ---- state-changing wrappers (push to history + persist) ----
  addUserMessage(text) {
    this.messages.push({ isUser: true, text });
    this.renderUser(text);
    this.scrollToBottom();
    this.save();
  }

  addBotMessage(response) {
    const html = response && response.html ? response.html : this.textToHtml(response && response.message || '');
    const card = !!(response && response.card);
    this.messages.push({ isUser: false, html, card });
    const row = this.renderBot(html, { animate: true, card });
    // Always bring the new response into view (instant, so the "Latest" pill
    // doesn't flash mid-animation). The pill is reserved for when the user
    // themselves has scrolled up to read earlier messages.
    this.scrollToBottom();
    this.save();
    return row;
  }

  // ---- pure renderers (no history mutation) ----
  renderUser(text) {
    const row = document.createElement('div');
    row.className = 'chatbot-message user';
    row.innerHTML = '<div class="message-content">' + this.escapeHtml(text) + '</div>';
    document.getElementById('chatbot-messages').appendChild(row);
    return row;
  }

  renderBot(html, opts) {
    opts = opts || {};
    const hasCard = (opts.card !== undefined)
      ? opts.card
      : /class="cb-(card-title|head|stats|rows|def|bar-wrap)/.test(html);

    const row = document.createElement('div');
    row.className = 'chatbot-message bot';
    row.innerHTML =
      '<div class="bot-avatar">' + piIconSVG('pi-avatar-icon') + '</div>' +
      '<div class="cb-msg-col' + (hasCard ? ' card' : '') + '">' +
      '  <div class="message-content' + (hasCard ? ' has-card' : '') + '">' + html + '</div>' +
      '  <div class="cb-msg-actions">' +
      '    <button class="cb-copy" type="button" aria-label="Copy this answer">' + ICON_COPY + '<span>Copy</span></button>' +
      '  </div>' +
      '</div>';

    document.getElementById('chatbot-messages').appendChild(row);

    // Drill-down: clicking a project row asks about that project.
    row.querySelectorAll('.cb-row[data-pid]').forEach(el => {
      el.classList.add('clickable');
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.sendQuery('Tell me about ' + el.getAttribute('data-pid'));
      });
    });

    // Copy affordance.
    const content = row.querySelector('.message-content');
    const copyBtn = row.querySelector('.cb-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.copyMessage(content, copyBtn);
      });
    }

    // Animate bars on first (live) render only.
    if (opts.animate) this.animateBars(row);

    return row;
  }

  // Fill the card bars from 0 → target so the transition plays, with a stagger.
  animateBars(row) {
    const fills = row.querySelectorAll('.cb-bar-fill, .cb-row-fill');
    fills.forEach((el, i) => {
      const target = el.style.width;
      if (!target) return;
      el.style.width = '0%';
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.style.transitionDelay = (i * 45) + 'ms';
        el.style.width = target;
      }));
    });
  }

  copyMessage(contentEl, btn) {
    if (!contentEl) return;
    const text = (contentEl.innerText || contentEl.textContent || '').trim();
    const done = () => {
      btn.classList.add('copied');
      btn.innerHTML = ICON_CHECK + '<span>Copied</span>';
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = ICON_COPY + '<span>Copy</span>';
      }, 1600);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => this.legacyCopy(text, done));
    } else {
      this.legacyCopy(text, done);
    }
  }

  legacyCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (e) { /* ignore */ }
  }

  // Convert simple **bold** / newline markdown to safe HTML.
  textToHtml(text) {
    const safe = this.escapeHtml(text)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    return '<div class="cb-text">' + safe + '</div>';
  }

  // ==================== SCROLL / JUMP ====================
  isNearBottom() {
    const c = document.getElementById('chatbot-messages');
    if (!c) return true;
    return (c.scrollHeight - c.scrollTop - c.clientHeight) < 90;
  }

  scrollToBottom(smooth) {
    const c = document.getElementById('chatbot-messages');
    if (!c) return;
    if (smooth) c.scrollTo({ top: c.scrollHeight, behavior: 'smooth' });
    else c.scrollTop = c.scrollHeight;
    this.updateJump();
  }

  updateJump() {
    const jump = document.getElementById('chatbot-jump');
    if (!jump) return;
    jump.classList.toggle('show', !this.isNearBottom());
  }

  // ==================== TYPING ====================
  showTypingIndicator() {
    const messagesContainer = document.getElementById('chatbot-messages');
    const typing = document.createElement('div');
    typing.id = 'chatbot-typing';
    typing.className = 'chatbot-message bot';
    typing.innerHTML =
      '<div class="bot-avatar">' + piIconSVG('pi-avatar-icon pi-thinking') + '</div>' +
      '<div class="message-content"><div class="typing-indicator"><span></span><span></span><span></span></div></div>';
    messagesContainer.appendChild(typing);
    this.scrollToBottom();
  }

  removeTypingIndicator() {
    const typing = document.getElementById('chatbot-typing');
    if (typing) typing.remove();
  }

  // ==================== DISCOVERY NUDGE ====================
  maybeShowNudge() {
    let seen = false;
    try { seen = localStorage.getItem(this.KEY.nudge) === '1'; } catch (e) {}
    if (seen || this.isOpen) return;

    const btn = document.getElementById('chatbot-floating-btn');
    if (btn) btn.classList.add('has-nudge');

    const nudge = document.createElement('div');
    nudge.className = 'chatbot-nudge';
    nudge.id = 'chatbot-nudge';
    nudge.innerHTML =
      '<button class="chatbot-nudge-close" aria-label="Dismiss">' +
      '  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>' +
      'Need a quick answer? Ask me about <strong>budgets, man-hours, deadlines</strong> and more.';
    document.body.appendChild(nudge);

    nudge.querySelector('.chatbot-nudge-close').addEventListener('click', (e) => {
      e.stopPropagation();
      this.dismissNudge();
    });
    // Clicking the bubble body opens the chat.
    nudge.addEventListener('click', () => this.openChat());

    this._nudgeTimer = setTimeout(() => {
      if (!this.isOpen) nudge.classList.add('show');
    }, 1600);

    // Auto-retire after a while if ignored.
    this._nudgeHide = setTimeout(() => { if (nudge.classList.contains('show')) this.dismissNudge(); }, 11000);
  }

  dismissNudge() {
    clearTimeout(this._nudgeTimer);
    clearTimeout(this._nudgeHide);
    const nudge = document.getElementById('chatbot-nudge');
    if (nudge) {
      nudge.classList.remove('show');
      setTimeout(() => nudge.remove(), 300);
    }
    const btn = document.getElementById('chatbot-floating-btn');
    if (btn) btn.classList.remove('has-nudge');
    try { localStorage.setItem(this.KEY.nudge, '1'); } catch (e) {}
  }

  // ==================== UTILS ====================
  escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  escapeAttr(s) {
    return this.escapeHtml(s).replace(/'/g, '&#39;');
  }
}

// Global instance
let chatbotUI = null;

document.addEventListener('DOMContentLoaded', () => {
  try {
    chatbotUI = new ChatbotUI();
  } catch (e) {
    console.error('Project Intelligence failed to initialize:', e);
  }
});
