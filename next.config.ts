import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Dev : laisse les téléphones du wifi ouvrir l'appli via l'IP du PC (sinon les fichiers de dev sont bloqués).
  allowedDevOrigins: ["192.168.1.*"],
  partialPrefetching: true,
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
