// ============================================================
// PR Dashboard — Floating Particle Canvas
// Subtle, sparse dots drifting behind glass panels
// Author: Ajaykumar K
// ============================================================

(function () {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let particles = [];
  let w, h;
  let tick = 0;                       // frame counter, drives the star twinkle
  const MAX_CONNECT_DIST = 120;
  const BASE_SPEED = 0.25;
  // Particle count scales with viewport area so the field stays dense on large
  // screens. Clamped so the O(n²) connecting-line pass stays cheap.
  const DENSITY = 13000;              // ~one particle per 13k px²
  function targetCount() {
    return Math.max(45, Math.min(200, Math.round((w * h) / DENSITY)));
  }

  function getThemeColor() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() || '#0B5FAE';
    return { brand, isDark };
  }

  function hexToRgb(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16)
    };
  }

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }

  function createParticle() {
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.5 + 1,
      dx: (Math.random() - 0.5) * BASE_SPEED,
      dy: (Math.random() - 0.5) * BASE_SPEED,
      alpha: Math.random() * 0.15 + 0.12,
      // Star twinkle (used in dark mode): each star pulses on its own phase/speed
      twPhase: Math.random() * Math.PI * 2,
      twSpeed: Math.random() * 0.025 + 0.008,
      big: Math.random() < 0.22            // a few brighter stars get a soft glow
    };
  }

  // Add/trim particles to match the area-based target (called on init + resize).
  function reconcileCount() {
    const target = targetCount();
    while (particles.length < target) particles.push(createParticle());
    if (particles.length > target) particles.length = target;
  }

  function init() {
    resize();
    particles = [];
    reconcileCount();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const { brand, isDark } = getThemeColor();
    // Dark mode: cool-white stars + faint constellation lines.
    // Light mode: brand-blue dots (unchanged look).
    const rgb = isDark ? { r: 226, g: 236, b: 255 } : hexToRgb(brand);
    const lineAlpha = isDark ? 0.22 : 0.25;

    // Draw connecting lines
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < MAX_CONNECT_DIST) {
          const fade = 1 - dist / MAX_CONNECT_DIST;
          ctx.beginPath();
          ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${lineAlpha * fade})`;
          ctx.lineWidth = 0.6;
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.stroke();
        }
      }
    }

    // Draw particles / stars
    for (const p of particles) {
      let pAlpha;
      if (isDark) {
        // Twinkle: alpha pulses on the star's own phase, so some fade nearly out
        const tw = 0.55 + 0.45 * Math.sin(tick * p.twSpeed + p.twPhase);
        pAlpha = (p.alpha + 0.25) * tw;
        if (p.big) { ctx.shadowBlur = 6; ctx.shadowColor = `rgba(${rgb.r},${rgb.g},${rgb.b},${pAlpha})`; }
      } else {
        pAlpha = p.alpha + 0.35;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${pAlpha})`;
      ctx.fill();
      if (isDark && p.big) ctx.shadowBlur = 0; // reset so lines/other dots stay crisp
    }
  }

  function update() {
    for (const p of particles) {
      p.x += p.dx;
      p.y += p.dy;

      // Bounce off edges softly
      if (p.x < 0 || p.x > w) p.dx *= -1;
      if (p.y < 0 || p.y > h) p.dy *= -1;

      // Keep in bounds
      p.x = Math.max(0, Math.min(w, p.x));
      p.y = Math.max(0, Math.min(h, p.y));
    }
  }

  function loop() {
    tick++;
    update();
    draw();
    requestAnimationFrame(loop);
  }

  // Debounced resize
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      reconcileCount(); // match density to the new viewport size
      // Re-distribute particles that went out of bounds
      for (const p of particles) {
        if (p.x > w) p.x = Math.random() * w;
        if (p.y > h) p.y = Math.random() * h;
      }
    }, 150);
  });

  // Re-read colors on theme change
  document.addEventListener('themechange', () => {});

  init();
  loop();
})();
