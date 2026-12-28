# DevBlog

A lightweight microblog built with **Astro** (based on [Astro Micro](https://github.com/trevortylerlee/astro-micro)), editable with **Pages CMS**, hosted for free on **GitHub Pages**, and powered by **Giscus** (GitHub Discussions) for comments.

## Features

- **Main post wall** with title, date, optional cover image, optional subtext, and optional tags
- **WYSIWYG editor** via [Pages CMS](https://pagescms.org/) (`.pages.yml` preconfigured for posts, site settings, and multi-image uploads)
- **Light / Dark theme switch** right in the top header (plus Light / Dark / System in the footer), synced with Giscus comments
- **Static search** powered by [Pagefind](https://pagefind.app/) (zero external services, generated at build time)
- **SEO & AI-crawler friendly**: open `/robots.txt`, `/sitemap-index.xml`, `/rss.xml`, and `/llms.txt`
- **Zero manual URL/domain mapping**: GitHub Actions auto-detects your GitHub Pages URL and subpath
- **Dual license**: CC BY 4.0 for blog posts & original images, MIT for source code

---

## Setup Guide (Step by Step)

### 1. Push to a public GitHub repository
Create a **public** repository on GitHub (public is required for free GitHub Pages and Giscus comments), then push this folder:

```bash
git init
git add .
git commit -m "Initial blog setup"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

> Tip: If you name the repository `<your-username>.github.io`, your blog will live at `https://<your-username>.github.io/`. Otherwise it will live at `https://<your-username>.github.io/<your-repo>/`—both work automatically with no extra configuration.

### 2. Enable GitHub Pages
1. Open your repository on GitHub → **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Wait ~1 minute for the **Deploy Blog to GitHub Pages** workflow under the **Actions** tab to finish. Your live URL will appear right there.

### 3. Connect Pages CMS (WYSIWYG Editor)
1. Go to [app.pagescms.org](https://app.pagescms.org) and sign in with GitHub.
2. Grant the Pages CMS GitHub App access to your blog repository.
3. Open your repository in Pages CMS:
   - Edit **Site Settings** to set your blog title, author name, intro, and links.
   - Open **Posts** to write, edit, or delete blog posts and drag-and-drop multiple images directly into your text.
4. Every **Save** commits directly to GitHub and triggers an automatic site rebuild.

### 4. Enable GitHub Comments (Giscus)
1. On GitHub, go to your repo **Settings → General → Features** and check **Discussions**.
2. Install the [Giscus GitHub App](https://github.com/apps/giscus) and grant access to your blog repo.
3. Visit [giscus.app](https://giscus.app/), enter `<your-username>/<your-repo>`, select **Announcements** as the category, and copy the four values (`data-repo`, `data-repo-id`, `data-category`, `data-category-id`).
4. Paste them into **Site Settings → GitHub Comments (Giscus)** in Pages CMS (or edit `src/data/site.json` directly) and flip **Enable Comments** to `true`.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:4321`. To test a production build (including Pagefind search):

```bash
npm run build
npm run preview
```
