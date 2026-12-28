import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE } from "@consts";
import { absoluteUrl } from "@lib/utils";

export const GET: APIRoute = async ({ site }) => {
  const posts = (await getCollection("blog"))
    .filter((post) => !post.data.draft)
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());

  const homeUrl = absoluteUrl("/", site);
  const rssUrl = absoluteUrl("/rss.xml", site);

  const lines = [
    `# ${SITE.TITLE}`,
    "",
    `> ${SITE.DESCRIPTION}`,
    "",
    `Author: ${SITE.AUTHOR}`,
    `Home: ${homeUrl}`,
    `RSS: ${rssUrl}`,
    "License: Blog posts and original images are licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Attribution with a link back to the original post URL is required.",
    "",
    "## Posts",
    "",
  ];

  for (const post of posts) {
    const url = absoluteUrl(`/blog/${post.id}/`, site);
    const date = post.data.date.toISOString().slice(0, 10);
    const desc = post.data.description ? `: ${post.data.description}` : "";
    lines.push(`- [${post.data.title}](${url}) (${date})${desc}`);
  }

  lines.push("");

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
