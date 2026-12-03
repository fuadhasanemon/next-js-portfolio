import Image from "next/image";
import Link from "next/link";

import Reveal from "@/components/Reveal";
import Seo from "@/components/Seo";
import SectionHeading from "@/components/SectionHeading";
import { useRevealGroup } from "@/hooks/useReveal";
import { personSchema } from "@/lib/jsonld";

import Portrait from "@/public/about/fuad-portrait.webp";
import Flash from "@/public/Flash.svg";
import Rocket from "@/public/Rocket.svg";
import Sparkles from "@/public/Sparkles.svg";

const INTERESTS = ["Develop", "Design", "Anime", "Psychology"];

const CONTACTS = [
  {
    label: "Email",
    value: "fuadhasanemon8@gmail.com",
    href: "mailto:fuadhasanemon8@gmail.com",
  },
  {
    label: "LinkedIn",
    value: "Fuad Hasan Emon",
    href: "https://www.linkedin.com/in/fuadhasanemon/",
  },
  {
    label: "Instagram",
    value: "@emonfuad",
    href: "https://www.instagram.com/emonfuad/",
  },
];

const Marker = ({ src }) => (
  <span className="mx-1 inline-flex translate-y-0.5 items-baseline">
    <Image src={src} alt="" aria-hidden="true" className="h-5 w-5 self-center" />
  </span>
);

// The story beside the portrait, read top to bottom.
const CHAPTERS = [
  {
    title: "Who I am",
    body: (
      <p>
        A wizard who loves design and code.
        <Marker src={Rocket} />I develop modern, reactive and user-friendly web
        applications with the current generation of tooling.
      </p>
    ),
  },
  {
    title: "How I work",
    body: (
      <p>
        I believe a perfect blend of UI architecture is one where the goals and
        the needs are accounted for in an elegant, efficient and robust design
        of the user interface.
        <Marker src={Sparkles} />
      </p>
    ),
  },
  {
    title: "Behind the work",
    body: (
      <p>
        Experienced in React.js, Next.js and state management with Redux and
        Zustand, alongside JavaScript, TypeScript, Tailwind CSS and SASS.
        Comfortable with large-scale web applications, cross-browser
        constraints and building genuinely responsive interfaces.
        <Marker src={Flash} />
      </p>
    ),
  },
  {
    title: "Off the clock",
    body: (
      <>
        <p>The things I keep coming back to, at work and away from it.</p>
        <ul className="flex flex-wrap gap-2 pt-1">
          {INTERESTS.map((item) => (
            <li
              key={item}
              className="rounded-full border px-3 py-1 text-sm text-muted"
              style={{ borderColor: "rgb(var(--line) / 0.14)" }}
            >
              {item}
            </li>
          ))}
        </ul>
      </>
    ),
  },
];

export default function About() {
  const revealRef = useRevealGroup();

  return (
    <>
      <Seo
        title="About"
        description="About Fuad Hasan Emon - a software engineer focused on elegant, efficient and robust user interfaces, full-stack React/Next.js products and AI automation."
        path="/about"
        jsonLd={personSchema()}
      />

      <div ref={revealRef} className="shell pb-28 pt-36 sm:pt-40">
        <SectionHeading
          as="h1"
          align="left"
          eyebrow="About"
          title="A little about me"
          lead="Not a widely recognised figure — but not hard to find either."
        />

        {/* Portrait beside the story. On wider screens the portrait stays in
            view while the chapters scroll past it. */}
        <Reveal delay={80} className="about-grid mt-16 items-start sm:mt-20">
          <div className="w-full max-w-[25rem] md:sticky md:top-28">
            <div className="relative">
              {/* Theme glow behind the frame. */}
              <span
                aria-hidden="true"
                className="absolute -inset-3 rounded-[2.5rem] opacity-30 blur-3xl sm:-inset-6"
                style={{
                  background:
                    "conic-gradient(from 180deg, rgb(var(--glow-b)), rgb(var(--glow-a)), rgb(var(--glow-c)), rgb(var(--glow-b)))",
                }}
              />
              <Image
                src={Portrait}
                alt="Fuad Hasan Emon in a navy suit at his office desk, with six small cartoon versions of himself around him and books labelled Technology, Innovation and Success."
                placeholder="blur"
                priority
                sizes="(min-width: 1024px) 25rem, (min-width: 768px) 19rem, 100vw"
                className="relative aspect-square w-full rounded-[1.75rem] border object-cover"
                style={{ borderColor: "rgb(var(--line) / 0.14)" }}
              />
            </div>
          </div>

          <div className="space-y-12 sm:space-y-14">
            {CHAPTERS.map((item, i) => (
              <section key={item.title} aria-labelledby={`about-chapter-${i}`}>
                <h2
                  id={`about-chapter-${i}`}
                  className="text-fluid-h2 font-semibold text-ink"
                >
                  {item.title}
                </h2>
                <div className="mt-5 max-w-prose space-y-4 text-fluid-base text-muted">
                  {item.body}
                </div>
              </section>
            ))}
          </div>
        </Reveal>

        {/* Same grid as the portrait above: the intro sits under the
            portrait, the links line up with the chapter text. */}
        <Reveal
          delay={200}
          className="about-grid mt-16 border-t pt-14 sm:mt-28 sm:pt-20"
          style={{ borderColor: "rgb(var(--line) / 0.1)" }}
        >
          <div className="max-w-[25rem]">
            <p className="eyebrow">Contact</p>
            <p className="mt-4 text-fluid-base text-muted">
              The quickest way to reach me is the form — it tells me what you
              need up front.
            </p>
            <Link href="/#contact" className="btn-primary mt-6">
              Start a project
            </Link>
          </div>

          <div>
            <ul
              className="divide-y border-y"
              style={{ borderColor: "rgb(var(--line) / 0.1)" }}
            >
              {CONTACTS.map((item) => (
                <li key={item.label} style={{ borderColor: "rgb(var(--line) / 0.1)" }}>
                  <a
                    href={item.href}
                    target={item.href.startsWith("mailto:") ? undefined : "_blank"}
                    rel="noreferrer"
                    className="group flex min-h-[44px] items-baseline justify-between gap-4 py-3.5"
                  >
                    <span className="text-sm text-muted">{item.label}</span>
                    <span className="link-underline truncate text-sm text-ink">
                      {item.value}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-12 font-app text-xl tracking-wider text-faint sm:text-2xl">
              dattebayo
            </p>
          </div>
        </Reveal>
      </div>
    </>
  );
}
