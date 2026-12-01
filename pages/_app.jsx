import localFont from "next/font/local";
import { useRouter } from "next/router";
import { ThemeProvider } from "next-themes";

import RouteProgress from "@/components/RouteProgress";
import PublicLayout from "@/components/layouts/PublicLayout";
import "@/styles/globals.css";

/**
 * Self-hosted with next/font/local: the latin-subset .woff2 files (and their
 * licenses) live in styles/fonts/, so neither the build nor the browser ever
 * contacts Google Fonts. Next serves them from our own origin and generates a
 * metric-matched fallback, so there is no reflow when the real face arrives.
 *
 * Outfit is a variable font — one file with `weight: "300 700"` covers the
 * whole range the design uses. Space Mono and Homemade Apple are static, so
 * each weight has its own file.
 *
 * Each `variable` is the CSS custom property the Tailwind font families read.
 */
const outfit = localFont({
  src: "../styles/fonts/Outfit-Variable.woff2",
  weight: "300 700",
  style: "normal",
  display: "swap",
  variable: "--font-outfit",
});

const spaceMono = localFont({
  src: [
    {
      path: "../styles/fonts/SpaceMono-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../styles/fonts/SpaceMono-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  display: "swap",
  variable: "--font-space-mono",
});

const homemadeApple = localFont({
  src: "../styles/fonts/HomemadeApple-Regular.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  variable: "--font-homemade-apple",
});

// The element carrying the variables must also apply the base family, since
// `body` sits above it and cannot resolve them.
const fontRoot = `${outfit.variable} ${spaceMono.variable} ${homemadeApple.variable} font-out`;

export default function App({ Component, pageProps }) {
  const router = useRouter();

  /**
   * Admin renders its own shell (AdminShell), so anything under /admin is
   * resolved to a bare layout. Keying off the route rather than a per-page
   * opt-in means a new admin page cannot accidentally inherit the public
   * navbar. A page may still export `getLayout` to override either default.
   */
  const isAdmin = router.pathname.startsWith("/admin");
  const getLayout =
    Component.getLayout ??
    (isAdmin
      ? (page) => page
      : (page) => <PublicLayout>{page}</PublicLayout>);

  return (
    <ThemeProvider attribute="class" enableSystem defaultTheme="system">
      <div className={fontRoot}>
        <RouteProgress />
        {getLayout(<Component {...pageProps} />)}
      </div>
    </ThemeProvider>
  );
}
