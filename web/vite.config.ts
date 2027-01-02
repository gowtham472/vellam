import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const files = ['wiring.html', 'Vellam-SOS.xlsx'];
const read = (name: string) => readFileSync(new URL('../docs/field/' + name, import.meta.url));
export default defineConfig({
  plugins: [react(), {
    name: 'vellam-wiring',
    configureServer(server) {
      for (const name of files) server.middlewares.use('/'+name, (_request, response) => {
        response.setHeader('Content-Type', name.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.end(read(name));
      });
    },
    generateBundle() {
      for (const fileName of files) this.emitFile({ type: 'asset', fileName, source: read(fileName) });
    },
  }],
  server: { port: 5183 },
});
