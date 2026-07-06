import type { NextConfig } from 'next';
import path from 'path';
import fs from 'fs';

// ── Monkeypatch fs to dynamically convert EPERM/EACCES to ENOENT ───
const convertError = (err: any, p: string) => {
  if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
    const enoent = new Error(`ENOENT: no such file or directory, stat '${p}'`);
    (enoent as any).code = 'ENOENT';
    (enoent as any).errno = -4058;
    (enoent as any).syscall = err.syscall || 'stat';
    (enoent as any).path = p;
    return enoent;
  }
  return err;
};

const patchMethod = (obj: any, name: string) => {
  const orig = obj[name];
  if (!orig) return;
  obj[name] = function (...args: any[]) {
    const pathArg = typeof args[0] === 'string' ? args[0] : String(args[0]);
    if (name.endsWith('Sync')) {
      try {
        return orig.apply(this, args);
      } catch (err: any) {
        throw convertError(err, pathArg);
      }
    }
    const callback = args[args.length - 1];
    if (typeof callback === 'function') {
      const wrappedCallback = function (err: any, ...cbArgs: any[]) {
        return callback(convertError(err, pathArg), ...cbArgs);
      };
      args[args.length - 1] = wrappedCallback;
    }
    return orig.apply(this, args);
  };
};

patchMethod(fs, 'readdir');
patchMethod(fs, 'readdirSync');
patchMethod(fs, 'lstat');
patchMethod(fs, 'lstatSync');
patchMethod(fs, 'stat');
patchMethod(fs, 'statSync');

const workspaceRoot = path.join(__dirname, '../../');
let realWorkspaceRoot = workspaceRoot;
try {
  realWorkspaceRoot = fs.realpathSync(workspaceRoot);
} catch (e) {}

const nextConfig: NextConfig = {
  // ── outputFileTracingRoot ─────────────────────────────────────────
  // Use realpath to prevent @vercel/nft from escaping the project root.
  // When running on a mapped drive (e.g., M:\ -> C:\Users\madha\...), 
  // symlinks resolve to the physical C:\ path. If the tracing root isn't 
  // also resolved, nft thinks the files are external and traverses all 
  // the way up to the user's home directory, causing massive OOM crashes.
  outputFileTracingRoot: realWorkspaceRoot,

  webpack(config) {
    // Use a RegExp (not a string array) so webpack schema validation passes
    // regardless of what Next.js already placed in watchOptions.ignored.
    // Covers: node_modules, Windows Application Data junction, any C:\Users path.
    config.watchOptions = {
      ...config.watchOptions,
      ignored: /node_modules|[/\\]C:[/\\]Users[/\\]/,
    };
    return config;
  },
  serverExternalPackages: ['@chr/db', 'pino', 'pino-pretty'],
  // --- Security Headers ---
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self'${process.env.NODE_ENV !== 'production' ? " 'unsafe-eval'" : ''} 'unsafe-inline'`,
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob:",
              "connect-src 'self' https://*.supabase.co https://*.upstash.io https://generativelanguage.googleapis.com",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },

  // Prevent accidental exposure of server-side env vars
  typedRoutes: false,

  // Production-safe logging
  logging: {
    fetches: {
      fullUrl: process.env.NODE_ENV === 'development',
    },
  },

  // Output standalone for containerized deployments
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
};

export default nextConfig;
