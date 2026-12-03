/**
 * Career data shared by the Timeline page (the roles) and the Tech page
 * (which roles used a given tool). Skill names here are canonical: the Tech
 * page matches its tools against them by `skill`.
 *
 * Roles are newest first, like a git log. `end: null` means current.
 */
export const ROLES = [
  {
    id: "silicon-orchard",
    title: "Software Engineer",
    org: "Silicon Orchard Ltd.",
    start: "2024-07",
    end: null,
    skills: [
      "React", "TypeScript", "Next.js", "Node.js", "Redux", "Zustand",
      "Express", "MongoDB", "MySQL", "PostgreSQL", "GraphQL", "AWS",
      "Firebase", "SASS", "Tailwind CSS", "Bootstrap", "Material UI",
      "Shadcn UI", "JavaScript", "PHP", "WordPress",
    ],
  },
  {
    id: "spring-rain",
    title: "Software Engineer",
    org: "Spring Rain Private Ltd.",
    start: "2022-06",
    end: "2024-07",
    skills: [
      "React", "Redux", "SASS", "TypeScript", "Next.js", "WordPress",
      "Node.js", "Express", "MongoDB", "MySQL", "GraphQL", "AWS", "Firebase",
      "Tailwind CSS", "Bootstrap", "Material UI", "Shadcn UI",
    ],
  },
  {
    id: "dcastalia",
    title: "Frontend Developer",
    org: "Dcastalia",
    start: "2020-10",
    end: "2022-06",
    skills: [
      "JavaScript", "PHP", "React", "jQuery", "Node.js", "Express",
      "MongoDB", "MySQL",
    ],
  },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parse = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return { y, m };
};

const toYm = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/** "Jul 2024" */
export const formatMonth = (ym) => {
  const { y, m } = parse(ym);
  return `${MONTHS[m - 1]} ${y}`;
};

/** "2 yrs 5 mos" between two YYYY-MM values; `end` null means `now`. */
export const formatSpan = (start, end, now = new Date()) => {
  const a = parse(start);
  const b = parse(end ?? toYm(now));
  const total = Math.max(1, (b.y - a.y) * 12 + (b.m - a.m));
  const years = Math.floor(total / 12);
  const months = total % 12;
  const parts = [];
  if (years) parts.push(`${years} ${years === 1 ? "yr" : "yrs"}`);
  if (months) parts.push(`${months} ${months === 1 ? "mo" : "mos"}`);
  return parts.join(" ");
};

export const yearOf = (ym, now = new Date()) =>
  ym ? parse(ym).y : now.getFullYear();

/**
 * Each role with its stack split against everything used before it:
 * `added` never appeared in an earlier role, `carried` did. Nothing is
 * reported as dropped: the lists are highlights, not full inventories, so
 * a missing tag is not evidence it stopped being used.
 */
export const rolesWithDiff = () =>
  ROLES.map((role, i) => {
    const earlier = new Set(ROLES.slice(i + 1).flatMap((r) => r.skills));
    const first = i === ROLES.length - 1;
    return {
      ...role,
      first,
      added: role.skills.filter((s) => !earlier.has(s)),
      carried: role.skills.filter((s) => earlier.has(s)),
    };
  });

/** Roles that list a given canonical skill, newest first. */
export const rolesUsing = (skill) =>
  skill ? ROLES.filter((r) => r.skills.includes(skill)) : [];
