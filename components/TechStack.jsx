import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { rolesUsing } from "@/lib/career";
import { LAYERS } from "@/lib/tech";

import styles from "./TechStack.module.css";

/*
 * The toolkit as one product's architecture, screen at the top, servers at
 * the bottom. It starts as an exploded diagram, layers tilted and pulled
 * apart, and assembles into a single block as the visitor scrolls it into
 * view (--p, 0 to 1, set on scroll; nothing moves on its own). Reduced
 * motion shows it assembled.
 *
 * Picking a tool shows what it is and which of my roles used it.
 */

// useLayoutEffect warns during SSR; on the server neither runs anyway.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const clamp01 = (n) => Math.min(1, Math.max(0, n));

const findTool = (id) => {
  for (const layer of LAYERS) {
    const tool = layer.tools.find((t) => t.id === id);
    if (tool) return { tool, layer };
  }
  return { tool: LAYERS[0].tools[0], layer: LAYERS[0] };
};

const ToolIcon = ({ src, size }) => (
  <span className={styles.icon} style={{ width: size, height: size }}>
    <Image src={src} alt="" fill sizes={`${size}px`} className="object-contain" />
  </span>
);

const Detail = ({ tool, layer, className = "" }) => {
  const roles = rolesUsing(tool.skill);
  return (
    <div className={`${styles.detail} ${className}`} aria-live="polite">
      <div className="flex items-center gap-4">
        <ToolIcon src={tool.icon} size={56} />
        <div className="min-w-0">
          <h3 className="text-fluid-h3 font-semibold text-ink">{tool.name}</h3>
          <p className="text-sm text-muted">{layer.name}</p>
        </div>
      </div>
      <p className="mt-4 text-fluid-sm text-muted">{tool.desc}</p>
      {roles.length > 0 && (
        <p className="mt-4 text-sm text-ink">
          Used at{" "}
          {roles.map((role, i) => (
            <span key={role.id}>
              {i > 0 && (i === roles.length - 1 ? " and " : ", ")}
              <Link href={`/timeline#${role.id}`} className="link-underline">
                {role.org}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
};

const TechStack = () => {
  const stackRef = useRef(null);
  const [activeId, setActiveId] = useState("nextjs");
  const active = findTool(activeId);

  // Exploded until scrolled into view, then assembled.
  useIsoLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stack.style.setProperty("--p", "1");
      return undefined;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      const top = stack.getBoundingClientRect().top;
      // Exploded while the stack's top is below mid-screen (as it is on
      // arrival); assembled once it has risen 40% of a screen past that.
      const p = clamp01((vh * 0.5 - top) / (vh * 0.4));
      stack.style.setProperty("--p", p.toFixed(3));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-12 xl:gap-16">
      <ol ref={stackRef} className={styles.stack} aria-label="My stack, from interface to infrastructure">
        {LAYERS.map((layer, i) => {
          const holdsActive = layer.id === active.layer.id;
          return (
            <li key={layer.id} className={styles.layer} style={{ "--i": i }}>
              <div className={styles.label}>
                <h2 className="text-base font-semibold text-ink">{layer.name}</h2>
                <p className="mt-0.5 text-sm text-muted">{layer.blurb}</p>
              </div>
              <ul className="flex flex-wrap gap-2">
                {layer.tools.map((tool) => (
                  <li key={tool.id}>
                    <button
                      type="button"
                      aria-pressed={tool.id === activeId}
                      onClick={() => setActiveId(tool.id)}
                      className={styles.chip}
                    >
                      <ToolIcon src={tool.icon} size={24} />
                      <span>{tool.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {/* Below lg the detail opens inside the layer you picked from. */}
              {holdsActive && (
                <Detail tool={active.tool} layer={active.layer} className="mt-5 lg:hidden" />
              )}
            </li>
          );
        })}
      </ol>

      <div className="hidden lg:sticky lg:top-28 lg:block">
        <Detail tool={active.tool} layer={active.layer} />
      </div>
    </div>
  );
};

export default TechStack;
