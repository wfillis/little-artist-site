#!/bin/bash
# Owner tool. Hidden comments leave the website but stay in the database and can be shown again.
# Usage: ./comments.sh list | hide <id> | show <id>
set -eu
cd "$(dirname "$0")"
run() { npx wrangler d1 execute little-artist-comments --remote --command "$1"; }
case "${1:-}" in
  list) run "SELECT id, created_at, name, message, hidden_at FROM comments ORDER BY created_at DESC LIMIT 100" ;;
  hide|show)
    [[ "${2:-}" =~ ^[0-9a-f-]{36}$ ]] || { echo "Give the comment id shown by: ./comments.sh list" >&2; exit 1; }
    if [ "$1" = hide ]; then v="strftime('%Y-%m-%dT%H:%M:%fZ','now')"; else v=NULL; fi
    run "UPDATE comments SET hidden_at = $v WHERE id = '$2'" ;;
  *) echo "Usage: ./comments.sh list | hide <id> | show <id>" >&2; exit 1 ;;
esac
