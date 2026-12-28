# Little Artist site

Version: v6
Updated: 2026-12-28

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
| Comments | All comments allowed, shown straight away with no approval step. Not built; storage service to be chosen. |
| Design | Blue #1f5fd0, purple #6b3fb5, red #d42a3c on white. First version shows "Coming soon" frames. |

## Rules

Locked decisions and privacy rules: `CLAUDE.md`. Working steps: `.claude/skills/little-artist-site/SKILL.md`. Those files take precedence over the summary below.

- This repository is public, including its history. Do not commit the artist's name, age, school, location or photographs of them.
- Scan every image before upload and remove the artist's written name from the picture. Look at the finished copy at full size to confirm. Never commit the original.
- Strip metadata from artwork images, and use file names that do not contain the name.

## Next step

Add the first pictures to `input/`, prepare clean copies, and publish them. Choose the comments storage service and build comments.
