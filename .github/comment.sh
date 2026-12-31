#!/usr/bin/env bash
# Writes a comment on the pull request, or rewrites the one that is there: one for each check, not one for each push.
#
#   GH_TOKEN=... PR=12 bash .github/comment.sh '<!-- marker -->' comment.md [only-update]
#
# The marker is the first line of the comment: that is how it is found again. only-update: write nothing when there is none yet.
set -euo pipefail
marker=$1 file=$2 mode=${3:-}

existing=$(gh api "repos/$GITHUB_REPOSITORY/issues/$PR/comments?per_page=100" --paginate \
  | jq -rs --arg marker "$marker" 'add | map(select(.user.login == "github-actions[bot]" and (.body | startswith($marker)))) | .[0].id // empty')
if [ -n "$existing" ]; then
  gh api -X PATCH "repos/$GITHUB_REPOSITORY/issues/comments/$existing" -F body=@"$file" > /dev/null
elif [ "$mode" != only-update ]; then
  gh api -X POST "repos/$GITHUB_REPOSITORY/issues/$PR/comments" -F body=@"$file" > /dev/null
fi
