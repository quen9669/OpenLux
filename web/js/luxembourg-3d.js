/**
 * OPENLUX HUB — Interactive 3D Sovereign Digital Twin of Luxembourg
 * Projects the real 100 official communes & 12 cantons (WGS84 / EPSG:4326)
 * into a sculpted, interactive 3D spatial hologram with 4 seamless morphing modes:
 *   1. 'territory' : Geodesic 100-commune mesh + 12 canton holographic beacons
 *   2. 'streams'   : Real-time 3D telemetry arcs from LU & cross-border corridors -> Gold Core
 *   3. 'medallion' : Exploded 3-tier Bronze -> Silver -> Gold 3D floating glass stack
 *   4. 'hvd'       : 5 EU High-Value Dataset (2023/138) orbital category poles & energy filaments
 */
(() => {
  "use strict";

  const CANTON_COLORS = {
    "Luxembourg": "#00A1DE",
    "Esch-sur-Alzette": "#EA141D",
    "Capellen": "#38BDF8",
    "Mersch": "#10B981",
    "Clervaux": "#6366F1",
    "Diekirch": "#0EA5E9",
    "Redange": "#14B8A6",
    "Vianden": "#818CF8",
    "Wiltz": "#3B82F6",
    "Echternach": "#22C55E",
    "Grevenmacher": "#06B6D4",
    "Remich": "#F43F5E",
  };

  // Cross-border & national live stream origins (authentic OpenLux domains)
  // Perimeter anchor offsets prevent label collision over central Luxembourg City
  const STREAM_CORRIDORS = [
    { label: "A31 · DIR Est (FR)", lat: 49.39, lon: 6.07, color: "#EA141D", ox: 0, oy: 18 },
    { label: "A64/A1 · Autobahn (DE)", lat: 49.70, lon: 6.62, color: "#F59E0B", ox: 42, oy: 10 },
    { label: "Rail · SNCB (BE)", lat: 49.68, lon: 5.66, color: "#6366F1", ox: -40, oy: 4 },
    { label: "Findel ELLX · MeteoLux", lat: 49.55, lon: 6.48, color: "#00A1DE", ox: 36, oy: 16 },
    { label: t("CAMS · Air & Pollens (N)"), lat: 50.14, lon: 5.95, color: "#10B981", ox: -28, oy: -14 },
    { label: t("AGE · 42 Stations Crues"), lat: 49.94, lon: 5.72, color: "#38BDF8", ox: -42, oy: -10 },
    { label: "SMARD · Prix Spot DE-LU", lat: 49.90, lon: 6.56, color: "#A855F7", ox: 42, oy: -12 },
  ];

  // EU High-Value Datasets (Regulation 2023/138) — 5 OpenLux thematic orbital poles
  const HVD_CATEGORIES = [
    {
      id: "meteo",
      label: t("Météorologie · HVD"),
      datasets: 2,
      color: "#00A1DE",
      angle: Math.PI * 0.08,
      radius: 200,
      y: 72,
      anchors: [
        { type: "commune", name: "Sandweiler" },
        { type: "canton", name: "Luxembourg" },
        { type: "canton", name: "Grevenmacher" },
        { type: "canton", name: "Mersch" },
      ],
    },
    {
      id: "env",
      label: t("Environnement · HVD"),
      datasets: 3,
      color: "#10B981",
      angle: -Math.PI * 0.72,
      radius: 196,
      y: 76,
      anchors: [
        { type: "canton", name: "Clervaux" },
        { type: "canton", name: "Wiltz" },
        { type: "canton", name: "Diekirch" },
      ],
    },
    {
      id: "mobility",
      label: t("Mobilité · HVD"),
      datasets: 5,
      color: "#3B82F6",
      angle: Math.PI * 0.48,
      radius: 198,
      y: 66,
      anchors: [
        { type: "canton", name: "Esch-sur-Alzette" },
        { type: "canton", name: "Luxembourg" },
        { type: "canton", name: "Remich" },
      ],
    },
    {
      id: "stats",
      label: t("Statistiques · HVD"),
      datasets: 4,
      color: "#6366F1",
      angle: Math.PI * 0.88,
      radius: 194,
      y: 82,
      anchors: [
        { type: "canton", name: "Capellen" },
        { type: "canton", name: "Redange" },
        { type: "canton", name: "Luxembourg" },
      ],
    },
    {
      id: "geospatial",
      label: t("Géospatial · HVD"),
      datasets: 1,
      color: "#06B6D4",
      angle: -Math.PI * 0.32,
      radius: 192,
      y: 90,
      anchors: [
        { type: "canton", name: "Echternach" },
        { type: "canton", name: "Vianden" },
        { type: "canton", name: "Diekirch" },
      ],
    },
  ];

  class Luxembourg3DTwin {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: true });
      this.onSelectCanton = options.onSelectCanton || (() => {});
      this.onHoverEntity = options.onHoverEntity || (() => {});

      this.dpr = 1;
      this.width = 0;
      this.height = 0;
      this.time = 0;
      this.paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.rafId = null;

      // 3D Orbit Camera State (spherical damped inertia)
      this.rotY = -0.34;
      this.rotX = 0.72;
      this.targetRotY = -0.34;
      this.targetRotX = 0.72;
      this.zoom = 1.0;
      this.targetZoom = 1.0;
      this.isDragging = false;
      this.dragMoved = false;
      this.dragStart = { x: 0, y: 0, rotY: 0, rotX: 0 };
      this.autoOrbit = true;

      // Active mode & smooth morph factors
      this.mode = "territory"; // 'territory' | 'streams' | 'medallion' | 'hvd'
      this.medallionMorph = 0;
      this.streamsMorph = 0;
      this.hvdMorph = 0;

      // Selection & hover
      this.selectedCanton = "Luxembourg";
      this.hoveredNode = null;
      this.projectedCantons = [];
      this.projectedCommunes = [];
      this.luxLabelBox = null;

      // Build authentic 3D geometry from official ref_communes_lu data
      this.buildGeometry();

      this.handleResize = this.handleResize.bind(this);
      this.handlePointerDown = this.handlePointerDown.bind(this);
      this.handlePointerMove = this.handlePointerMove.bind(this);
      this.handlePointerUp = this.handlePointerUp.bind(this);
      this.handlePointerLeave = this.handlePointerLeave.bind(this);
      this.handleVisibility = this.handleVisibility.bind(this);
      this.loop = this.loop.bind(this);

      this.init();
    }

    buildGeometry() {
      const geo = window.OPENLUX_GEO || { communes: [], chefsLieux: {} };
      const communes = geo.communes || [];
      const chefs = geo.chefsLieux || {};

      // Geographic centroid of Luxembourg
      const centerLat = 49.805;
      const centerLon = 6.12;
      const cosLat = Math.cos((centerLat * Math.PI) / 180);
      const scale = 520; // world units per degree lat

      this.nodes = communes.map((c, idx) => {
        const x = (c.lon - centerLon) * cosLat * scale;
        const z = -(c.lat - centerLat) * scale; // North = -Z
        const isChef = Boolean(chefs[c.lau]);
        return {
          idx,
          name: c.name,
          canton: c.canton,
          lau: c.lau,
          lat: c.lat,
          lon: c.lon,
          x,
          z,
          isChef,
          color: CANTON_COLORS[c.canton] || "#00A1DE",
          phase: (idx * 0.43) % (Math.PI * 2),
        };
      });

      // Compute canton summaries (real commune count & chef-lieu node)
      const byCanton = new Map();
      this.nodes.forEach(n => {
        if (!byCanton.has(n.canton)) {
          byCanton.set(n.canton, {
            canton: n.canton,
            communes: [],
            chef: null,
            color: n.color,
          });
        }
        const entry = byCanton.get(n.canton);
        entry.communes.push(n);
        if (n.isChef) entry.chef = n;
      });

      this.cantons = Array.from(byCanton.values()).map(g => {
        const chef = g.chef || g.communes[0];
        return {
          ...g,
          chef,
          x: chef.x,
          z: chef.z,
          lat: chef.lat,
          lon: chef.lon,
          lau: chef.lau,
          count: g.communes.length,
        };
      });

      // Geodesic proximity edges (connect each commune to up to 3 nearest neighbors)
      const edgeSet = new Set();
      this.edges = [];
      for (let i = 0; i < this.nodes.length; i++) {
        const a = this.nodes[i];
        const dists = [];
        for (let j = 0; j < this.nodes.length; j++) {
          if (i === j) continue;
          const b = this.nodes[j];
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < 56) dists.push({ j, d });
        }
        dists.sort((u, v) => u.d - v.d);
        for (let k = 0; k < Math.min(3, dists.length); k++) {
          const j = dists[k].j;
          const key = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (!edgeSet.has(key)) {
            edgeSet.add(key);
            this.edges.push([i, j, a.canton === this.nodes[j].canton]);
          }
        }
      }

      // Build 3D stream arcs converging on Luxembourg City Gold Core
      const luxCore = this.cantons.find(c => c.canton === "Luxembourg") || { x: 0, z: 95 };
      this.corePos = { x: luxCore.x, z: luxCore.z };
      this.streams = STREAM_CORRIDORS.map((s, idx) => ({
        ...s,
        x: (s.lon - centerLon) * cosLat * scale,
        z: -(s.lat - centerLat) * scale,
        peakY: 90 + (idx % 3) * 32,
        speed: 0.24 + (idx % 4) * 0.055,
        offset: idx * 0.17,
      }));

      // Rising Medallion data packets
      this.medallionPackets = Array.from({ length: 44 }, (_, i) => {
        const src = this.nodes[(i * 7) % Math.max(1, this.nodes.length)] || { x: 0, z: 0 };
        return {
          x: src.x * 0.85,
          z: src.z * 0.85,
          progress: (i / 44) % 1,
          speed: 0.18 + (i % 5) * 0.035,
          color: i % 3 === 0 ? "#10B981" : (i % 2 === 0 ? "#00A1DE" : "#F59E0B"),
        };
      });

      // Build 5 EU HVD orbital poles with resolved canton/commune anchors
      this.hvdPoles = HVD_CATEGORIES.map((cat, idx) => {
        const resolvedAnchors = cat.anchors
          .map(a => {
            if (a.type === "commune") {
              const found = this.nodes.find(n => n.name === a.name);
              return found ? { x: found.x, y: 12, z: found.z } : null;
            }
            const foundC = this.cantons.find(c => c.canton === a.name);
            return foundC ? { x: foundC.x, y: 24, z: foundC.z } : null;
          })
          .filter(Boolean);
        return {
          ...cat,
          idx,
          x: Math.cos(cat.angle) * cat.radius,
          z: Math.sin(cat.angle) * cat.radius,
          resolvedAnchors: resolvedAnchors.length ? resolvedAnchors : [{ x: this.corePos.x, y: 24, z: this.corePos.z }],
        };
      });
    }

    init() {
      this.handleResize();
      this.bindEvents();
      this.renderFrame(0.016);
      if (!this.paused) this.start();
    }

    bindEvents() {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.canvas.parentElement || this.canvas);
      this.canvas.addEventListener("pointerdown", this.handlePointerDown);
      window.addEventListener("pointermove", this.handlePointerMove);
      window.addEventListener("pointerup", this.handlePointerUp);
      this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
      document.addEventListener("visibilitychange", this.handleVisibility);
    }

    handleResize() {
      const rect = (this.canvas.parentElement || this.canvas).getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(320, Math.floor(rect.width));
      this.height = Math.max(360, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.paused) this.renderFrame(0);
    }

    setMode(mode) {
      if (!["territory", "streams", "medallion", "hvd"].includes(mode)) return;
      this.mode = mode;
      if (mode === "medallion") {
        this.targetRotX = 0.46;
        this.targetRotY = -0.58;
      } else if (mode === "streams") {
        this.targetRotX = 0.66;
        this.targetRotY = -0.26;
      } else if (mode === "hvd") {
        this.targetRotX = 0.58;
        this.targetRotY = -0.38;
      } else {
        this.targetRotX = 0.72;
        this.targetRotY = -0.34;
      }
      if (this.paused) {
        this.medallionMorph = mode === "medallion" ? 1 : 0;
        this.streamsMorph = mode === "streams" ? 1 : 0;
        this.hvdMorph = mode === "hvd" ? 1 : 0;
        this.rotX = this.targetRotX;
        this.rotY = this.targetRotY;
        this.renderFrame(0);
      }
    }

    selectCanton(cantonName) {
      const found = this.cantons.find(c => c.canton === cantonName);
      if (!found) return;
      this.selectedCanton = found.canton;
      if (this.paused) this.renderFrame(0);
    }

    zoomBy(delta) {
      this.targetZoom = Math.min(1.55, Math.max(0.72, this.targetZoom + delta));
      if (this.paused) {
        this.zoom = this.targetZoom;
        this.renderFrame(0);
      }
    }

    resetCamera() {
      this.targetZoom = 1.0;
      this.setMode(this.mode);
      this.autoOrbit = true;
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

    handlePointerDown(e) {
      this.isDragging = true;
      this.dragMoved = false;
      this.autoOrbit = false;
      this.dragStart = {
        x: e.clientX,
        y: e.clientY,
        rotY: this.targetRotY,
        rotX: this.targetRotX,
      };
      this.canvas.style.cursor = "grabbing";
    }

    handlePointerMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;

      if (this.isDragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.targetRotY = this.dragStart.rotY + dx * 0.0075;
        this.targetRotX = Math.max(0.24, Math.min(1.25, this.dragStart.rotX + dy * 0.0065));
        if (this.paused) {
          this.rotY = this.targetRotY;
          this.rotX = this.targetRotX;
          this.renderFrame(0);
        }
        return;
      }

      if (lx < 0 || ly < 0 || lx > rect.width || ly > rect.height) {
        if (this.hoveredNode) {
          this.hoveredNode = null;
          this.onHoverEntity(null);
        }
        return;
      }

      // Raycast nearest canton beacon first, then nearest commune
      let best = null;
      let bestDist = 26;
      for (let i = 0; i < this.projectedCantons.length; i++) {
        const c = this.projectedCantons[i];
        const d = Math.hypot(c.sx - lx, c.sy - ly);
        if (d < bestDist) {
          bestDist = d;
          best = { type: "canton", ...c };
        }
      }
      if (!best) {
        bestDist = 14;
        for (let i = 0; i < this.projectedCommunes.length; i++) {
          const n = this.projectedCommunes[i];
          const d = Math.hypot(n.sx - lx, n.sy - ly);
          if (d < bestDist) {
            bestDist = d;
            best = { type: "commune", ...n };
          }
        }
      }

      this.hoveredNode = best;
      this.canvas.style.cursor = best ? "pointer" : "grab";
      this.onHoverEntity(best ? { ...best, x: lx, y: ly } : null);
    }

    handlePointerUp() {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.style.cursor = this.hoveredNode ? "pointer" : "grab";

      if (!this.dragMoved && this.hoveredNode) {
        const canton = this.hoveredNode.canton;
        this.selectedCanton = canton;
        this.onSelectCanton(canton, this.hoveredNode);
      }
    }

    handlePointerLeave() {
      if (!this.isDragging) {
        this.hoveredNode = null;
        this.onHoverEntity(null);
      }
    }

    handleVisibility() {
      if (document.hidden) this.stop();
      else if (!this.paused) this.start();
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

    project(x, y, z) {
      // Rotate around Y then X
      const cy = Math.cos(this.rotY);
      const sy = Math.sin(this.rotY);
      const rx = x * cy - z * sy;
      const rz1 = x * sy + z * cy;

      const cx = Math.cos(this.rotX);
      const sx = Math.sin(this.rotX);
      const ry = y * cx - rz1 * sx;
      const rz = y * sx + rz1 * cx;

      const baseScale = Math.min(this.width, this.height) / 480;
      const fov = 840;
      const depth = fov / (fov + rz + 320);
      const s = depth * baseScale * this.zoom * 1.16;

      return {
        sx: this.width * 0.5 + rx * s,
        sy: this.height * 0.54 - ry * s,
        depth,
        rz,
        scale: s,
      };
    }

    renderFrame(dt) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      ctx.clearRect(0, 0, w, h);

      this.time += dt;
      if (this.autoOrbit && !this.isDragging && !this.hoveredNode && !this.paused) {
        this.targetRotY += dt * 0.11;
      }

      // Smooth damped camera & mode morphing (frame-rate independent 60/120fps)
      const lerp = this.paused ? 1 : Math.min(1, 1 - Math.exp(-6.5 * dt));
      this.rotY += (this.targetRotY - this.rotY) * lerp;
      this.rotX += (this.targetRotX - this.rotX) * lerp;
      this.zoom += (this.targetZoom - this.zoom) * lerp;

      const targetMedallion = this.mode === "medallion" ? 1 : 0;
      const targetStreams = this.mode === "streams" ? 1 : 0;
      const targetHvd = this.mode === "hvd" ? 1 : 0;
      this.medallionMorph += (targetMedallion - this.medallionMorph) * lerp;
      this.streamsMorph += (targetStreams - this.streamsMorph) * lerp;
      this.hvdMorph += (targetHvd - this.hvdMorph) * lerp;

      // Ambient holographic radial core glow
      const bgGlow = ctx.createRadialGradient(w * 0.5, h * 0.52, 10, w * 0.5, h * 0.52, Math.max(w, h) * 0.54);
      bgGlow.addColorStop(0, "rgba(0, 161, 222, 0.16)");
      bgGlow.addColorStop(0.45, "rgba(16, 185, 129, 0.05)");
      bgGlow.addColorStop(1, "rgba(7, 10, 18, 0)");
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, w, h);

      this.drawCoordinateGrid(ctx);

      if (this.medallionMorph > 0.02) {
        this.drawMedallionLayers(ctx, this.medallionMorph, dt);
      }

      this.drawGeodesicMesh(ctx);
      this.drawCommunesAndBeacons(ctx);

      if (this.streamsMorph > 0.02) {
        this.drawTelemetryStreams(ctx, this.streamsMorph);
      }

      if (this.hvdMorph > 0.02) {
        this.drawHvdClusters(ctx, this.hvdMorph);
      }
    }

    drawCoordinateGrid(ctx) {
      const yBase = -26 - this.medallionMorph * 66;
      const extent = 210;
      const step = 42;

      ctx.save();
      ctx.lineWidth = 1;
      for (let v = -extent; v <= extent; v += step) {
        const isAxis = v === 0;
        ctx.strokeStyle = isAxis ? "rgba(0, 161, 222, 0.20)" : "rgba(148, 163, 184, 0.075)";
        const p1 = this.project(v, yBase, -extent);
        const p2 = this.project(v, yBase, extent);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();

        const p3 = this.project(-extent, yBase, v);
        const p4 = this.project(extent, yBase, v);
        ctx.beginPath();
        ctx.moveTo(p3.sx, p3.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.stroke();
      }

      // Subtle holographic compass ring
      ctx.strokeStyle = "rgba(0, 161, 222, 0.16)";
      ctx.beginPath();
      const ringR = 225;
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const p = this.project(Math.cos(a) * ringR, yBase, Math.sin(a) * ringR);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();

      // North marker
      const north = this.project(0, yBase, -ringR - 18);
      ctx.fillStyle = "rgba(56, 189, 248, 0.65)";
      ctx.font = "600 10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("N · 50.18°", north.sx, north.sy);
      ctx.restore();
    }

    drawMedallionLayers(ctx, alpha, dt) {
      const planes = [
        { y: -72, label: t("BRONZE · Archives .json.gz Immuables"), color: "#F59E0B", fill: "rgba(245, 158, 11, 0.07)" },
        { y: 0, label: t("SILVER · dbt SQL + Sanitizer Zero-PII"), color: "#00A1DE", fill: "rgba(0, 161, 222, 0.08)" },
        { y: 74, label: t("GOLD · 31 Tables Parquet ZSTD"), color: "#10B981", fill: "rgba(16, 185, 129, 0.09)" },
      ];

      ctx.save();
      ctx.globalAlpha = alpha;
      const halfX = 148;
      const halfZ = 188;

      planes.forEach(pl => {
        const corners = [
          this.project(-halfX, pl.y, -halfZ),
          this.project(halfX, pl.y, -halfZ),
          this.project(halfX, pl.y, halfZ),
          this.project(-halfX, pl.y, halfZ),
        ];
        ctx.beginPath();
        ctx.moveTo(corners[0].sx, corners[0].sy);
        for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].sx, corners[i].sy);
        ctx.closePath();
        ctx.fillStyle = pl.fill;
        ctx.fill();
        ctx.strokeStyle = pl.color;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Layer badge pill on right edge (frosted obsidian backdrop for crisp legibility)
        const anchor = this.project(halfX + 18, pl.y, 0);
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        const tw = ctx.measureText(pl.label).width + 14;
        const bx = Math.min(this.width - tw - 10, anchor.sx);
        ctx.fillStyle = "rgba(7, 11, 20, 0.84)";
        ctx.strokeStyle = pl.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, anchor.sy - 9, tw, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pl.color;
        ctx.textAlign = "left";
        ctx.fillText(pl.label, bx + 7, anchor.sy + 3.5);
      });

      // Ascending data packets passing Bronze -> Silver -> Gold
      this.medallionPackets.forEach(pkt => {
        if (!this.paused) {
          pkt.progress = (pkt.progress + pkt.speed * dt) % 1;
        }
        const y = -72 + pkt.progress * 146;
        const p = this.project(pkt.x, y, pkt.z);
        const pTail = this.project(pkt.x, Math.max(-72, y - 16), pkt.z);

        ctx.strokeStyle = pkt.progress > 0.66 ? "#10B981" : (pkt.progress > 0.33 ? "#38BDF8" : "#F59E0B");
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pTail.sx, pTail.sy);
        ctx.lineTo(p.sx, p.sy);
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 2.2 * p.depth, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    drawGeodesicMesh(ctx) {
      const elevY = this.medallionMorph * 74;
      ctx.save();
      ctx.lineWidth = 1;

      for (let i = 0; i < this.edges.length; i++) {
        const [ia, ib, sameCanton] = this.edges[i];
        const a = this.nodes[ia];
        const b = this.nodes[ib];
        const waveA = Math.sin(this.time * 1.4 + a.phase) * 2.5;
        const waveB = Math.sin(this.time * 1.4 + b.phase) * 2.5;

        const pa = this.project(a.x, elevY + waveA, a.z);
        const pb = this.project(b.x, elevY + waveB, b.z);

        const isSel = a.canton === this.selectedCanton && b.canton === this.selectedCanton;
        if (isSel) {
          ctx.strokeStyle = "rgba(56, 189, 248, 0.52)";
          ctx.lineWidth = 1.35;
        } else if (sameCanton) {
          ctx.strokeStyle = "rgba(0, 161, 222, 0.24)";
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
          ctx.lineWidth = 0.85;
        }
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCommunesAndBeacons(ctx) {
      const elevY = this.medallionMorph * 74;
      this.projectedCommunes = [];
      this.projectedCantons = [];
      this.luxLabelBox = null;

      // Project & depth-sort all 100 communes
      const projNodes = this.nodes.map(n => {
        const wave = Math.sin(this.time * 1.4 + n.phase) * 2.5;
        const p = this.project(n.x, elevY + wave, n.z);
        return { ...n, ...p, wave };
      });
      projNodes.sort((a, b) => b.rz - a.rz);

      for (let i = 0; i < projNodes.length; i++) {
        const n = projNodes[i];
        const isSelCanton = n.canton === this.selectedCanton;
        const isHovered = this.hoveredNode && this.hoveredNode.lau === n.lau;
        const rad = (n.isChef ? 3.8 : 2.3) * n.depth * (isSelCanton ? 1.25 : 1);

        ctx.save();
        ctx.fillStyle = isHovered ? "#FFFFFF" : (isSelCanton ? n.color : "rgba(148, 163, 184, 0.65)");
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, Math.max(1.5, rad), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        this.projectedCommunes.push(n);
      }

      // Draw 12 Canton Sovereign Beacons (depth sorted)
      const projCantons = this.cantons.map(c => {
        const isSel = c.canton === this.selectedCanton;
        const isHov = this.hoveredNode && this.hoveredNode.canton === c.canton;
        const height = (isSel ? 54 : 30) + c.count * 1.4 + (isHov ? 12 : 0);
        const base = this.project(c.x, elevY, c.z);
        const top = this.project(c.x, elevY + height * (1 - this.medallionMorph * 0.45), c.z);
        return { ...c, base, top, sx: top.sx, sy: top.sy, rz: base.rz, isSel, isHov };
      });
      projCantons.sort((a, b) => b.rz - a.rz);

      for (let i = 0; i < projCantons.length; i++) {
        const c = projCantons[i];
        ctx.save();

        // Holographic vertical pillar gradient
        const grad = ctx.createLinearGradient(c.base.sx, c.base.sy, c.top.sx, c.top.sy);
        grad.addColorStop(0, "rgba(0, 161, 222, 0.08)");
        grad.addColorStop(1, c.isSel || c.isHov ? "#FFFFFF" : c.color);
        ctx.strokeStyle = grad;
        ctx.lineWidth = c.isSel ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(c.base.sx, c.base.sy);
        ctx.lineTo(c.top.sx, c.top.sy);
        ctx.stroke();

        // Pulsing sonar ring at selected or hovered canton base
        if (c.isSel || c.isHov) {
          const pulse = (this.time * 0.9) % 1;
          const ringR = (6 + pulse * 18) * c.base.depth;
          ctx.strokeStyle = c.color;
          ctx.globalAlpha = (1 - pulse) * 0.75;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(c.base.sx, c.base.sy, ringR, ringR * 0.55, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Glowing beacon orb
        const orbR = (c.isSel ? 5.2 : 3.5) * c.top.depth;
        ctx.shadowColor = c.color;
        ctx.shadowBlur = c.isSel ? 16 : 8;
        ctx.fillStyle = c.isSel ? "#FFFFFF" : c.color;
        ctx.beginPath();
        ctx.arc(c.top.sx, c.top.sy, Math.max(2.5, orbR), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Clean HUD label for selected, hovered, or primary cantons (decluttered in streams & hvd modes)
        const showSecondary =
          this.streamsMorph < 0.45 &&
          this.hvdMorph < 0.45 &&
          this.width > 560 &&
          ["Luxembourg", "Esch-sur-Alzette", "Clervaux", "Diekirch", "Echternach", "Remich"].includes(c.canton);
        const showLabel = c.isSel || c.isHov || showSecondary;
        if (showLabel) {
          ctx.font = c.isSel
            ? "700 11px 'Inter', sans-serif"
            : "500 10px 'Inter', sans-serif";
          ctx.textAlign = "center";
          const labelY = c.top.sy - 11;
          if (c.isSel) {
            const textW = ctx.measureText(c.canton).width + 14;
            const bx = c.top.sx - textW * 0.5;
            const by = labelY - 11;
            ctx.fillStyle = "rgba(7, 10, 18, 0.86)";
            ctx.strokeStyle = c.color;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(bx, by, textW, 18, 9);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#FFFFFF";
            ctx.fillText(c.canton, c.top.sx, labelY + 1.5);
            if (c.canton === "Luxembourg") {
              this.luxLabelBox = { x: bx, y: by, w: textW, h: 18 };
            }
          } else {
            ctx.fillStyle = c.isHov ? "#FFFFFF" : "rgba(226, 232, 240, 0.78)";
            ctx.fillText(c.canton, c.top.sx, labelY);
            if (c.canton === "Luxembourg") {
              const textW = ctx.measureText(c.canton).width + 10;
              this.luxLabelBox = { x: c.top.sx - textW * 0.5, y: labelY - 10, w: textW, h: 14 };
            }
          }
        }

        ctx.restore();
        this.projectedCantons.push(c);
      }
    }

    drawTelemetryStreams(ctx, alpha) {
      const coreTop = { x: this.corePos.x, y: 74, z: this.corePos.z };
      ctx.save();
      ctx.globalAlpha = alpha;

      // Floating Gold Core halo above Luxembourg City
      const coreP = this.project(coreTop.x, coreTop.y, coreTop.z);
      const coreHalo = ctx.createRadialGradient(coreP.sx, coreP.sy, 2, coreP.sx, coreP.sy, 32);
      coreHalo.addColorStop(0, "rgba(16, 185, 129, 0.85)");
      coreHalo.addColorStop(0.45, "rgba(0, 161, 222, 0.35)");
      coreHalo.addColorStop(1, "rgba(0, 161, 222, 0)");
      ctx.fillStyle = coreHalo;
      ctx.beginPath();
      ctx.arc(coreP.sx, coreP.sy, 32, 0, Math.PI * 2);
      ctx.fill();

      this.streams.forEach(st => {
        const mx = (st.x + coreTop.x) * 0.5;
        const mz = (st.z + coreTop.z) * 0.5;
        const steps = 28;

        // Draw arc curve
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const inv = 1 - t;
          const x = inv * inv * st.x + 2 * inv * t * mx + t * t * coreTop.x;
          const y = inv * inv * 6 + 2 * inv * t * st.peakY + t * t * coreTop.y;
          const z = inv * inv * st.z + 2 * inv * t * mz + t * t * coreTop.z;
          const p = this.project(x, y, z);
          if (i === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        }
        ctx.strokeStyle = st.color;
        ctx.globalAlpha = alpha * 0.36;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Traveling glowing telemetry pulse along arc
        const tPulse = (this.time * st.speed + st.offset) % 1;
        const inv = 1 - tPulse;
        const px = inv * inv * st.x + 2 * inv * tPulse * mx + tPulse * tPulse * coreTop.x;
        const py = inv * inv * 6 + 2 * inv * tPulse * st.peakY + tPulse * tPulse * coreTop.y;
        const pz = inv * inv * st.z + 2 * inv * tPulse * mz + tPulse * tPulse * coreTop.z;
        const pp = this.project(px, py, pz);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#FFFFFF";
        ctx.shadowColor = st.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, 3.2 * pp.depth, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Origin node + non-overlapping perimeter pill label
        const origP = this.project(st.x, 8, st.z);
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(origP.sx, origP.sy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (this.width > 540) {
          ctx.font = "600 9.5px 'JetBrains Mono', monospace";
          const tw = ctx.measureText(st.label).width + 12;
          const lx = Math.max(tw * 0.5 + 8, Math.min(this.width - tw * 0.5 - 8, origP.sx + (st.ox || 0)));
          const ly = origP.sy + (st.oy || 14);
          ctx.fillStyle = "rgba(7, 11, 20, 0.82)";
          ctx.strokeStyle = `${st.color}66`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(lx - tw * 0.5, ly - 9, tw, 17, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
          ctx.textAlign = "center";
          ctx.fillText(st.label, lx, ly + 3);
        }
      });

      ctx.restore();
    }

    drawHvdClusters(ctx, alpha) {
      if (!this.hvdPoles || !this.hvdPoles.length) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      // Subtle holographic orbital ring at elevated HVD altitude
      const ringR = 196;
      const ringY = 74;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const p = this.project(Math.cos(a) * ringR, ringY, Math.sin(a) * ringR);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Project poles with smooth levitation & draw curved energy filaments + data pulses
      const projectedPoles = this.hvdPoles.map(pole => {
        const poleY = pole.y + Math.sin(this.time * 1.3 + pole.idx * 1.25) * 4.2;
        const p = this.project(pole.x, poleY, pole.z);

        pole.resolvedAnchors.forEach((anchor, aIdx) => {
          const mx = (pole.x + anchor.x) * 0.5;
          const mz = (pole.z + anchor.z) * 0.5;
          const my = Math.max(poleY, anchor.y) + 26;
          const steps = 24;

          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const inv = 1 - t;
            const x = inv * inv * pole.x + 2 * inv * t * mx + t * t * anchor.x;
            const y = inv * inv * poleY + 2 * inv * t * my + t * t * anchor.y;
            const z = inv * inv * pole.z + 2 * inv * t * mz + t * t * anchor.z;
            const pt = this.project(x, y, z);
            if (i === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.strokeStyle = pole.color;
          ctx.globalAlpha = alpha * 0.42;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Traveling luminous data pulse along energy filament
          const tPulse = (this.time * (0.28 + pole.idx * 0.03) + aIdx * 0.31) % 1;
          const inv = 1 - tPulse;
          const px = inv * inv * pole.x + 2 * inv * tPulse * mx + tPulse * tPulse * anchor.x;
          const py = inv * inv * poleY + 2 * inv * tPulse * my + tPulse * tPulse * anchor.y;
          const pz = inv * inv * pole.z + 2 * inv * tPulse * mz + tPulse * tPulse * anchor.z;
          const pp = this.project(px, py, pz);

          ctx.globalAlpha = alpha;
          ctx.fillStyle = "#FFFFFF";
          ctx.shadowColor = pole.color;
          ctx.shadowBlur = 11;
          ctx.beginPath();
          ctx.arc(pp.sx, pp.sy, 2.8 * pp.depth, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;

          // Anchor target ring
          const ap = this.project(anchor.x, anchor.y, anchor.z);
          ctx.globalAlpha = alpha * 0.65;
          ctx.strokeStyle = pole.color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(ap.sx, ap.sy, 4.5 * ap.depth, 0, Math.PI * 2);
          ctx.stroke();
        });

        return { pole, poleY, p };
      });

      // Depth-sort poles back-to-front
      projectedPoles.sort((a, b) => b.p.rz - a.p.rz);

      const ringCenter = this.project(0, 76, 0);
      const compact = this.width < 520;
      const pillH = compact ? 26 : 30;
      const placedBoxes = this.luxLabelBox ? [{ ...this.luxLabelBox }] : [];

      projectedPoles.forEach(({ pole, p }) => {
        // Pulsing orbital aura ring + glowing pole orb
        const pulse = (this.time * 0.7 + pole.idx * 0.2) % 1;
        ctx.globalAlpha = alpha * (1 - pulse) * 0.65;
        ctx.strokeStyle = pole.color;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, (7 + pulse * 11) * p.depth, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.shadowColor = pole.color;
        ctx.shadowBlur = 16;
        ctx.fillStyle = pole.color;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(4, 5.2 * p.depth), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(1.8, 2.2 * p.depth), 0, Math.PI * 2);
        ctx.fill();

        // Measure frosted obsidian pill label
        const titleFont = compact ? "600 9.5px 'Inter', sans-serif" : "600 10.5px 'Inter', sans-serif";
        const subFont = compact ? "600 8px 'JetBrains Mono', monospace" : "600 8.8px 'JetBrains Mono', monospace";
        const subText = `${t(pole.datasets > 1 ? "{n} datasets" : "{n} dataset", { n: pole.datasets })} · UE 2023/138`;

        ctx.font = titleFont;
        const titleW = ctx.measureText(pole.label).width;
        ctx.font = subFont;
        const subW = ctx.measureText(subText).width;
        const pillW = Math.ceil(Math.max(titleW, subW) + 22);

        // Radial outward placement from orbital ring center
        const dx = p.sx - ringCenter.sx;
        const dy = p.sy - ringCenter.sy;
        const dist = Math.hypot(dx, dy) || 1;
        let lx = p.sx + (dx / dist) * (compact ? 22 : 30);
        let ly = p.sy + (dy / dist) * (compact ? 18 : 22);

        const minX = pillW * 0.5 + 8;
        const maxX = this.width - pillW * 0.5 - 8;
        const minY = pillH * 0.5 + 8;
        const maxY = this.height - pillH * 0.5 - 8;
        lx = Math.max(minX, Math.min(maxX, lx));
        ly = Math.max(minY, Math.min(maxY, ly));

        // 2D collision-avoidance pass against Luxembourg label & sibling HVD pills
        const pad = 6;
        for (let iter = 0; iter < 8; iter++) {
          let moved = false;
          const curLeft = lx - pillW * 0.5;
          const curTop = ly - pillH * 0.5;
          for (let b = 0; b < placedBoxes.length; b++) {
            const box = placedBoxes[b];
            const overlapX = Math.min(curLeft + pillW + pad, box.x + box.w + pad) - Math.max(curLeft, box.x);
            const overlapY = Math.min(curTop + pillH + pad, box.y + box.h + pad) - Math.max(curTop, box.y);
            if (overlapX > 0 && overlapY > 0) {
              const boxCy = box.y + box.h * 0.5;
              const dirY = ly >= boxCy ? 1 : -1;
              ly = Math.max(minY, Math.min(maxY, ly + dirY * (overlapY + 2)));
              if (ly === minY || ly === maxY) {
                const boxCx = box.x + box.w * 0.5;
                const dirX = lx >= boxCx ? 1 : -1;
                lx = Math.max(minX, Math.min(maxX, lx + dirX * Math.min(24, overlapX * 0.5)));
              }
              moved = true;
            }
          }
          if (!moved) break;
        }

        const bx = lx - pillW * 0.5;
        const by = ly - pillH * 0.5;
        placedBoxes.push({ x: bx, y: by, w: pillW, h: pillH });

        // Subtle leader connector from orb to pill edge
        ctx.globalAlpha = alpha * 0.45;
        ctx.strokeStyle = pole.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo(lx, ly);
        ctx.stroke();

        // Frosted obsidian pill backdrop
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "rgba(7, 11, 20, 0.88)";
        ctx.strokeStyle = `${pole.color}aa`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, pillW, pillH, 9);
        ctx.fill();
        ctx.stroke();

        // Colored accent dot + title + dataset count
        ctx.fillStyle = pole.color;
        ctx.beginPath();
        ctx.arc(bx + 9, by + 10.5, 2.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = titleFont;
        ctx.fillStyle = "#F8FAFC";
        ctx.textAlign = "left";
        ctx.fillText(pole.label, bx + 15, by + (compact ? 12.5 : 13.5));

        ctx.font = subFont;
        ctx.fillStyle = pole.color;
        ctx.fillText(subText, bx + 15, by + (compact ? 22 : 24.5));
      });

      ctx.restore();
    }
  }

  window.OpenLuxLuxembourg3D = Luxembourg3DTwin;
})();
