import { useCallback, useEffect, useRef, useState } from "react";

/*
 * A 360° portrait the visitor turns. The source is an 8s camera orbit,
 * exported as 72 stills, one per 5° (public/about/orbit/00-71.webp). Frames
 * were picked by angle, not time, because the turn speed in the clip varies;
 * a short cross-dissolve in the clip is skipped. Between two stills the next
 * one fades in by the fraction of the way there, so turning never steps.
 *
 * Nothing moves on its own:
 * - Drag (mouse, pen or touch) turns it; on release it settles on the
 *   nearest of four sides, and that side's chapter shows.
 * - Until someone drags, the head turns up to ±40° toward the mouse.
 * - Arrow keys / Home / End step through the sides (role="slider").
 * Reduced motion: no cursor-following, no easing; steps jump.
 */

const FRAME_COUNT = 72;
const STEP = 360 / FRAME_COUNT;
const frameSrc = (i) => `/about/orbit/${String(i).padStart(2, "0")}.webp`;

const DEG_PER_PX = 0.42; // drag sensitivity
const FOLLOW_MAX = 40; // cursor-follow range, degrees either side of front

const ease = (t) => 1 - (1 - t) ** 3;
const norm = (angle) => ((angle % 360) + 360) % 360;
const sideOf = (angle, count) => Math.round(norm(angle) / (360 / count)) % count;

/**
 * @param {{ label: string, title: string, body: React.ReactNode }[]} sides
 *   One chapter per side, in orbit order: front, right profile, back, left.
 */
const OrbitPortrait = ({ sides, alt }) => {
  const count = sides.length;
  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const nextImgRef = useRef(null);
  const markerRef = useRef(null);
  const angleRef = useRef(0);
  const frameRef = useRef(0);
  const glideRef = useRef(0); // rAF id of the drag glide
  const framesRef = useRef([]);
  const tweenRef = useRef(0);
  const engagedRef = useRef(false);
  const reducedRef = useRef(false);
  const [side, setSide] = useState(0);
  const [engaged, setEngaged] = useState(false);

  // Paint an angle: show the still at or before it, fade the next one in by
  // the fraction between them, and move the dial marker. Straight to the
  // DOM, so turning never re-renders React; React only hears about it when
  // the side changes.
  const paint = useCallback(
    (angle) => {
      angleRef.current = angle;
      const position = norm(angle) / STEP;
      const frame = Math.floor(position) % FRAME_COUNT;
      if (frame !== frameRef.current && imgRef.current && nextImgRef.current) {
        frameRef.current = frame;
        imgRef.current.src = frameSrc(frame);
        nextImgRef.current.src = frameSrc((frame + 1) % FRAME_COUNT);
      }
      if (nextImgRef.current) {
        nextImgRef.current.style.opacity = (position - Math.floor(position)).toFixed(3);
      }
      if (markerRef.current) {
        markerRef.current.style.transform = `translateX(${(norm(angle) / 360) * 100}%)`;
      }
      setSide(sideOf(angle, count));
    },
    [count],
  );

  const stopTween = () => {
    if (tweenRef.current) cancelAnimationFrame(tweenRef.current);
    tweenRef.current = 0;
  };

  // Ease to an angle (continuous, so it takes the short way round).
  const turnTo = useCallback(
    (target) => {
      stopTween();
      const from = angleRef.current;
      const distance = Math.abs(target - from);
      if (reducedRef.current || distance < 0.5) {
        paint(target);
        return;
      }
      const duration = Math.min(900, 260 + distance * 3.2);
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        paint(from + (target - from) * ease(t));
        tweenRef.current = t < 1 ? requestAnimationFrame(tick) : 0;
      };
      tweenRef.current = requestAnimationFrame(tick);
    },
    [paint],
  );

  const sideAngle = useCallback(
    (index) => {
      // The multiple of the side's angle nearest the current angle.
      const span = 360 / count;
      const base = index * span;
      const turns = Math.round((angleRef.current - base) / 360);
      return base + turns * 360;
    },
    [count],
  );

  const engage = () => {
    if (engagedRef.current) return;
    engagedRef.current = true;
    setEngaged(true);
  };

  // --- preload every frame once the portrait is near the viewport ---------
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    let done = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || done) return;
        done = true;
        io.disconnect();
        // Keep the decoded images referenced so swapping a src is instant.
        framesRef.current = Array.from({ length: FRAME_COUNT }, (_, i) => {
          const img = new Image();
          img.src = frameSrc(i);
          img.decode?.().catch(() => {});
          return img;
        });
      },
      { rootMargin: "400px" },
    );
    io.observe(stage);
    return () => io.disconnect();
  }, []);

  // --- reduced motion -----------------------------------------------------
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedRef.current = query.matches;
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // --- cursor-follow, until the visitor takes over ------------------------
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    let target = 0;
    let raf = 0;
    let visible = false;

    const loop = () => {
      raf = 0;
      if (engagedRef.current) return;
      const current = angleRef.current;
      const next = current + (target - current) * 0.12;
      if (Math.abs(target - next) < 0.2) {
        paint(target);
        return; // settled: stop until the mouse moves again
      }
      paint(next);
      raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };

    const onMove = (event) => {
      if (event.pointerType !== "mouse" || engagedRef.current) return;
      if (reducedRef.current || !visible) return;
      const rect = stage.getBoundingClientRect();
      const centre = rect.left + rect.width / 2;
      // Full range at half a viewport away from the portrait's centre.
      const reach = Math.max(window.innerWidth / 2, 1);
      const x = Math.max(-1, Math.min(1, (event.clientX - centre) / reach));
      target = x * FOLLOW_MAX;
      kick();
    };
    const onLeave = () => {
      if (engagedRef.current) return;
      target = 0;
      kick();
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(stage);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [paint]);

  useEffect(
    () => () => {
      stopTween();
      if (glideRef.current) cancelAnimationFrame(glideRef.current);
    },
    [],
  );

  // --- drag ---------------------------------------------------------------
  const drag = useRef(null);

  // The pointer sets a goal; the portrait glides after it, so a jerky mouse
  // or a coarse touch screen still turns it smoothly.
  const glide = () => {
    glideRef.current = 0;
    const d = drag.current;
    if (!d) return;
    const current = angleRef.current;
    const next = current + (d.goal - current) * 0.28;
    paint(Math.abs(d.goal - next) < 0.05 ? d.goal : next);
    if (angleRef.current !== d.goal) glideRef.current = requestAnimationFrame(glide);
  };
  const stopGlide = () => {
    if (glideRef.current) cancelAnimationFrame(glideRef.current);
    glideRef.current = 0;
  };

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    engage();
    stopTween();
    stopGlide();
    drag.current = {
      x: event.clientX,
      angle: angleRef.current,
      goal: angleRef.current,
      lastX: event.clientX,
      lastT: performance.now(),
      velocity: 0, // px per ms
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.velocity = d.velocity * 0.6 + ((event.clientX - d.lastX) / dt) * 0.4;
    d.lastX = event.clientX;
    d.lastT = now;
    d.goal = d.angle + (event.clientX - d.x) * DEG_PER_PX;
    if (!glideRef.current) glideRef.current = requestAnimationFrame(glide);
  };

  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    stopGlide();
    // Carry a little momentum, then settle on the nearest side.
    const flung = d.goal + d.velocity * 140 * DEG_PER_PX;
    const span = 360 / count;
    turnTo(Math.round(flung / span) * span);
  };

  // --- keyboard -----------------------------------------------------------
  const onKeyDown = (event) => {
    const keys = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
    };
    let index = null;
    if (event.key in keys) index = (side + keys[event.key] + count) % count;
    if (event.key === "Home") index = 0;
    if (event.key === "End") index = count - 1;
    if (index === null) return;
    event.preventDefault();
    engage();
    const span = 360 / count;
    // Step in the pressed direction even across the 0/360 seam.
    const step = event.key in keys ? keys[event.key] : null;
    turnTo(step ? Math.round(angleRef.current / span) * span + step * span : sideAngle(index));
  };

  const choose = (index) => {
    engage();
    turnTo(sideAngle(index));
  };

  const current = sides[side];

  return (
    <div className="about-grid items-center">
      <div className="w-full max-w-[25rem]">
        <div className="relative">
          {/* Theme glow behind the frame, as on the old round portrait. */}
          <span
            aria-hidden="true"
            className="absolute -inset-3 rounded-[2.5rem] opacity-30 blur-3xl sm:-inset-6"
            style={{
              background:
                "conic-gradient(from 180deg, rgb(var(--glow-b)), rgb(var(--glow-a)), rgb(var(--glow-c)), rgb(var(--glow-b)))",
            }}
          />
          <div
            ref={stageRef}
            role="slider"
            tabIndex={0}
            aria-label="Turn the portrait"
            aria-valuemin={1}
            aria-valuemax={count}
            aria-valuenow={side + 1}
            aria-valuetext={`${current.title}, side ${side + 1} of ${count}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
            className="orbit-stage relative aspect-[4/5] cursor-grab select-none overflow-hidden rounded-[1.75rem] border bg-surface active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
            style={{ borderColor: "rgb(var(--line) / 0.14)" }}
          >
            {/* A plain <img>: its src is swapped per frame, which next/image's
                optimiser would turn into a fresh request each time. Frames
                are already sized WebP. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={frameSrc(0)}
              alt={alt}
              width={576}
              height={720}
              draggable={false}
              fetchpriority="high"
              className="pointer-events-none h-full w-full object-cover"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={nextImgRef}
              src={frameSrc(1)}
              alt=""
              aria-hidden="true"
              width={576}
              height={720}
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              style={{ opacity: 0 }}
            />

            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium text-ink backdrop-blur transition-opacity duration-500 ${
                engaged ? "opacity-0" : "opacity-100"
              }`}
              style={{
                borderColor: "rgb(var(--line) / 0.16)",
                background: "rgb(var(--surface) / 0.8)",
              }}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
              </svg>
              Drag to turn me around
            </span>
          </div>
        </div>

        {/* Dial: where you are on the circle, and a way to jump to a side. */}
        <div className="mt-6">
          <div
            aria-hidden="true"
            className="relative h-px w-full"
            style={{ background: "rgb(var(--line) / 0.16)" }}
          >
            <span ref={markerRef} className="absolute inset-y-0 left-0 block w-full">
              <span className="absolute -top-[3px] left-0 block h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-accent" />
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4" role="group" aria-label="Jump to a side">
            {sides.map((item, i) => (
              <button
                key={item.title}
                type="button"
                onClick={() => choose(i)}
                aria-current={i === side ? "true" : undefined}
                className={`min-h-[44px] whitespace-nowrap rounded-md px-1 text-left text-xs transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                  i === side ? "text-ink" : "text-muted hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chapters share one grid cell, so the panel never jumps in height.
          With JavaScript, only the current one shows; without it, all four
          read in order. */}
      <div className="orbit-chapters" aria-live="polite">
        {sides.map((item, i) => (
          <div
            key={item.title}
            className="orbit-chapter"
            data-active={i === side ? "true" : "false"}
          >
            <p className="text-sm text-muted">{item.label}</p>
            <h2 className="mt-3 text-fluid-h2 font-semibold text-ink">{item.title}</h2>
            <div className="mt-6 max-w-prose space-y-4 text-fluid-base text-muted">
              {item.body}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default OrbitPortrait;
