// The playable game on its own. Relative base so it works from a GitHub Pages subfolder.
import { defineConfig } from "vite";
export default defineConfig({ root: import.meta.dirname, base: "./", server: { port: 5190 }, build: { outDir: "../dist-game", emptyOutDir: true } });
