/**
 * The toolkit, arranged as the layers of a product, top (what people see) to
 * bottom (what it runs on). `skill` is the canonical name in lib/career.js,
 * used to show which roles a tool was used in; null when it isn't tracked
 * per role.
 */
export const LAYERS = [
  {
    id: "interface",
    name: "Interface",
    blurb: "What people see and touch",
    tools: [
      { id: "react", name: "React", icon: "/icons/react-original.svg", skill: "React", desc: "A free and open-source front-end JavaScript library for building user interfaces based on components." },
      { id: "nextjs", name: "Next.js", icon: "/icons/nextjs-original.svg", skill: "Next.js", desc: "An open-source web development framework providing React-based web applications." },
      { id: "gatsby", name: "Gatsby", icon: "/icons/gatsby-original.webp", skill: null, desc: "A React-based open-source framework for creating static websites and apps, known for its speed and performance." },
      { id: "tailwind", name: "Tailwind CSS", icon: "/icons/tailwindcss-plain.svg", skill: "Tailwind CSS", desc: "A utility-first CSS framework for rapidly building modern websites without ever leaving your HTML." },
      { id: "sass", name: "SASS", icon: "/icons/sass-original.svg", skill: "SASS", desc: "CSS with superpowers. The most powerful professional grade CSS extension language in the world." },
      { id: "mui", name: "Material UI", icon: "/icons/materialui-original.svg", skill: "Material UI", desc: "A comprehensive suite of UI tools to help you ship new features faster." },
      { id: "shadcn", name: "Shadcn UI", icon: "/icons/shadcn-ui.png", skill: "Shadcn UI", desc: "A modern UI component library for building user interfaces with React, providing a set of customizable components." },
      { id: "gsap", name: "GSAP", icon: "/icons/gsap.svg", skill: null, desc: "A powerful JavaScript library for creating high-performance animations that work in every major browser." },
    ],
  },
  {
    id: "state",
    name: "State",
    blurb: "Keeping every screen in sync with the data",
    tools: [
      { id: "redux", name: "Redux", icon: "/icons/redux-original.svg", skill: "Redux", desc: "A predictable state container for JavaScript apps, often used with React for managing application state." },
      { id: "zustand", name: "Zustand", icon: "/icons/zustand.webp", skill: "Zustand", desc: "A small, fast, and scalable bearbones state-management solution for React." },
    ],
  },
  {
    id: "server",
    name: "API & server",
    blurb: "The logic behind every request",
    tools: [
      { id: "node", name: "Node.js", icon: "/icons/nodejs-original.svg", skill: "Node.js", desc: "A JavaScript runtime built on Chrome's V8 JavaScript engine, used for building scalable network applications." },
      { id: "express", name: "Express", icon: "/icons/express-original.png", skill: "Express", desc: "A minimal and flexible Node.js web application framework that provides a robust set of features for building web and mobile applications." },
      { id: "graphql", name: "GraphQL", icon: "/icons/graphql-plain.png", skill: "GraphQL", desc: "A query language for APIs and a runtime for executing those queries with your existing data." },
      { id: "prisma", name: "Prisma", icon: "/icons/prisma.svg", skill: null, desc: "A next-generation ORM that can be used to build GraphQL servers, REST APIs, and more." },
      { id: "wordpress", name: "WordPress", icon: "/icons/wordpress-original.svg", skill: "WordPress", desc: "A content management system (CMS) that allows you to host and build websites." },
    ],
  },
  {
    id: "data",
    name: "Data",
    blurb: "Where everything is stored and found again",
    tools: [
      { id: "postgresql", name: "PostgreSQL", icon: "/icons/postgresql-original.png", skill: "PostgreSQL", desc: "A powerful, open source object-relational database system with decades of active development." },
      { id: "mysql", name: "MySQL", icon: "/icons/mysql-original.webp", skill: "MySQL", desc: "An open-source relational database management system based on SQL (Structured Query Language)." },
      { id: "mongodb", name: "MongoDB", icon: "/icons/mongodb-original.svg", skill: "MongoDB", desc: "A NoSQL database that uses a document-oriented data model, allowing for flexible and scalable data storage." },
      { id: "redis", name: "Redis", icon: "/icons/redis-original.svg", skill: null, desc: "An open source, in-memory data structure store, used as a database, cache, and message broker." },
      { id: "firebase", name: "Firebase", icon: "/icons/firebase-plain.svg", skill: "Firebase", desc: "A platform developed by Google for creating mobile and web applications, providing a variety of tools and services." },
    ],
  },
  {
    id: "ship",
    name: "Ship & run",
    blurb: "Getting it online and keeping it up",
    tools: [
      { id: "aws", name: "AWS", icon: "/icons/aws-original.webp", skill: "AWS", desc: "Amazon Web Services (AWS) is a subsidiary of Amazon providing on-demand cloud computing platforms and APIs to individuals, companies, and governments." },
      { id: "docker", name: "Docker", icon: "/icons/docker-original.svg", skill: null, desc: "A platform for developing, shipping, and running applications in containers, allowing for consistent environments across different stages of development." },
      { id: "vercel", name: "Vercel", icon: "/icons/vercel.svg", skill: null, desc: "A cloud platform for static sites and Serverless Functions that fits perfectly with Next.js." },
      { id: "cloudflare", name: "Cloudflare", icon: "/icons/cloudflare.svg", skill: null, desc: "A global network that provides content delivery, internet security, and distributed domain name server services." },
      { id: "linux", name: "Linux", icon: "/icons/linux-original.png", skill: null, desc: "An open-source operating system modelled on UNIX, widely used for servers and desktops." },
      { id: "github", name: "GitHub", icon: "/icons/github-original.svg", skill: null, desc: "A developer's go-to platform for collaborating and showcasing their code." },
    ],
  },
  {
    id: "languages",
    name: "Languages",
    blurb: "What all of the above is written in",
    tools: [
      { id: "typescript", name: "TypeScript", icon: "/icons/typescript-plain.svg", skill: "TypeScript", desc: "A typed superset of JavaScript from Microsoft that catches whole classes of bugs before they ship." },
      { id: "javascript", name: "JavaScript", icon: "/icons/javascript-original.svg", skill: "JavaScript", desc: "A lightweight, interpreted, or just-in-time compiled programming language with first-class functions." },
      { id: "php", name: "PHP", icon: "/icons/php-original.png", skill: "PHP", desc: "A popular general-purpose scripting language that is especially suited to web development." },
      { id: "python", name: "Python", icon: "/icons/python-original.svg", skill: null, desc: "A high-level, interpreted programming language known for its readability and versatility." },
    ],
  },
  {
    id: "workbench",
    name: "Workbench",
    blurb: "The tools I build it all with, every day",
    tools: [
      { id: "vscode", name: "VS Code", icon: "/icons/vscode-original.svg", skill: null, desc: "Best coding IDE to ever exist, comes with tons of customization." },
      { id: "git", name: "Git", icon: "/icons/git-original.png", skill: null, desc: "A distributed version control system for tracking changes in source code during software development." },
      { id: "postman", name: "Postman", icon: "/icons/postman-original.svg", skill: null, desc: "A collaboration platform for API development, providing tools for designing, testing, and documenting APIs." },
      { id: "figma", name: "Figma", icon: "/icons/figma-original.svg", skill: null, desc: "A boon for webapp designers, from wireframe to animation, it has it all." },
      { id: "notion", name: "Notion", icon: "/notion-icon.svg", skill: null, desc: "A new tool that blends your everyday work apps into one. It's the all-in-one workspace for you and your team." },
      { id: "brave", name: "Brave", icon: "/brave-icon.svg", skill: null, desc: "A privacy-focused browser used to block ads and pop-ups." },
    ],
  },
];

export const TOOL_COUNT = LAYERS.reduce((n, layer) => n + layer.tools.length, 0);
