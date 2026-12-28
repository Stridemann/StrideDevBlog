import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date) {
  return Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  }).format(date);
}

export function readingTime(html: string) {
  const textOnly = html.replace(/<[^>]+>/g, "").trim();
  const wordCount = textOnly ? textOnly.split(/\s+/).length : 0;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));
  return `${readingTimeMinutes} min read`;
}

export function withBase(path: string): string {
  if (!path) return path;
  if (/^(https?:|mailto:|tel:|#|data:)/i.test(path)) {
    return path;
  }
  const base = (import.meta.env.BASE_URL || "/").replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (!base) {
    return cleanPath;
  }
  if (cleanPath === base || cleanPath.startsWith(`${base}/`)) {
    return cleanPath;
  }
  return `${base}${cleanPath}`;
}

export function absoluteUrl(path: string, site?: URL): string {
  const fullPath = withBase(path);
  return site ? new URL(fullPath, site).toString() : fullPath;
}
