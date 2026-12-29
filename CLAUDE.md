# Little Artist site: steering file

Version: v6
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
| DNS | Four A records on `@` and a `www` CNAME, all "DNS only". Do not turn on the Cloudflare proxy. Mail records are managed by Cloudflare Email Routing; the alerts need it left on. |
| Colours | Blue `#1f5fd0`, purple `#6b3fb5`, red `#d42a3c`, on a white or very light background |
| Comments | All visitor comments are allowed and appear straight away, with no approval step (owner, 2026-12-28). A speed limit stops floods; it does not filter anyone. |
| Comments service | Cloudflare Worker and D1 database, both named `little-artist-comments`, code in `comments-api/`. Never store visitor IP addresses. |
| Message alerts | Always email the owner about every new message (owner, 2026-12-28). The address is the Worker secret `OWNER_EMAIL`; never write it in a tracked file. |
| New-picture emails | Visitors can sign up on `src/signup.html`. Sent with Resend's free plan. One email after an hour with no new pictures, and never more than one a day (owner, 2026-12-28). People must confirm first; unsubscribing deletes their address. |
| Subscriber privacy | Addresses live only in the D1 database. Never copy them to files, logs, commits or chat. Keep Worker request logging off. |
| Shadows | Always remove shadows and reflections of the phone, hand or person from every picture before it is published (owner, 2026-12-29). The drawing itself is never altered. |
| Welcome text | "I am a six year old child who loves to draw." (owner, 2026-12-28) |

## Privacy rules (never relaxed for speed)

1. This repository and its history are public. Never put the child's name, school, location or a
   photograph of the child in any file, file name, commit message, page or image. The age appears
   only in the welcome text, by the owner's decision; do not repeat or add to it elsewhere.
2. Scan every image and remove the child's name, and any handwritten "little artist .co.uk" web
   address, before it is committed or uploaded. No exceptions.
3. Originals stay in `input/`, which git ignores. Never commit an original.
4. Remove metadata from every published image.
5. Private terms and local paths are in `CLAUDE.local.md`, which git ignores. Never copy its
   contents into a tracked file.

## Open, not locked

- Whether each picture has a title and a few words from the artist.

## How to work

Use the `little-artist-site` skill in `.claude/skills/` to add pictures, change the site or publish.
