/** @type {import('next').NextConfig} */
const nextConfig = {
  // The old addresses and www all lead to the main domain.
  async redirects() {
    return ["www.getcampuscrush.com", "lumatch.vercel.app", "lum-snowy.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: "https://getcampuscrush.com/:path*",
      permanent: true,
    }));
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
