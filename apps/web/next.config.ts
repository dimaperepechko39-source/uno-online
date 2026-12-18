import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@uno/engine'],
  async redirects() {
    return [{ source: '/', destination: '/uk', permanent: false }];
  },
};

export default nextConfig;
