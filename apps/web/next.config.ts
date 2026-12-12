import type { NextConfig } from 'next';
import path from 'node:path';

const apiUrl = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
const workspaceRoot = path.resolve(import.meta.dirname, '../..');

const nextConfig: NextConfig = {
  reactCompiler: true,
  transpilePackages: ['@elsewhere/contracts'],
  turbopack: { root: workspaceRoot },
  async rewrites() {
    return [{ source: '/api/backend/:path*', destination: `${apiUrl}/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
