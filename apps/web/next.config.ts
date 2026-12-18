import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@uno/engine'],
  serverExternalPackages: ['@electric-sql/pglite', '@node-rs/argon2'],
  async redirects() {
    return [{ source: '/', destination: '/uk', permanent: false }];
  },
};

export default nextConfig;
