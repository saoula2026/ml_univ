import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Lang } from "./evidence";

const T = (lang: Lang) => (en: string, ar: string) => (lang === "ar" ? ar : en);

/* ---------- schematic 3D meta-feature space (positions illustrative) ---------- */

export function FeatureSpace3D({ lang }: { lang: Lang }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const t = T(lang);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch { return undefined; }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1.5, 0.1, 100);
    camera.position.set(4.2, 3.0, 5.2);
    camera.lookAt(0, 0, 0);
    const group = new THREE.Group();
    scene.add(group);
    // deterministic pseudo-random positions (seeded LCG) — schematic only
    let seed = 42;
    const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const cls: number[] = []; const reg: number[] = [];
    for (let i = 0; i < 50; i++) cls.push((rand() - 0.5) * 4, (rand() - 0.5) * 3, (rand() - 0.5) * 4);
    for (let i = 0; i < 22; i++) reg.push((rand() - 0.5) * 4, (rand() - 0.5) * 3, (rand() - 0.5) * 4);
    const mk = (data: number[], color: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(data), 3));
      return new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.24, transparent: true, opacity: 1 }));
    };
    group.add(mk(cls, 0x0284c7)); group.add(mk(reg, 0xd97706));
    const axisMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.7 });
    const axis = (to: [number, number, number]) =>
      new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, -1.5, -2), new THREE.Vector3(...to)]), axisMat);
    group.add(axis([2.4, -1.5, -2])); group.add(axis([-2, 1.9, -2])); group.add(axis([-2, -1.5, 2.4]));
    const resize = () => {
      const w = canvas.clientWidth || 460; const h = canvas.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    let frame = 0; let alive = true;
    const tick = () => {
      if (!alive) return;
      frame = requestAnimationFrame(tick);
      if (!reduced) group.rotation.y += 0.0035;
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      alive = false; cancelAnimationFrame(frame); ro.disconnect();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); (m.material as THREE.Material | undefined)?.dispose?.(); });
      renderer.dispose();
    };
  }, []);
  return (
    <figure className="fig-3d">
      <canvas ref={ref} className="fig-3d-canvas" aria-label={t("Schematic 3D meta-feature space", "فضاء ثلاثي الأبعاد تخطيطي للخصائص")} />
      <div className="fig-3d-legend">
        <span><i className="dot cyan" />{t("Classification ×50", "تصنيف ×50")}</span>
        <span><i className="dot amber" />{t("Regression ×22", "انحدار ×22")}</span>
      </div>
      <figcaption>{t("Meta-feature space — schematic positions. Axes: n rows · entropy · skewness.", "فضاء الخصائص الوصفية — مواضع تخطيطية. المحاور: عدد الصفوف · الإنتروبيا · الالتواء.")}</figcaption>
    </figure>
  );
}

