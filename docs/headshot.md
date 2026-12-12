# Portrait assets

The English and French home pages and `src/components/AboutPage.astro` use
the same square portrait. Keep the original outside the repository. Convert to
sRGB and remove metadata, including location information, before exporting.

Export both AVIF and WebP files to `public/assets/` using these names.

| File stem              | Square size | Use                    |
| ---------------------- | ----------: | ---------------------- |
| `sabrina-headshot-480` |      480 px | Small screens          |
| `sabrina-headshot-720` |      720 px | High-density screens   |
| `sabrina-headshot`     |      960 px | Largest inline version |
| `sabrina-headshot-hq`  |     2000 px | Enlarged viewer only   |

If dimensions change, update the `srcset`, dimensions and `data-hq` attributes
in both home pages and the shared About component. Keep the localized alt text
and full-size link. Run `npm run build` and check both languages on a small phone
and a desktop. Confirm the crop leaves space above the hair and that the viewer
loads the larger file when opened.
