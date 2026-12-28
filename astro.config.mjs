import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import mdx from "@astrojs/mdx";
import pagefind from "astro-pagefind";
import tailwindcss from "@tailwindcss/vite";

const site = process.env.SITE_URL || "https://example.github.io";
const base = process.env.BASE_PATH || "/";

/**
 * Automatically prefixes root-relative media paths (e.g. /uploads/photo.jpg)
 * written by Pages CMS when the blog is deployed to a GitHub Pages subpath
 * such as https://<user>.github.io/<repo>/.
 */
function rehypePrefixBase(basePath) {
  const normalizedBase = basePath.replace(/\/+$/, "");
  if (!normalizedBase || normalizedBase === "/") {
    return () => () => {};
  }

  return () => (tree) => {
    function walk(node) {
      if (node && node.type === "element" && node.properties) {
        for (const attr of ["src", "poster"]) {
          const val = node.properties[attr];
          if (
            typeof val === "string" &&
            val.startsWith("/") &&
            !val.startsWith("//") &&
            !val.startsWith(`${normalizedBase}/`)
          ) {
            node.properties[attr] = `${normalizedBase}${val}`;
          }
        }
      }
      if (Array.isArray(node?.children)) {
        for (const child of node.children) {
          walk(child);
        }
      }
    }
    walk(tree);
  };
}

// https://astro.build/config
export default defineConfig({
  site,
  base,
  integrations: [sitemap(), mdx(), pagefind()],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    rehypePlugins: [rehypePrefixBase(base)],
    shikiConfig: {
      theme: "css-variables",
    },
  },
});
