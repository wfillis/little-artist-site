# Little Artist site: steering file

Version: v1
Status: LOCKED

Only the site owner changes the locked decisions below, by saying so in chat. If a request
conflicts with one, name the conflict and ask before acting. Record each change here.
Current status and next steps are in `PROJECT.md`.

## Locked decisions

| Item | Decision |
|---|---|
| Purpose | Show a young child's artwork. Nothing is sold: no shop, prices or prints. |
| Credit | "Little Artist" only |
| Domain | littleartistgallery.com (registrar and DNS: Cloudflare) |
| Hosting | GitHub Pages from `wfillis/little-artist-site`. A push to `main` that changes `src/` goes live. |
| DNS | Four A records on `@` and a `www` CNAME, all "DNS only". Do not turn on the Cloudflare proxy. |
| Colours | Blue `#1f5fd0`, purple `#6b3fb5`, red `#d42a3c`, on a white or very light background |
| Comments | Visitors will be able to leave comments |

## Privacy rules (never relaxed for speed)

1. This repository and its history are public. Never put the child's name, age, school, location
   or a photograph of the child in any file, file name, commit message, page or image.
2. The child writes their name on the pictures. Scan every image and remove the name before it is
   committed or uploaded. No exceptions.
3. Originals stay in `input/`, which git ignores. Never commit an original.
4. Remove metadata from every published image.
5. Private terms and local paths are in `CLAUDE.local.md`, which git ignores. Never copy its
   contents into a tracked file.

## Open, not locked

- Comments method. Recommendation: each comment is approved before it appears. Do not launch
  comments until the owner has agreed the method.
- Whether each picture has a title and a few words from the artist.

## How to work

Use the `little-artist-site` skill in `.claude/skills/` to add pictures, change the site or publish.
