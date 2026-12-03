import { useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { PostMeta } from "@/components/PostCard";

import styles from "./BlogIndex.module.css";

/*
 * Latest posts as a reading list with a live cover preview.
 *
 * Hovering or tabbing to a row selects it: its excerpt opens and the preview
 * beside the list wipes up to its cover. The newest post starts selected, and
 * leaving the list keeps the last choice rather than snapping back. Only the
 * visitor's pointer or keyboard changes anything; reduced motion swaps
 * without the wipe or the opening.
 *
 * Below lg there is no preview: each row carries its own thumbnail.
 * `footer` (e.g. a link to the full blog) sits under the preview on lg.
 */
const BlogIndex = ({ posts, footer = null }) => {
  const [active, setActive] = useState(0);
  // The cover being replaced stays fully visible under the incoming one
  // until the wipe finishes, so the swap never flashes the background.
  const [previous, setPrevious] = useState(null);

  const select = (index) => {
    if (index === active) return;
    setPrevious(active);
    setActive(index);
  };

  const current = posts[active];

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:items-start lg:gap-14 xl:gap-20">
      <ul className={styles.list}>
        {posts.map((post, i) => {
          const on = i === active;
          return (
            <li key={post.slug} className={styles.row} data-active={on ? "true" : "false"}>
              <Link
                href={`/blog/${post.slug}`}
                onMouseEnter={() => select(i)}
                onFocus={() => select(i)}
                className={styles.link}
              >
                {post.coverImage && (
                  <span className={`${styles.thumb} lg:hidden`}>
                    <Image
                      fill
                      src={post.coverImage}
                      alt=""
                      sizes="96px"
                      className="object-cover"
                    />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <PostMeta post={post} />
                  <span className={`${styles.title} mt-2 block font-semibold`}>{post.title}</span>
                  {post.excerpt && (
                    <span className={styles.excerpt} aria-hidden={on ? undefined : "true"}>
                      <span className="block overflow-hidden">
                        <span className="block pt-3 text-sm leading-relaxed text-muted">
                          {post.excerpt}
                        </span>
                      </span>
                    </span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* The preview repeats the selected row's link for pointer users; the
          row itself is the accessible link, so this one is hidden from
          assistive tech and the tab order. */}
      <div className={`${styles.aside} hidden lg:block`}>
        <Link
          href={`/blog/${current.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className={styles.preview}
        >
          {posts.map((post, i) => {
            // "shown" is the untouched first state: visible, no wipe on load.
            const state =
              i === active
                ? previous === null
                  ? "shown"
                  : "in"
                : i === previous
                  ? "under"
                  : "out";
            return post.coverImage ? (
              <span key={post.slug} className={styles.cover} data-state={state}>
                <Image
                  fill
                  src={post.coverImage}
                  alt=""
                  sizes="(min-width: 1280px) 34rem, 42vw"
                  priority={i === 0}
                  className="object-cover"
                />
              </span>
            ) : null;
          })}
        </Link>
        {footer && <div className="mt-8">{footer}</div>}
      </div>
    </div>
  );
};

export default BlogIndex;
