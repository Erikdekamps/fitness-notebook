# The screenshot check

Every pull request gets screenshots of all the app's screens and panels, on an iPhone 13 screen in Safari (WebKit),
next to the same screens on main. Only the screens that look different are shown.

    npm run test:screens          # the same check on your own machine, against origin/main

## How it works

1. `run.js` takes main out of git and takes its screenshots, then the ones of the pull request,
   on the same machine, one after the other. No screenshots are saved in the repo, so there is nothing
   to keep up to date, and a different computer (other fonts) does not matter.
2. Each screen is then `same`, `changed`, `new` (main does not have it) or `broken` (its test failed).
3. The job `screens` of `.github/workflows/test.yml` puts the pictures on the branch `pr-screenshots`
   and writes one comment on the pull request, which it updates on every push.

## When a screen looks different on purpose

The check fails, so a change nobody meant does not slip through. When it is meant, add the label
**looks changed on purpose** to the pull request: the check runs again and passes. A new push takes the label off,
because it can bring something nobody has looked at yet.

## A new screen

Add a test to `screens.spec.js`. Its name is the name of the screenshot.
