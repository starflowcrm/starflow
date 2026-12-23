"use client";

import { useEffect, useRef } from "react";

/** Slow drifting stars behind the landing page. Purely decorative, off for reduced motion. */
export function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const css = getComputedStyle(canvas);
    const color = (name: string) => `hsl(${css.getPropertyValue(name).trim().split(/\s+/).join(", ")})`;
    const colors = [color("--paper"), color("--apricot-light"), color("--olive-light")];
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastY = scrollY;
    let stars: { x: number; y: number; depth: number; color: string; phase: number }[] = [];

    const resize = () => {
      // Phones fire resize when the address bar slides away: keep the stars then
      if (innerWidth === width && Math.abs(innerHeight - height) < 150) return;
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round(Math.min(180, (width * height) / 8000)) }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        depth: Math.random(),
        color: colors[Math.random() < 0.7 ? 0 : 1 + (i % 2)],
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (time: number) => {
      const scrolled = scrollY - lastY;
      lastY = scrollY;
      ctx.clearRect(0, 0, width, height);
      for (const star of stars) {
        star.x = (star.x + 0.05 + star.depth * 0.2) % (width + 10);
        star.y = (star.y - 0.02 - star.depth * 0.08 - scrolled * star.depth * 0.4 + height * 2) % height;
        ctx.globalAlpha = (0.25 + star.depth * 0.55) * (0.55 + 0.45 * Math.sin(time / (700 + star.depth * 900) + star.phase));
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(star.x, star.y, 0.4 + star.depth * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };

    resize();
    frame = requestAnimationFrame(draw);
    addEventListener("resize", resize, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="sf-fx" />;
}
