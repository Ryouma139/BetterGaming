import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** 開発サーバーで /admin(末尾スラッシュなし)を /admin/ に転送する */
const adminRedirect = (): Plugin => ({
  name: "admin-redirect",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url === "/admin" || req.url?.startsWith("/admin?")) {
        res.statusCode = 301;
        res.setHeader("Location", "/admin/" + (req.url.slice("/admin".length) || ""));
        res.end();
        return;
      }
      next();
    });
  },
});

// 2ページ構成: サイト本体(/)と管理画面(/admin/)
export default defineConfig({
  plugins: [adminRedirect()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin/index.html"),
      },
      // 管理画面だけの JS は /admin/ の下に置く(Cloudflare Access で /admin/ ごと守るため)
      output: {
        entryFileNames: chunk => (chunk.name === "admin" ? "admin/assets/[name]-[hash].js" : "assets/[name]-[hash].js"),
      },
    },
  },
});
