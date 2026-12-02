import type { NextConfig } from "next";

/**
 * GitHub Pages serves the project site under /<repo>. The deploy workflow passes the path that
 * actions/configure-pages reports; the default keeps local builds and CI identical to production.
 */
const basePath = process.env.PAGES_BASE_PATH ?? "/matladan";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  // The demo data is fetched from public/, which lives under the base path too.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  // cacheComponents and partialPrefetching are not supported with output: "export" in Next 16.5.
};

export default nextConfig;
