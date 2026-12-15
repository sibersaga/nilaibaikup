import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

function pickFirstEnv(
  env: Record<string, string>,
  upperAliases: string[]
): string {
  const aliasSet = new Set(upperAliases.map((k) => k.toUpperCase()));
  for (const alias of upperAliases) {
    const direct = env[alias]?.trim();
    if (direct) return direct;
  }
  for (const [key, val] of Object.entries(env)) {
    if (aliasSet.has(key.toUpperCase()) && typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const defineFallback: Record<string, string> = {};

  const resolvedAnonKey = pickFirstEnv(env, [
    'VITE_SUPABASE_ANON_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  ]);
  if (!env.VITE_SUPABASE_ANON_KEY && resolvedAnonKey) {
    defineFallback['import.meta.env.VITE_SUPABASE_ANON_KEY'] = JSON.stringify(
      resolvedAnonKey
    );
  }

  const resolvedSupabaseUrl = pickFirstEnv(env, [
    'VITE_SUPABASE_URL',
    'SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_URL',
  ]);
  if (!env.VITE_SUPABASE_URL && resolvedSupabaseUrl) {
    defineFallback['import.meta.env.VITE_SUPABASE_URL'] = JSON.stringify(
      resolvedSupabaseUrl
    );
  }

  const resolvedGoogleClientId = pickFirstEnv(env, [
    'VITE_GOOGLE_OAUTH_CLIENT_ID',
    'GOOGLE_OAUTH_CLIENT_ID',
  ]);
  if (!env.VITE_GOOGLE_OAUTH_CLIENT_ID && resolvedGoogleClientId) {
    defineFallback['import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID'] = JSON.stringify(
      resolvedGoogleClientId
    );
  }

  return {
    ...(Object.keys(defineFallback).length > 0 ? {define: defineFallback} : {}),
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: true as const,
    },
  };
});
