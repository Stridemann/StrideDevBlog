import type { APIRoute } from "astro";
import { absoluteUrl } from "@lib/utils";

export const GET: APIRoute = ({ site }) => {
  const sitemapUrl = absoluteUrl("/sitemap-index.xml", site);
  const llmsUrl = absoluteUrl("/llms.txt", site);

  const body = [
    "# Open to search engines, archival caches, and AI crawlers.",
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${sitemapUrl}`,
    `# AI-friendly index: ${llmsUrl}`,
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
