import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { loadLinks, loadSiteConfig } from "./cli/lib/store.ts";
import { remarkAffiliateLinks } from "./cli/lib/links-token.ts";

const siteConfig = loadSiteConfig();
const linksFile = loadLinks();

export default defineConfig({
  site: siteConfig.siteUrl,
  base: siteConfig.base || "/",
  output: "static",
  trailingSlash: "always",
  integrations: [sitemap()],
  markdown: {
    remarkPlugins: [[remarkAffiliateLinks, { links: linksFile.links }]],
  },
});
