// Builds a review (UAT) copy of the site into dist/. Never deploy this output to production.
//
// The copy shows a "preview" banner, is marked noindex, blocks crawlers in robots.txt and
// leaves out the FAQ editor and sitemaps. Set UAT_BASE (for example "/preview") when the
// copy is served from a sub-folder, such as a GitHub Pages project site.
import { spawnSync } from 'node:child_process';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const base = (process.env.UAT_BASE ?? '').replace(/\/+$/, '');
if (base && !/^\/[\w-]+(\/[\w-]+)*$/.test(base)) {
  throw new Error(`UAT_BASE must look like "/folder", received "${base}"`);
}

const build = spawnSync('npx', ['astro', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, PUBLIC_UAT: '1' },
  shell: process.platform === 'win32',
});
if (build.status !== 0) process.exit(build.status ?? 1);

const root = resolve('dist');
await rm(join(root, 'admin'), { recursive: true, force: true });
// A review copy must never claim the production domain.
await rm(join(root, 'CNAME'), { force: true });
for (const entry of await readdir(root)) {
  if (/^sitemap.*\.xml$/.test(entry)) await rm(join(root, entry));
}
await writeFile(join(root, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
// GitHub Pages skips folders that start with an underscore unless this file exists.
await writeFile(join(root, '.nojekyll'), '');
// Source commit this copy was built from, so the served preview can be checked. Set BUILD_SHA;
// the WSL build copy has no .git. No timestamp, so an unchanged rebuild produces identical files.
const stamp = (process.env.BUILD_SHA ?? '').replace(/[^\w.-]/g, '') || 'dev';
await writeFile(join(root, 'version.txt'), `${stamp}\n`);

async function filesEndingWith(directory, extension) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await filesEndingWith(full, extension)));
    else if (entry.name.endsWith(extension)) found.push(full);
  }
  return found;
}

// Root-relative files named in styles, such as the self-hosted fonts.
const prefixCssUrls = (text) => text.replace(/url\((["']?)\/(?!\/)/g, `url($1${base}/`);

if (base) {
  for (const file of await filesEndingWith(root, '.css')) {
    await writeFile(file, prefixCssUrls(await readFile(file, 'utf8')));
  }
}

let pages = 0;
for (const file of await filesEndingWith(root, '.html')) {
  let html = await readFile(file, 'utf8');
  if (!html.includes('noindex')) throw new Error(`Review page is missing noindex: ${file}`);
  if (base) {
    html = prefixCssUrls(html)
      // Root-relative links, images and media.
      .replace(/\s(href|src|poster|action)="\/(?!\/)/g, ` $1="${base}/`)
      // Every candidate in a responsive image list.
      .replace(/\ssrcset="([^"]+)"/g, (_, list) => {
        const prefixed = list
          .split(',')
          .map((candidate) => candidate.trim().replace(/^\/(?!\/)/, `${base}/`))
          .join(', ');
        return ` srcset="${prefixed}"`;
      })
      // Redirect pages for retired URLs.
      .replace(/url=\/(?!\/)/g, `url=${base}/`);
  }
  // Redirect stubs for retired URLs have no <head>; they keep no stamp.
  html = html.replace('</head>', `<meta name="build" content="${stamp}"></head>`);
  await writeFile(file, html);
  pages += 1;
}

console.log(`Review copy ready in dist (${pages} pages${base ? `, served from ${base}/` : ''}).`);
