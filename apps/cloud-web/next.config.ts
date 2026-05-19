import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: { allowedOrigins: [] },
  },
  // Cloud build is server-rendered. Local-first `apps/web` may build
  // statically with `output: 'export'` — we deliberately do not.
  output: 'standalone',
};

export default config;
