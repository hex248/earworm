import { defineConfig } from "vite";

export default defineConfig({
  // the page shows the pieces' own source, which lives outside this folder
  server: { fs: { allow: [".", "../../pieces", "../../build/showcase"] } },
});
