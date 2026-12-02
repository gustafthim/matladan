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
  // cacheComponents and partialPrefetching are not supported with output: "export" in Next 16.5.
};

export default nextConfig;
