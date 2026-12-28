import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string().nullish(),
    image: z.string().nullish(),
    date: z.coerce.date(),
    draft: z.boolean().nullish(),
    tags: z.array(z.string()).nullish(),
  }),
});

export const collections = { blog };
