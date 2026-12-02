import type { NextConfig } from 'next';
// Static export: the same build ships as the website/PWA and inside the Android + iOS apps (offline).
const config: NextConfig = { output: 'export', trailingSlash: true, images: { unoptimized: true }, reactStrictMode: true };
export default config;
