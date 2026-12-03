import Image from "next/image";
import Link from "next/link";

import { formatDate } from "@/components/PostCard";
import Reveal from "@/components/Reveal";

import styles from "./BlogShowcase.module.css";

/*
 * Homepage writing section: a left-aligned header with the blog link beside
 * the lead, the newest post as a full-width feature, then the next three as
 * cards. Covers zoom, dim and show a "+" only on hover or keyboard focus;
 * nothing moves on its own.
 */

const Meta = ({ post }) => (
  <p className="font-space text-xs text-faint">
    {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
    {post.publishedAt && post.readingTime && <span aria-hidden="true"> · </span>}
    {post.readingTime && <span>{post.readingTime} min read</span>}
  </p>
);

const Pill = ({ children }) =>
  children ? <span className={styles.pill}>{children}</span> : null;

// The title next to the cover already names the post, so the cover is decorative.
const Cover = ({ post, sizes }) => (
  <span className={styles.media}>
    {post.coverImage && (
      <Image fill src={post.coverImage} alt="" sizes={sizes} className={styles.img} />
    )}
    <span className={styles.shade} aria-hidden="true" />
    <span className={styles.plus} aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </span>
    <span className={`${styles.corner} ${styles.tl}`} aria-hidden="true" />
    <span className={`${styles.corner} ${styles.tr}`} aria-hidden="true" />
    <span className={`${styles.corner} ${styles.bl}`} aria-hidden="true" />
    <span className={`${styles.corner} ${styles.br}`} aria-hidden="true" />
  </span>
);

const BlogShowcase = ({ posts }) => {
  const [lead, ...rest] = posts;

  return (
    <>
      <header>
        <Reveal as="p" y={12} blur={3}>
          <span className={styles.tag}>Writing</span>
        </Reveal>
        <Reveal as="h2" delay={60} y={18} className={`${styles.heading} mt-5 text-ink`}>
          Things I&apos;m building and learning
        </Reveal>
        <Reveal
          delay={120}
          y={14}
          className="mt-6 flex flex-col items-start gap-6 md:flex-row md:items-end md:justify-between"
        >
          <p className="max-w-[30rem] text-fluid-base text-muted">
            Notes on AI agents, automation and modern web engineering, written
            while building the things they describe.
          </p>
          <Link href="/blog" className="btn-primary shrink-0">
            View all posts
          </Link>
        </Reveal>
      </header>

      <Reveal as="article" y={26} className="mt-14">
        <Link href={`/blog/${lead.slug}`} className={`${styles.link} ${styles.featured}`}>
          <Cover post={lead} sizes="(max-width: 1023px) 100vw, 600px" />
          <span className={styles.body}>
            <span className={styles.badge}>Latest</span>
            <span className={`${styles.featuredTitle} text-ink`}>{lead.title}</span>
            {lead.excerpt && (
              <span className="mt-5 block max-w-[34rem] text-fluid-base text-muted">{lead.excerpt}</span>
            )}
            <span className={styles.footer}>
              <Meta post={lead} />
              <Pill>{lead.category}</Pill>
            </span>
          </span>
        </Link>
      </Reveal>

      {rest.length > 0 && (
        <div className="mt-[25px] grid gap-[25px] sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((post, i) => (
            <Reveal as="article" key={post.slug} delay={i * 110} y={26}>
              <Link href={`/blog/${post.slug}`} className={`${styles.link} ${styles.card}`}>
                <Cover post={post} sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px" />
                <span className="mt-4 block text-[1.0625rem] font-semibold leading-snug text-ink">
                  {post.title}
                </span>
                <span className="mt-3 flex items-center justify-between gap-4">
                  <Meta post={post} />
                  <Pill>{post.category}</Pill>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      )}
    </>
  );
};

export default BlogShowcase;
