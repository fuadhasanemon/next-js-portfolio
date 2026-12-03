import { useEffect, useRef, useState } from "react";

import { formatMonth, formatSpan, rolesWithDiff, yearOf } from "@/lib/career";

import styles from "./TimeLine.module.css";

/*
 * The career read like a git log: newest first, one commit per role, each
 * showing what it added to the stack.
 *
 * Scroll drives everything (nothing moves on its own):
 * - the rail fills down to wherever the reader is;
 * - each node lights up once passed;
 * - on wider screens, a large year beside the log counts back through the
 *   role being read, with its fill rising as the role is read through.
 * Reduced motion keeps the same states but drops the transitions (CSS).
 */

const ROLES = rolesWithDiff();

// The reading line: a role counts as "being read" once its top crosses it.
const READ_LINE = 0.45;

const clamp01 = (n) => Math.min(1, Math.max(0, n));

const TimeLine = () => {
  const listRef = useRef(null);
  const fillRef = useRef(null);
  const yearRef = useRef(null);
  const yearWrapRef = useRef(null);
  const orgRef = useRef(null);
  const [now, setNow] = useState(null);

  // The current role's length is worked out on the visitor's clock, not the
  // build's, so a statically built page never shows a stale duration.
  useEffect(() => setNow(new Date()), []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    const items = Array.from(list.querySelectorAll("[data-role]"));
    let raf = 0;

    const update = () => {
      raf = 0;
      const line = window.innerHeight * READ_LINE;
      const listBox = list.getBoundingClientRect();
      const overall = clamp01((line - listBox.top) / listBox.height);
      if (fillRef.current) fillRef.current.style.transform = `scaleY(${overall})`;

      let active = 0;
      let within = 0;
      items.forEach((item, i) => {
        const box = item.getBoundingClientRect();
        const passed = box.top <= line;
        item.dataset.passed = passed ? "true" : "false";
        if (passed) {
          active = i;
          within = clamp01((line - box.top) / Math.max(box.height, 1));
        }
      });

      // Count back from the role's last year to its first as it is read.
      const role = ROLES[active];
      const from = yearOf(role.end, new Date());
      const to = yearOf(role.start);
      const year = Math.round(from - (from - to) * within);
      if (yearRef.current && yearRef.current.textContent !== String(year)) {
        yearRef.current.textContent = String(year);
      }
      if (yearWrapRef.current) {
        yearWrapRef.current.style.setProperty("--fill", `${(within * 100).toFixed(1)}%`);
      }
      if (orgRef.current && orgRef.current.textContent !== role.org) {
        orgRef.current.textContent = role.org;
      }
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
    <div className="md:grid md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:gap-12 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-20">
      {/* The year the reader is at. Decorative: every role states its dates. */}
      <div aria-hidden="true" className="hidden md:block">
        <div className="sticky top-32">
          <p ref={yearWrapRef} className={styles.year}>
            <span ref={yearRef} suppressHydrationWarning>
              {yearOf(null)}
            </span>
          </p>
          <p ref={orgRef} className="mt-3 text-sm text-muted">
            {ROLES[0].org}
          </p>
        </div>
      </div>

      <ol ref={listRef} className={`${styles.log} relative`}>
        <span aria-hidden="true" className={styles.rail} />
        <span aria-hidden="true" ref={fillRef} className={styles.railFill} />

        {ROLES.map((role) => {
          const current = role.end === null;
          return (
            <li
              key={role.id}
              id={role.id}
              data-role
              data-passed="false"
              className={`${styles.role} scroll-mt-32`}
            >
              <span aria-hidden="true" className={styles.node} />

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <h2 className="text-fluid-h3 font-semibold text-ink">{role.title}</h2>
                {current && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[0.7rem] font-medium text-onAccent"
                    style={{ background: "rgb(var(--accent))" }}
                  >
                    Current
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-fluid-base text-ink/80">{role.org}</p>
              <p className="mt-1 text-sm text-muted">
                <time dateTime={role.start}>{formatMonth(role.start)}</time>
                {" to "}
                {current ? (
                  "now"
                ) : (
                  <time dateTime={role.end}>{formatMonth(role.end)}</time>
                )}
                <span className="text-faint">, </span>
                <span suppressHydrationWarning>
                  {formatSpan(role.start, role.end, now ?? undefined)}
                </span>
              </p>

              {/* The diff: what this role added to the stack. */}
              <div className={styles.diff}>
                <p className="text-sm font-medium text-ink">
                  {role.first ? "Where it started" : "New in this role"}
                </p>
                <ul className={styles.added}>
                  {role.added.map((skill) => (
                    <li key={skill}>
                      <span aria-hidden="true" className={styles.plus}>
                        +
                      </span>
                      {skill}
                    </li>
                  ))}
                </ul>
              </div>

              {role.carried.length > 0 && (
                <details className={styles.carried}>
                  <summary className="text-sm text-muted">
                    Carried over from earlier roles ({role.carried.length})
                  </summary>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {role.carried.map((skill) => (
                      <li
                        key={skill}
                        className="rounded-md border px-2 py-0.5 text-[0.75rem] text-muted"
                        style={{ borderColor: "rgb(var(--line) / 0.14)" }}
                      >
                        {skill}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default TimeLine;
