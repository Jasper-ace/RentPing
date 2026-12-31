import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Keep explicitly prefetched private page payloads short-lived in the user's
  // browser. Unprefetched dynamic data stays fresh; the server still uses no-store.
  experimental:{serverActions:{bodySizeLimit:'3mb'},staleTimes:{dynamic:0,static:30}},
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ] }];
  },
};
export default nextConfig;
