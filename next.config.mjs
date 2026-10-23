/** @type {import('next').NextConfig} */
const nextConfig = {
  // The old addresses and www all lead to the main domain.
  async redirects() {
    const old = ["www.getcampuscrush.com", "lumatch.vercel.app", "lum-snowy.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: "https://getcampuscrush.com/:path*",
      permanent: true,
    }));
    // The short link for the event poster.
    return [{ source: "/dev", destination: "/?event=dev", permanent: false }, ...old];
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
