"use client";

import { useEffect, useRef, type MutableRefObject } from "react";

interface YuleHeroAtmosphereProps {
  hasCustomBg?: boolean;
  windBiasRef?: MutableRefObject<number>;
  className?: string;
}

interface SnowFlake {
  layer: 0 | 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  rot: number;
  vRot: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
}

function createSpeckSprite(size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const r = size / 2;
    g.fillStyle = "#f0f9ff";
    g.beginPath();
    g.arc(r, r, r * 0.85, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function createBokehSprite(size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, "rgba(240, 249, 255, 1)");
    grad.addColorStop(0.5, "rgba(224, 242, 254, 0.45)");
    grad.addColorStop(1, "rgba(186, 230, 253, 0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function createDendriticSprite(size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const center = size / 2;
    const r = center * 0.84;
    g.translate(center, center);
    g.strokeStyle = "#f0f9ff";
    g.lineWidth = Math.max(1.2, size * 0.055);
    g.lineCap = "round";
    g.beginPath();

    const barbAt = r * 0.58;
    const barbLen = r * 0.32;
    for (let arm = 0; arm < 6; arm++) {
      const angle = (arm * Math.PI) / 3;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      g.moveTo(0, 0);
      g.lineTo(cos * r, sin * r);

      const bx = cos * barbAt;
      const by = sin * barbAt;
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(angle + Math.PI / 4) * barbLen, by + Math.sin(angle + Math.PI / 4) * barbLen);
      g.moveTo(bx, by);
      g.lineTo(bx + Math.cos(angle - Math.PI / 4) * barbLen, by + Math.sin(angle - Math.PI / 4) * barbLen);
    }
    g.stroke();

    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(0, 0, Math.max(1, r * 0.18), 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function createFireflySprite(size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  if (g) {
    const r = size / 2;
    const halo = g.createRadialGradient(r, r, 0, r, r, r);
    halo.addColorStop(0, "rgba(254, 240, 138, 1)");
    halo.addColorStop(0.38, "rgba(245, 158, 11, 0.38)");
    halo.addColorStop(1, "rgba(245, 158, 11, 0)");
    g.fillStyle = halo;
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export function YuleHeroAtmosphere({
  hasCustomBg = false,
  windBiasRef,
  className,
}: YuleHeroAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const speckSprite = createSpeckSprite(12);
    const crystalSprite = createDendriticSprite(28);
    const bokehSprite = createBokehSprite(24);
    const fireflySprite = createFireflySprite(32);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let lastPaintTime = 0;
    let smoothedWind = 0;
    let visible = !document.hidden;
    let flakes: SnowFlake[] = [];
    let fireflies: Firefly[] = [];

    const seed = (w: number, h: number) => {
      const nextFlakes: SnowFlake[] = [];
      for (let i = 0; i < 28; i++) {
        nextFlakes.push({
          layer: 0,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -8 + Math.random() * 18,
          vy: 15 + Math.random() * 14,
          size: 2.2 + Math.random() * 1.8,
          alpha: 0.44 + Math.random() * 0.34,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vRot: 0,
        });
      }
      for (let i = 0; i < 16; i++) {
        nextFlakes.push({
          layer: 1,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -10 + Math.random() * 20,
          vy: 22 + Math.random() * 16,
          size: 8.5 + Math.random() * 4.5,
          alpha: 0.54 + Math.random() * 0.34,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.85,
        });
      }
      for (let i = 0; i < 7; i++) {
        nextFlakes.push({
          layer: 2,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -14 + Math.random() * 28,
          vy: 32 + Math.random() * 20,
          size: 10 + Math.random() * 8,
          alpha: 0.16 + Math.random() * 0.14,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vRot: 0,
        });
      }
      flakes = nextFlakes;

      const nextFireflies: Firefly[] = [];
      for (let i = 0; i < 16; i++) {
        nextFireflies.push({
          x: w * (0.04 + Math.random() * 0.92),
          y: h * (0.52 + Math.random() * 0.4),
          vx: (Math.random() - 0.5) * 8,
          vy: -3.5 + (Math.random() - 0.5) * 6,
          radius: 7.5 + Math.random() * 8.5,
          phase: Math.random() * Math.PI * 2,
          speed: 1.4 + Math.random() * 1.8,
        });
      }
      fireflies = nextFireflies;
    };

    const drawAurora = (tSec: number) => {
      const intensity = hasCustomBg ? 0.9 : 1.05;
      const bandTop = height * 0.01;
      const bandHeight = height * 0.64;

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      const grad1 = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight);
      grad1.addColorStop(0, "rgba(52, 211, 153, 0)");
      grad1.addColorStop(0.28, `rgba(52, 211, 153, ${0.145 * intensity})`);
      grad1.addColorStop(0.64, `rgba(56, 189, 248, ${0.095 * intensity})`);
      grad1.addColorStop(1, "rgba(56, 189, 248, 0)");

      ctx.fillStyle = grad1;
      ctx.beginPath();
      ctx.moveTo(0, bandTop);
      const step = Math.max(24, Math.floor(width / 20));
      for (let x = 0; x <= width + step; x += step) {
        const normX = x / Math.max(1, width);
        const wave =
          Math.sin(normX * 4.2 + tSec * 0.28) * 13 +
          Math.cos(normX * 7.5 - tSec * 0.19) * 6;
        ctx.lineTo(x, bandTop + height * 0.11 + wave);
      }
      ctx.lineTo(width, bandTop + bandHeight);
      ctx.lineTo(0, bandTop + bandHeight);
      ctx.closePath();
      ctx.fill();

      const grad2 = ctx.createLinearGradient(0, bandTop, 0, bandTop + bandHeight * 0.88);
      grad2.addColorStop(0, "rgba(186, 230, 253, 0)");
      grad2.addColorStop(0.32, `rgba(125, 211, 252, ${0.11 * intensity})`);
      grad2.addColorStop(0.7, `rgba(167, 139, 250, ${0.055 * intensity})`);
      grad2.addColorStop(1, "rgba(52, 211, 153, 0)");

      ctx.fillStyle = grad2;
      ctx.beginPath();
      ctx.moveTo(0, bandTop + height * 0.04);
      for (let x = 0; x <= width + step; x += step) {
        const normX = x / Math.max(1, width);
        const wave =
          Math.cos(normX * 3.4 - tSec * 0.22 + 1.1) * 15 +
          Math.sin(normX * 6.1 + tSec * 0.31) * 5;
        ctx.lineTo(x, bandTop + height * 0.17 + wave);
      }
      ctx.lineTo(width, bandTop + bandHeight * 0.88);
      ctx.lineTo(0, bandTop + bandHeight * 0.88);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    const drawFrame = (now: number, dt: number) => {
      const tSec = now * 0.001;
      const targetWind = windBiasRef ? windBiasRef.current * 46 : 0;
      smoothedWind += (targetWind - smoothedWind) * Math.min(1, dt * 4);

      ctx.clearRect(0, 0, width, height);
      drawAurora(tSec);

      for (const f of fireflies) {
        if (dt > 0) {
          f.x += (f.vx + smoothedWind * 0.14) * dt;
          f.y += (f.vy + Math.sin(tSec * 1.1 + f.phase) * 3.2) * dt;
          if (f.x < width * 0.03) f.x = width * 0.95;
          if (f.x > width * 0.97) f.x = width * 0.05;
          if (f.y < height * 0.48) f.y = height * 0.92;
          if (f.y > height * 0.95) f.y = height * 0.5;
        }
        const glow = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tSec * f.speed + f.phase));
        const d = f.radius * 2;
        ctx.globalAlpha = 0.84 * glow;
        ctx.drawImage(fireflySprite, f.x - f.radius, f.y - f.radius, d, d);
      }

      for (const s of flakes) {
        const depthMult = s.layer === 0 ? 0.45 : s.layer === 1 ? 0.95 : 1.55;
        if (dt > 0) {
          s.x += (s.vx + smoothedWind * depthMult + Math.sin(tSec * 1.35 + s.phase) * 10) * dt;
          s.y += s.vy * dt;
          s.rot += s.vRot * dt;

          if (s.y > height + 14) {
            s.y = -10;
            s.x = Math.random() * width;
          }
          if (s.x < -16) s.x = width + 14;
          if (s.x > width + 16) s.x = -14;
        }

        ctx.globalAlpha = s.alpha;
        if (s.layer === 0) {
          ctx.drawImage(speckSprite, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        } else if (s.layer === 1) {
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.drawImage(crystalSprite, -s.size / 2, -s.size / 2, s.size, s.size);
          ctx.restore();
        } else {
          ctx.drawImage(bokehSprite, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(width, height);
      drawFrame(performance.now(), 0);
    };

    const tick = (now: number) => {
      if (!visible) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastPaintTime < 30) return;
      lastPaintTime = now;
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      drawFrame(now, dt);
    };

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible && !reducedMotion) {
        lastTime = performance.now();
        lastPaintTime = 0;
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      } else {
        window.cancelAnimationFrame(rafId);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);

    if (!reducedMotion && visible) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasCustomBg, windBiasRef]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}

/**
 * Lightweight 30fps background snowfall (1x DPR, pre-baked sprites) seated behind page cards
 * so open margins carry calm winter motion with zero GPU contention on Sidebar or hover effects.
 */
export function YuleViewportSnow({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const speckSprite = createSpeckSprite(10);
    const crystalSprite = createDendriticSprite(24);
    const bokehSprite = createBokehSprite(20);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let lastPaintTime = 0;
    let visible = !document.hidden;
    let flakes: SnowFlake[] = [];

    const seed = (w: number, h: number) => {
      const next: SnowFlake[] = [];
      const compactScale = w < 640 ? 0.55 : 1;
      const specks = Math.round(30 * compactScale);
      const crystals = Math.round(12 * compactScale);
      const bokeh = Math.round(6 * compactScale);

      for (let i = 0; i < specks; i++) {
        next.push({
          layer: 0,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -6 + Math.random() * 14,
          vy: 16 + Math.random() * 16,
          size: 2.2 + Math.random() * 1.8,
          alpha: 0.28 + Math.random() * 0.28,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vRot: 0,
        });
      }
      for (let i = 0; i < crystals; i++) {
        next.push({
          layer: 1,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -9 + Math.random() * 18,
          vy: 24 + Math.random() * 18,
          size: 7.5 + Math.random() * 4.5,
          alpha: 0.24 + Math.random() * 0.22,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.65,
        });
      }
      for (let i = 0; i < bokeh; i++) {
        next.push({
          layer: 2,
          x: Math.random() * w,
          y: Math.random() * h,
          vx: -10 + Math.random() * 20,
          vy: 28 + Math.random() * 18,
          size: 9 + Math.random() * 7.5,
          alpha: 0.1 + Math.random() * 0.08,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          vRot: 0,
        });
      }
      flakes = next;
    };

    const drawFrame = (now: number, dt: number) => {
      const tSec = now * 0.001;
      ctx.clearRect(0, 0, width, height);

      for (const s of flakes) {
        if (dt > 0) {
          s.x += (s.vx + Math.sin(tSec * 0.9 + s.phase) * 8) * dt;
          s.y += s.vy * dt;
          s.rot += s.vRot * dt;

          if (s.y > height + 16) {
            s.y = -12;
            s.x = Math.random() * width;
          }
          if (s.x < -16) s.x = width + 14;
          if (s.x > width + 16) s.x = -14;
        }

        ctx.globalAlpha = s.alpha;
        if (s.layer === 0) {
          ctx.drawImage(speckSprite, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        } else if (s.layer === 1) {
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.drawImage(crystalSprite, -s.size / 2, -s.size / 2, s.size, s.size);
          ctx.restore();
        } else {
          ctx.drawImage(bokehSprite, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = width;
      canvas.height = height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      seed(width, height);
      drawFrame(performance.now(), 0);
    };

    const tick = (now: number) => {
      if (!visible) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastPaintTime < 33) return;
      lastPaintTime = now;
      const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      drawFrame(now, dt);
    };

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible && !reducedMotion) {
        lastTime = performance.now();
        lastPaintTime = 0;
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      } else {
        window.cancelAnimationFrame(rafId);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    document.addEventListener("visibilitychange", onVisibility);

    if (!reducedMotion && visible) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
