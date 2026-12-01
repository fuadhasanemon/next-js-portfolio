import { Head, Html, Main, NextScript } from "next/document";

/**
 * Document holds only what is genuinely global. Every title, description,
 * canonical, Open Graph and Twitter tag is owned by <Seo> so a page can never
 * end up with two competing canonicals.
 */
export default function Document() {
  return (
    <Html lang="en" prefix="https://ogp.me/ns/website#">
      <Head>
        <meta name="theme-color" content="#08080b" media="(prefers-color-scheme: dark)" />
        <meta name="theme-color" content="#fbfbfd" media="(prefers-color-scheme: light)" />

        {/* Icons: SVG for modern browsers, .ico as the fallback, a 180px PNG
            for iOS home screens, and the manifest for Android. The ?v= query
            busts caches that still hold the old placeholder icon. */}
        <link rel="icon" href="/favicon.ico?v=2" sizes="any" />
        <link rel="icon" href="/icon.svg?v=2" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=2" />
        <link rel="manifest" href="/site.webmanifest" />

        {/* Two families carry the whole system: Outfit for UI, Space Mono for
            labels. Homemade Apple is the single decorative accent. All three
            are self-hosted via next/font — see pages/_app.jsx. */}
      </Head>
      <body className="overflow-x-hidden">
        {/* Reveal animations only arm when scripting is available, so the page
            is never left invisible if JS fails to load. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js')",
          }}
        />
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
