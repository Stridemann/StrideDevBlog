import type { GiscusConfig, Metadata, Site, Socials } from "@types";
import siteConfig from "./data/site.json";

export const SITE: Site = {
  TITLE: siteConfig.title,
  DESCRIPTION: siteConfig.description,
  AUTHOR: siteConfig.author,
  INTRO: siteConfig.intro ?? "",
  EMAIL: siteConfig.email ?? "",
};

export const HOME: Metadata = {
  TITLE: "Home",
  DESCRIPTION: siteConfig.description,
};

export const BLOG: Metadata = {
  TITLE: "Archive",
  DESCRIPTION: `All posts published on ${siteConfig.title}.`,
};

type RawSocial = { name: string; href: string };

export const SOCIALS: Socials = (
  (siteConfig.socials ?? []) as RawSocial[]
).map((item) => ({
  NAME: item.name,
  HREF: item.href,
}));

export const GISCUS: GiscusConfig = {
  ENABLED:
    Boolean(siteConfig.giscus?.enabled) ||
    Boolean(import.meta.env.PUBLIC_GISCUS_REPO),
  REPO: siteConfig.giscus?.repo || import.meta.env.PUBLIC_GISCUS_REPO || "",
  REPO_ID:
    siteConfig.giscus?.repoId || import.meta.env.PUBLIC_GISCUS_REPO_ID || "",
  CATEGORY:
    siteConfig.giscus?.category ||
    import.meta.env.PUBLIC_GISCUS_CATEGORY ||
    "Announcements",
  CATEGORY_ID:
    siteConfig.giscus?.categoryId ||
    import.meta.env.PUBLIC_GISCUS_CATEGORY_ID ||
    "",
};
