# Little Artist site

Version: v22
Updated: 2026-12-29

## Status

| Item | State |
|---|---|
| Domain | littleartistgallery.com, registered 2026-12-28, expires 2027-12-28 |
| DNS | Cloudflare, DNS only: four A records on @ (185.199.108.153 to 185.199.111.153), CNAME www to wfillis.github.io |
| Registrar | Cloudflare, as used for the other sites |
| Hosting | GitHub Pages. A push to `main` that changes `src/` deploys the site. |
| Repository | Public since 2026-12-28 |
| Artist credit | "Little Artist" only |
| Sales | None. No shop or prints for sale. |
| Comments | Live. Cloudflare Worker and D1 database `little-artist-comments`. No approval step. Hide one with `comments-api/comments.sh`. |
| Message alerts | Each new message emails the owner. Failed emails are retried every 10 minutes. |
| New-picture emails | Open. Linked from the home page. Sent with Resend; the key is the Worker secret `RESEND_API_KEY`. |
| Pictures | 23 published. Shadows and reflections removed from 7, 8, 9, 10, 13, 16, 22 and 23. Pictures 22 and 23 are for the website only, not the video (owner, 2026-12-29). Handwritten web address removed from five. Picture 11 came from a 480 x 360 copy; replace it if a full-size photo is supplied. |
| Design | Blue #1f5fd0, purple #6b3fb5, red #d42a3c on white, with a welcome text |
| Search | Title, description, share image, structured data, `src/robots.txt`, and a sitemap built at each deploy by `scripts/build_sitemap.py`. Visitor messages and the age are marked to stay out of search snippets; the comments service refuses search engines. Domain verified in Google Search Console and sitemap submitted 2026-12-29. Keep the `google-site-verification` TXT record on @. |
| YouTube | Channel @LittleArtist-Gallery, created by the owner. Video v3 (`output/video/Little Artist Gallery v3.mp4`, local only) approved by the owner and uploaded as Private on 2026-12-29, marked Made for Kids. YouTube copyright check: no issues found. Made public on 2026-12-29 at the owner's instruction: https://youtu.be/5ias0j7sX2s. Thumbnail `output/video/Little Artist Thumbnail v1.png` (local only) added 2026-12-29. Built by `scripts/make_video.py` with original music; it covers pictures 1 to 21 only. The home page links to the video with a "Watch the video" button. |
| HTTPS | On. Certificate to 2027-03-28, renewed by GitHub. |

## Rules

Locked decisions and privacy rules: `CLAUDE.md`. Working steps: `.claude/skills/little-artist-site/SKILL.md`. Those files take precedence over the summary below.

- This repository is public, including its history. Do not commit the artist's name, age, school, location or photographs of them.
- Scan every image before upload and remove the artist's written name from the picture. Look at the finished copy at full size to confirm. Never commit the original.
- Strip metadata from artwork images, and use file names that do not contain the name.

## Next step

Add more pictures when supplied. Optional: a title or a few words from the artist for each picture.
