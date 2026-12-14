import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { resolve } from "node:path";

const getDate = (): string => {
  const date = new Date();
  const fmt = (n: number) => (n > 9 ? n : `0${n}`);
  return `${date.getFullYear()}-${fmt(date.getMonth() + 1)}-${fmt(date.getDate())}`;
};

/**
 * The page's own details.
 *
 * The page carries placeholders for them, so that a build can name the
 * deployment it belongs to. A build that named nothing used to leave the
 * placeholders in — so the browser tab read "%VITE_PAGE_TITLE%" on every
 * workstation, and the page described itself as "%VITE_PAGE_DESCRIPTION%".
 *
 * Each one has a sensible default here, so a plain build names itself, and
 * an environment variable overrides it when a deployment wants to say
 * something else.
 */
const PAGE_DETAILS: Record<string, string> = {
  VITE_PAGE_TITLE: "LabelBench — label design for NIIMBOT printers",
  VITE_PAGE_DESCRIPTION:
    "Design labels for NIIMBOT printers and print them straight from the browser.",
  VITE_DEPLOY_BASE_URL: "",
};

/** Put the page's details into the page. */
const pageDetails = (): Plugin => ({
  name: "labelbench-page-details",
  transformIndexHtml(html) {
    return html.replace(/%(VITE_[A-Z_]+)%/g, (whole, name: string) => {
      const value = process.env[name] ?? PAGE_DETAILS[name];
      return value === undefined ? whole : value;
    });
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svelte(), pageDetails()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.COMMIT_TAG),
    __APP_COMMIT__: JSON.stringify(process.env.COMMIT_HASH),
    __BUILD_DATE__: JSON.stringify(getDate()),
  },
  optimizeDeps: {
    include: ["@mmote/niimbluelib"], // Fix browser error when using `npm link @mmote/niimbluelib`
  },
  resolve: {
    preserveSymlinks: true, // Fix build error when using `npm link @mmote/niimbluelib`
    alias: {
      $: resolve(__dirname, "./src")
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id: string) => {
          if (id.endsWith(".css") || id.endsWith(".scss")) {
            return "style";
          }

          if (id.includes("node_modules")) {
            if (id.includes("fabric")) {
              return "lib.2.fabric";
            } else if (
              id.includes("@capacitor/filesystem") ||
              id.includes("@capacitor/share")
            ) {
              return "lib.2.cap";
            } else if (id.includes("zod")) {
              return "lib.2.zod";
            } else if (id.includes("@mmote/niimbluelib")) {
              return "lib.2.niim";
            } else if (id.includes("pdfjs-dist")) {
              return "lib.2.pdf";
            }

            return "lib.1.other";
          }
          return null;
        },
        chunkFileNames: () => {
          return "assets/[name].[hash].js";
        },
      },
    },
  },
});
