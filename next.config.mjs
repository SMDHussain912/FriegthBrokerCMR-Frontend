/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  /* config options here */
  experimental: {
    agentUpgrade: "security",
    agentFeedback: true,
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
