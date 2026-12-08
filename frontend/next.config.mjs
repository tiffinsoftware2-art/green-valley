import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Where the backend API runs (see ../backend). Used by the server-side code and by the proxy rules below.
const backend = (process.env.BACKEND_URL || "http://127.0.0.1:4000").replace(/\/+$/, "");

// CDN host for hero/progress media referenced by absolute URL (optional), e.g. "cdn.example.com".
const mediaHost = (process.env.NEXT_PUBLIC_MEDIA_HOST || "")
  .replace(/^https?:\/\//i, "")
  .replace(/\/.*$/, "")
  .trim();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  // The browser only ever talks to this site. These are the few backend URLs it opens directly;
  // everything else (login, portal data, admin) goes through server code that calls the backend itself.
  async rewrites() {
    return [
      { source: "/api/visit", destination: `${backend}/api/visit` },
      { source: "/api/plan-request", destination: `${backend}/api/plan-request` },
      { source: "/files/:id", destination: `${backend}/files/:id` },
      { source: "/photos/:id", destination: `${backend}/photos/:id` },
      { source: "/stream/:id/:path*", destination: `${backend}/stream/:id/:path*` },
    ];
  },
  images: {
    // Media folders accept the ?v=<content hash> cache-buster added by lib/media.ts versioned();
    // every other local image must have no query string.
    localPatterns: [
      { pathname: "/hero/**" },
      { pathname: "/progress/**" },
      { pathname: "/updates/**" },
      { pathname: "/brand/**" },
      { pathname: "/**", search: "" },
    ],
    remotePatterns: [
      // YouTube video thumbnails (the facade poster); fetched by the server, never by the visitor's browser.
      { protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**", search: "" },
      ...(mediaHost ? [{ protocol: "https", hostname: mediaHost, pathname: "/**", search: "" }] : []),
    ],
  },
};
export default withNextIntl(nextConfig);
