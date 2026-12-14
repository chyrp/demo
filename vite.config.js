import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const unused = fileURLToPath(new URL('./src/unused-php.js', import.meta.url));
const versions = ['5-2', '7-4', '8-0', '8-1', '8-2', '8-3', '8-4'];

export default defineConfig({
    resolve: {
        alias: versions.map((version) => ({ find: `@php-wasm/web-${version}`, replacement: unused })),
    },
    assetsInclude: [/\.dat$/, /\.so$/, /\.la$/],
    optimizeDeps: { exclude: ['@php-wasm/web'] },
    worker: { format: 'es' },
    build: { target: 'esnext' },
});
