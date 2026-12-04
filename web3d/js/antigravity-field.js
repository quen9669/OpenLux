/**
 * OPENLUX HUB — Antigravity 3D Zero-Gravity Particle Field Engine
 * GPU-friendly 60/120fps perspective-projected micro-capsule swarm with:
 * - Organic tilted 3D orbital halo + deep atmospheric zero-gravity drift
 * - Spring-lerped cursor magnetism, tangential swirl & core clearance
 * - Click gravitational shockwave pulse & scroll-linked camera parallax
 * - Real-time theme synchronization (Spatial Daylight & Obsidian Dark)
 * - Automatic prefers-reduced-motion & manual pause support
 */
(() => {
  "use strict";

  const PALETTES = {
    light: [
      { color: "#00A1DE", weight: 0.30 }, // Luxembourg Sky Cyan
      { color: "#2563EB", weight: 0.28 }, // Antigravity Electric Cobalt
      { color: "#6366F1", weight: 0.16 }, // Spatial Indigo
      { color: "#10B981", weight: 0.14 }, // Governance Emerald
      { color: "#EA141D", weight: 0.12 }, // Sovereign Luxembourg Crimson
    ],
    dark: [
      { color: "#38BDF8", weight: 0.32 }, // Luminous Cyan
      { color: "#3B82F6", weight: 0.25 }, // Electric Blue
      { color: "#818CF8", weight: 0.16 }, // Soft Indigo
      { color: "#34D399", weight: 0.15 }, // Governance Emerald
      { color: "#FB7185", weight: 0.12 }, // Luminous Luxembourg Coral-Red
    ],
  };

  function pickColor(palette, rand) {
    let acc = 0;
    for (let i = 0; i < palette.length; i++) {
      acc += palette[i].weight;
      if (rand <= acc) return palette[i].color;
    }
    return palette[0].color;
  }

  class AntigravityField {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: true });
      this.dpr = 1;
      this.width = 0;
      this.height = 0;
      this.theme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      this.motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      this.reducedMotion = this.motionQuery.matches;
      this.paused = this.reducedMotion;
      this.rafId = null;
      this.time = 0;
      this.scrollY = window.scrollY || 0;
      this.targetScrollY = this.scrollY;

      this.pointer = { x: -9999, y: -9999, active: false };
      this.smoothPointer = { x: 0, y: 0, vx: 0, vy: 0, active: false };
      this.pulses = [];
      this.particles = [];

      this.handleResize = this.handleResize.bind(this);
      this.handlePointerMove = this.handlePointerMove.bind(this);
      this.handlePointerLeave = this.handlePointerLeave.bind(this);
      this.handlePointerDown = this.handlePointerDown.bind(this);
      this.handleScroll = this.handleScroll.bind(this);
      this.handleVisibility = this.handleVisibility.bind(this);
      this.handleReducedMotion = this.handleReducedMotion.bind(this);
      this.loop = this.loop.bind(this);

      this.init();
    }

    init() {
      this.handleResize();
      this.spawnParticles();
      this.bindEvents();
      this.renderFrame(0.016);
      if (!this.paused) this.start();
    }

    bindEvents() {
      window.addEventListener("resize", this.handleResize, { passive: true });
      window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
      window.addEventListener("pointerleave", this.handlePointerLeave, { passive: true });
      window.addEventListener("pointerdown", this.handlePointerDown, { passive: true });
      window.addEventListener("scroll", this.handleScroll, { passive: true });
      document.addEventListener("visibilitychange", this.handleVisibility);
      if (this.motionQuery.addEventListener) {
        this.motionQuery.addEventListener("change", this.handleReducedMotion);
      }

      // Auto-sync Spatial Daylight & Obsidian Dark theme mutations
      this.themeObserver = new MutationObserver(() => {
        const nextTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        if (nextTheme !== this.theme) this.setTheme(nextTheme);
      });
      this.themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    handleReducedMotion(e) {
      this.reducedMotion = e.matches;
      this.setPaused(this.reducedMotion);
    }

    handleResize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      if (!this.smoothPointer.active) {
        this.smoothPointer.x = this.width * 0.5;
        this.smoothPointer.y = this.height * 0.36;
      }
      if (this.particles.length) {
        this.updateRingRadii();
        if (this.paused) this.renderFrame(0);
      }
    }

    updateRingRadii() {
      const baseRx = Math.min(this.width * 0.42, 620);
      const baseRy = Math.min(this.height * 0.31, 270);
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (p.isRing) {
          p.rx = baseRx * p.radiusScale;
          p.ry = baseRy * p.radiusScale;
        }
      }
    }

    spawnParticles() {
      const count = this.width < 768 ? 130 : 240;
      const palette = PALETTES[this.theme] || PALETTES.light;
      const baseRx = Math.min(this.width * 0.42, 620);
      const baseRy = Math.min(this.height * 0.31, 270);

      this.particles = [];
      for (let i = 0; i < count; i++) {
        const isRing = i < count * 0.68;
        const colorRand = Math.random();
        const radiusScale = isRing ? 0.66 + Math.random() * 0.64 : 1;
        const angle = (i / (count * 0.68)) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;

        this.particles.push({
          isRing,
          angle,
          angularSpeed: (0.04 + Math.random() * 0.08) * (Math.random() < 0.15 ? -1 : 1),
          radiusScale,
          rx: baseRx * radiusScale,
          ry: baseRy * radiusScale,
          zDepth: isRing ? (Math.random() - 0.5) * 260 : (Math.random() - 0.5) * 420,
          // Ambient coordinates in normalized [-0.6, 0.6]
          nx: (Math.random() - 0.5) * 1.15,
          ny: (Math.random() - 0.5) * 1.15,
          phase: Math.random() * Math.PI * 2,
          driftFreq: 0.35 + Math.random() * 0.6,
          // Physical displacement offsets (spring-damped)
          ox: 0,
          oy: 0,
          vx: 0,
          vy: 0,
          // Geometry: Antigravity capsule dash vs micro-sphere
          isCapsule: Math.random() < 0.80,
          length: 6.5 + Math.random() * 12,
          thickness: 1.9 + Math.random() * 2.1,
          rotation: angle + Math.PI * 0.5,
          colorRand,
          color: pickColor(palette, colorRand),
          baseAlpha: isRing ? 0.44 + Math.random() * 0.44 : 0.22 + Math.random() * 0.34,
        });
      }
    }

    setTheme(theme) {
      this.theme = theme === "dark" ? "dark" : "light";
      const palette = PALETTES[this.theme];
      for (let i = 0; i < this.particles.length; i++) {
        this.particles[i].color = pickColor(palette, this.particles[i].colorRand);
      }
      if (this.paused) this.renderFrame(0);
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
      if (this.paused) {
        this.stop();
        this.renderFrame(0);
      } else {
        this.start();
      }
    }

    handlePointerMove(e) {
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.active = true;
    }

    handlePointerLeave() {
      this.pointer.active = false;
    }

    handlePointerDown(e) {
      if (this.paused) return;
      // Only trigger gravitational pulse on non-button clicks or subtle everywhere
      this.pulses.push({
        x: e.clientX,
        y: e.clientY,
        age: 0,
        maxAge: 0.95,
      });
      if (this.pulses.length > 4) this.pulses.shift();
    }

    handleScroll() {
      this.targetScrollY = window.scrollY || 0;
    }

    handleVisibility() {
      if (document.hidden) {
        this.stop();
      } else if (!this.paused) {
        this.start();
      }
    }

    start() {
      if (this.rafId !== null) return;
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }

    stop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    loop(ts) {
      const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
      this.lastTs = ts;
      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(this.loop);
    }

    renderFrame(dt) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      this.time += dt;
      const scrollLerp = dt > 0 ? 1 - Math.pow(0.0018, dt) : 1;
      this.scrollY += (this.targetScrollY - this.scrollY) * scrollLerp;

      // Dim particles smoothly as user scrolls past the Hero so dense tables stay calm
      const scrollRatio = Math.min(this.scrollY / Math.max(h * 0.95, 650), 1);
      const visibilityOpacity = 1 - scrollRatio * 0.68;
      if (visibilityOpacity <= 0.04) return;

      // Inertial cursor smoothing (frame-rate independent 60/120fps Antigravity fluid feel)
      const targetX = this.pointer.active ? this.pointer.x : w * 0.5 + Math.cos(this.time * 0.35) * 90;
      const targetY = this.pointer.active ? this.pointer.y : h * 0.34 + Math.sin(this.time * 0.28) * 42;
      const prevX = this.smoothPointer.x;
      const prevY = this.smoothPointer.y;
      const ptrLerp = dt > 0 ? 1 - Math.pow(0.0047, dt) : 1;
      this.smoothPointer.x += (targetX - this.smoothPointer.x) * ptrLerp;
      this.smoothPointer.y += (targetY - this.smoothPointer.y) * ptrLerp;
      const invDt60 = dt > 0 ? 1 / Math.max(dt * 60, 0.25) : 0;
      this.smoothPointer.vx = (this.smoothPointer.x - prevX) * invDt60;
      this.smoothPointer.vy = (this.smoothPointer.y - prevY) * invDt60;
      this.smoothPointer.active = true;

      // Update click pulses
      for (let i = this.pulses.length - 1; i >= 0; i--) {
        this.pulses[i].age += dt;
        if (this.pulses[i].age >= this.pulses[i].maxAge) {
          this.pulses.splice(i, 1);
        }
      }

      const cx = w * 0.5;
      const cy = h * 0.37 - this.scrollY * 0.16;
      const focal = 680;
      const tiltX = 0.42 + scrollRatio * 0.28;
      const cosT = Math.cos(tiltX);
      const sinT = Math.sin(tiltX);
      const isDark = this.theme === "dark";

      // Subtle atmospheric cursor halo in dark mode / soft spectral veil in light mode
      if (this.pointer.active && visibilityOpacity > 0.25) {
        const grad = ctx.createRadialGradient(
          this.smoothPointer.x,
          this.smoothPointer.y,
          0,
          this.smoothPointer.x,
          this.smoothPointer.y,
          240
        );
        if (isDark) {
          grad.addColorStop(0, `rgba(56, 189, 248, ${0.11 * visibilityOpacity})`);
          grad.addColorStop(0.5, `rgba(99, 102, 241, ${0.045 * visibilityOpacity})`);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        } else {
          grad.addColorStop(0, `rgba(0, 161, 222, ${0.065 * visibilityOpacity})`);
          grad.addColorStop(0.55, `rgba(37, 99, 235, ${0.025 * visibilityOpacity})`);
          grad.addColorStop(1, "rgba(255, 255, 255, 0)");
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(this.smoothPointer.x, this.smoothPointer.y, 240, 0, Math.PI * 2);
        ctx.fill();
      }

      // Render crisp expanding gravitational shockwave rings on click
      for (let k = 0; k < this.pulses.length; k++) {
        const pulse = this.pulses[k];
        const progress = pulse.age / pulse.maxAge;
        const waveR = progress * 420;
        const ringAlpha = (1 - progress) * (isDark ? 0.36 : 0.26) * visibilityOpacity;
        if (ringAlpha > 0.01) {
          ctx.strokeStyle = isDark
            ? `rgba(56, 189, 248, ${ringAlpha})`
            : `rgba(0, 161, 222, ${ringAlpha})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(pulse.x, pulse.y, waveR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      const mx = this.smoothPointer.x;
      const my = this.smoothPointer.y;
      const interactRadius = this.pointer.active ? 230 : 140;
      const rotLerp = dt > 0 ? Math.min(1, 1 - Math.exp(-12 * dt)) : 1;
      const damp = dt > 0 ? Math.pow(0.08, dt) : 1;

      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.angle += p.angularSpeed * dt;

        let bx, by, bz, tangentAngle;
        if (p.isRing) {
          const breathe = 1 + Math.sin(this.time * 0.75 + p.phase) * 0.045;
          const x3 = Math.cos(p.angle) * p.rx * breathe;
          const y3Raw = Math.sin(p.angle) * p.ry * breathe;
          const z3Raw = p.zDepth + Math.sin(p.angle * 2 + this.time * 0.5) * 44;

          // Tilt orbital ring in 3D space
          const y3 = y3Raw * cosT - z3Raw * sinT;
          const z3 = y3Raw * sinT + z3Raw * cosT;

          const scale = focal / (focal + z3 + 220);
          bx = cx + x3 * scale;
          by = cy + y3 * scale;
          bz = scale;
          tangentAngle = Math.atan2(
            Math.cos(p.angle) * p.ry * cosT,
            -Math.sin(p.angle) * p.rx
          );
        } else {
          const x3 =
            p.nx * w +
            Math.sin(this.time * p.driftFreq + p.phase) * 28;
          const y3 =
            p.ny * h +
            Math.cos(this.time * p.driftFreq * 0.8 + p.phase) * 22 -
            this.scrollY * 0.12;
          const z3 = p.zDepth + Math.sin(this.time * 0.4 + p.phase) * 50;
          const scale = focal / (focal + z3 + 260);
          bx = cx + x3 * scale;
          by = h * 0.48 + y3 * scale;
          bz = scale;
          tangentAngle = p.phase + this.time * 0.22;
        }

        // Antigravity cursor repulsion + tangential swirl
        const px = bx + p.ox;
        const py = by + p.oy;
        const dx = px - mx;
        const dy = py - my;
        const distSq = dx * dx + dy * dy;
        let targetRot = tangentAngle;

        if (distSq < interactRadius * interactRadius && distSq > 1) {
          const dist = Math.sqrt(distSq);
          const norm = 1 - dist / interactRadius;
          const ux = dx / dist;
          const uy = dy / dist;

          // Gentle core clearance + fluid orbital swirl around pointer
          const repel = norm * norm * (this.pointer.active ? 26 : 9);
          const swirl = norm * (this.pointer.active ? 14 : 4);
          p.vx += (ux * repel - uy * swirl + this.smoothPointer.vx * norm * 0.28) * dt * 8.5;
          p.vy += (uy * repel + ux * swirl + this.smoothPointer.vy * norm * 0.28) * dt * 8.5;

          // Align capsule tangentially to the magnetic field around cursor
          const fieldAngle = Math.atan2(dy, dx) + Math.PI * 0.5;
          targetRot = tangentAngle + (fieldAngle - tangentAngle) * norm * 0.78;
        }

        // Click shockwave ring
        for (let k = 0; k < this.pulses.length; k++) {
          const pulse = this.pulses[k];
          const progress = pulse.age / pulse.maxAge;
          const waveR = progress * 420;
          const pdx = px - pulse.x;
          const pdy = py - pulse.y;
          const pDist = Math.sqrt(pdx * pdx + pdy * pdy) || 1;
          const band = Math.abs(pDist - waveR);
          if (band < 75) {
            const strength = (1 - band / 75) * (1 - progress) * 42;
            p.vx += (pdx / pDist) * strength * dt * 7;
            p.vy += (pdy / pDist) * strength * dt * 7;
          }
        }

        // Spring return to zero-gravity equilibrium + smooth damping
        p.vx += -p.ox * 2.4 * dt;
        p.vy += -p.oy * 2.4 * dt;
        p.vx *= damp;
        p.vy *= damp;
        p.ox += p.vx * dt * 16;
        p.oy += p.vy * dt * 16;

        // Smooth angular interpolation
        const rotDiff = Math.atan2(Math.sin(targetRot - p.rotation), Math.cos(targetRot - p.rotation));
        p.rotation += rotDiff * rotLerp;

        const fx = bx + p.ox;
        const fy = by + p.oy;
        if (fx < -40 || fx > w + 40 || fy < -40 || fy > h + 40) continue;

        // Soft center readability veil behind hero headline
        const centerDist = Math.hypot((fx - cx) / Math.max(w * 0.29, 230), (fy - cy) / Math.max(h * 0.25, 145));
        const centerFade = Math.min(1, Math.max(0.10, (centerDist - 0.45) * 1.15));

        const alpha = Math.min(0.95, p.baseAlpha * bz * visibilityOpacity * centerFade);
        if (alpha < 0.03) continue;

        const cosR = Math.cos(p.rotation);
        const sinR = Math.sin(p.rotation);
        ctx.setTransform(
          this.dpr * cosR,
          this.dpr * sinR,
          -this.dpr * sinR,
          this.dpr * cosR,
          this.dpr * fx,
          this.dpr * fy
        );
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.isCapsule) {
          const len = p.length * bz;
          const thick = p.thickness * bz;
          const r = thick * 0.5;
          ctx.beginPath();
          ctx.roundRect(-len * 0.5, -r, len, thick, r);
          ctx.fill();
        } else {
          const rad = p.thickness * 0.85 * bz;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Restore base transform & alpha, then apply soft center readability veil behind hero headline
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalAlpha = 1;
      if (visibilityOpacity > 0.15) {
        const veilR = Math.min(w * 0.36, 420);
        const veil = ctx.createRadialGradient(cx, cy, veilR * 0.12, cx, cy, veilR);
        if (isDark) {
          veil.addColorStop(0, `rgba(7, 10, 18, ${0.42 * visibilityOpacity})`);
          veil.addColorStop(0.65, `rgba(7, 10, 18, ${0.16 * visibilityOpacity})`);
          veil.addColorStop(1, "rgba(7, 10, 18, 0)");
        } else {
          veil.addColorStop(0, `rgba(248, 250, 252, ${0.48 * visibilityOpacity})`);
          veil.addColorStop(0.65, `rgba(248, 250, 252, ${0.18 * visibilityOpacity})`);
          veil.addColorStop(1, "rgba(248, 250, 252, 0)");
        }
        ctx.fillStyle = veil;
        ctx.beginPath();
        ctx.arc(cx, cy, veilR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  window.OpenLuxAntigravityField = AntigravityField;
})();
