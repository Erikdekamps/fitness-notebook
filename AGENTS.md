# For an AI that works on this repo

A fitness log that looks and feels like a paper notebook. The whole app is one file, `index.html`, plus one font. No build,
no dependencies, no server: the notebook is saved in the browser of the person who uses it. It is live on
<https://erikdekamps.github.io/fitness-notebook/>, and every merge to `main` goes live by itself.

`README.md` says what the app does. This file says how to change it.

## Green means merge

The owner merges a green pull request **without looking at it**. The checks are the only review there is. So:

- **Never make a check weaker to get green.** No test taken out, skipped or loosened, no limit raised, no longer list of known
  survivors "for now". When a check is wrong, say so in the pull request, and ask.
- **Never put a label "… on purpose" on a pull request yourself** (see Labels). It is the owner saying yes.
- **Change a check only when that is what you were asked to do**, in a pull request of its own.
- **A bug got through?** First the test that fails because of it, then the fix. The bug is the smaller problem; the hole is the bigger one.
- **A flaky test is a broken test.** CI goes red on it. Find out what it does not wait for; never add a retry or a longer sleep.
- **New behaviour comes with its tests**, in the same pull request, and with the texts that describe it: `README.md`, the comment
  above the block, `design/README.md`.
- **Learned something the next AI would need? Put it in this file**, in the same pull request. Take out what is no longer true.

## What is where

| Place | What |
| --- | --- |
| `index.html` | The app: CSS, then the HTML of every screen, then the code in named `<script data-module>` blocks |
| `fonts/` | The handwriting, the one file besides the page |
| `design/` | A picture of every screen, with what it shows, and the colours and sizes |
| `tests/unit/` | The logic, in Node, straight out of `index.html` |
| `tests/clocks/` | The unit tests again, on other days and in other time zones |
| `tests/e2e/` | The app in real browsers, used the way a person does. Helpers in `app.js`, what every test gets in `fixtures.js` |
| `tests/e2e/old-notebooks/` | Notebooks really saved by older versions |
| `tests/mutation/` | Plants bugs in the logic: does a unit test notice? `pages/`: the same for the code that draws, with the browser tests |
| `tests/crap/` | No function may be both complicated and badly tested (CRAP score, 5 at most) |
| `tests/screens/` | Every screen next to the same screen on `main` |
| `tests/like-main/` | The tests of `main` on this version, and a notebook handed over between the two |
| `tests/site/` | Builds `_site/`, what is published, and looks at the live site after a deploy |
| `.github/` | The workflows; `actions/` and `comment.sh` are parts they share |

## How index.html is put together

- **Blocks.** Each `<script data-module="x">` is one subject, adds one thing to the global `FN` by its own name, and takes what it needs
  from blocks **above** it. `tests/unit/page.test.js` checks these rules.
- **Two kinds.** Blocks with `data-testable` are logic: they never touch the page, and have unit tests. The others only draw.
  A choice (which key does what, what a button says, where a panel starts) goes in the logic block `decide`, not in the block that draws it.
- **One place changes the data:** the `Notebook` class. Each change saves at once; one that can be undone returns its undo.
- **What people type is never HTML:** it goes through `escapeHtml`, everywhere.
- **Everything stands on the ruled lines.** One line is `--line`: 44 px, 52 with large text. Every row, title and gap is a whole number
  of lines high; `layout.spec.js` measures it. A size that is in the CSS and in `config` must be the same in both.
- **Pen and pencil.** Pen (blue) is what was logged. Pencil (grey) is a hint, or a line not logged yet.
- **CSS order counts:** two rules that weigh the same, and the last one wins. The sections are numbered at the top of the file.
- **No other sites, no packages, no build.** Not for one icon either: an SVG in the page.
- Types are in JSDoc comments, and checked. Comments say what something is for, in plain words, like the ones that are there.

## Saved data: the one thing that cannot be fixed afterwards

People have months of training in their browser and no other copy.

- The keys never change: `fitness-notebook.v1` (the notebook), `.prefs.v1` (settings), `.timer.v1` (a running timer).
- A new field may be missing in old notebooks, and a version before yours has to ignore it: people can still have the old page open.
  `tests/like-main/hand-over.spec.js` goes both ways.
- Changed what is saved? Add a notebook saved by the version **before** it to `tests/e2e/old-notebooks/`.
- A machine never leaves the list (`machineList`): people have their weights on it. It is found by its name, so when it gets a new one,
  the old one goes in `OTHER_NAMES`.
- Storage can be full, blocked or broken. The app opens and works all the same.

## Words

- English, short and plain. Days and months are Dutch (`ma 23/11`, `nov`), as in the paper notebook the app copies.
- On the paper in small letters ("tap to add a line", "bring a copy back"); on panels and messages with a capital ("Log set 1", "Line removed").
- A set is kg × reps × sets. Kilos with a point: `22.5`.
- Commits and pull requests: what is different for the person who uses it, in plain words, like the ones in `git log`. No links to an AI session.

## Commands

`npm ci` once; `npm test` works without. Times are from a laptop.

| Command | Checks | Takes |
| --- | --- | --- |
| `npm test` | The logic | seconds |
| `npm run lint`, `npm run types` | Mistakes in the code, page and tests | seconds |
| `npm run test:clocks` | The unit tests on 36 other days and in 5 time zones | 1 min |
| `npx playwright test --project=desktop panel` | One spec file, one browser: use this while you work | seconds |
| `npm run test:e2e` | Everything in Chrome and Safari, desktop and phone | 15 min |
| `npm run test:crap` | Complicated and badly tested functions; run `test:e2e` first | seconds |
| `npm run test:mutation` | Bugs in the logic that no unit test notices | 5 min |
| `npm run test:mutation:pages -- 3301 3405` | Bugs on these lines of `index.html` that no browser test notices. Names of blocks work too (`-- sheet wheel`). Without any: all of them, an hour or more; leave that to GitHub | 10 min |
| `npm run test:screens` | Screens that look different from `main` | 3 min |
| `npm run test:like-main` | Things that work differently from `main` | 5 min |

Before you push: lint, types, `npm test`, and the spec files of what you touched. GitHub does the rest, faster than you can.

## Where a new test goes

| You changed | Test it in |
| --- | --- |
| A rule, a number, a text a function makes | `tests/unit/`, in the file of its block |
| What a tap, a key or a swipe does | `tests/e2e/`, in the spec file of that part |
| Something every screen has (a tab, a title, a row) | The specs that visit every screen: `layout`, `accessibility`, `names`, `keyboard` |
| How a screen looks, or a new screen | `tests/screens/screens.spec.js` |
| How it feels: a style for fingers, something that glides | `tests/e2e/feel.spec.js`: no picture shows that |
| What is saved | `tests/unit/notebook.test.js`, and an old notebook (see above) |

**A browser test**

- Reads like what a person does. Use the helpers in `tests/e2e/app.js` (`openApp`, `pick`, `addLine`, `swipe`, …); look things up by role and name.
- "Today" is always Monday 23 November 2026, 10:00 in Amsterdam, and the clock runs. `page.clock.fastForward` for a timer.
- Starts on the example notebook, or on your own with `startWith(page, { machines, plans, lines })`, **before** `openApp`.
- Is it a rule of the app and not about a browser? Tag it `RULES`: it then runs in one browser instead of four.
- Any error in the console fails it. Open a second tab with `newTab()`, never with `context.newPage()`.
- Waits for what it is about to touch: `await expect(sheet(page)).toHaveClass(/is-open/)`. A closed panel keeps its old text, so text alone does not say it is open.
- Measures a place on the screen only after `stillness(page)`.
- Needs a moment in the middle of something (a line that slides away)? `page.clock.pauseAt(…)`, then `runFor(ms)`. That holds for every tab of the test.
- Checks what a person would see, not how it is made. Run a new one ten times (`--repeat-each=10`) before you trust it.

**"NOT NOTICED"** in the log of `logic` or `page bugs`: the tests stay green with that bug in the app. In this order:

1. Write the test that notices it. The part between « and » is what was changed, and behind the arrow is what it became.
2. Does the code never do anything? Take the code out.
3. Could nobody ever see the difference? Then it goes in `known-survivors.json` (in `tests/mutation/`, or in `pages/` there for code that draws)
   with the reason. "Hard to test" is no reason. After a run here the whole text to copy is in `reports/mutation-pages/survivors.json`.

## What GitHub runs

`test.yml`, on every pull request: `logic`, `browser` (chrome, safari, iphone), `page bugs` (eight parts), `screens`, `like main`.
`checks` is green only when all of them are, and the checks themselves are the same as on `main`. The branch protection asks for
`checks` and the three browsers by these names, so do not rename them.
After a merge `pages.yml` runs the tests once more on `main`, publishes, and then opens the live site to see that it works.
When that is red, the site stays as it was: fix it first.

**Labels.** Three checks fail on every difference with `main`, meant or not, and write a comment that says what it is:

| Check | Fails when | The label that says it is meant |
| --- | --- | --- |
| `screens` | Something looks different | *looks changed on purpose* |
| `like main` | Something works differently, or `main` has more tests | *works differently on purpose* |
| `same checks`, and `checks` with it | A file that decides what passes is different: a workflow, a limit, a list of known survivors | *checks changed on purpose* |

So a new look, new behaviour or a new rule is red until the owner says yes. Tell them in the pull request what is different and why, in a
few plain sentences, and which label is theirs to put on. A new push takes the labels off again: push first, then ask.
`same checks` always runs as it is on `main`: a change to `checks-changed.yml` only counts after the merge.

**Dependabot** updates the test tools and the actions, never the app: it has nothing to update. Green is safe to merge there too.

## Good to know

- **Browsers in a sandbox.** `npx playwright install --with-deps chromium webkit`. Blocked? Look for browsers that are there already
  (`PLAYWRIGHT_BROWSERS_PATH`), or leave Safari to GitHub, and say so.
- **Dates in tests** without a time zone are read in the zone of the machine. Write `+01:00` or `+02:00` with a time.
- **Safari in Playwright** cannot send real touches: there `finger()` sends the events straight to the page, and nothing scrolls.
  A field in a panel that opens right after another panel does not get the focus in Safari: left like that, the keyboard then stays down.
- **`touchEnd`** in Chrome's own protocol names the fingers that go, not the ones that stay. Two fingers close together are a pinch: the page gets `pointercancel`.
- **A wheel settles 160 ms** after it stops, and one wheel can change another. `pick()` waits for that.
- **`tests/mutation/pages/noticed-by.json`** remembers which test noticed which planted bug, and that one goes first: `page bugs` takes ten
  minutes instead of fifty. It writes itself when you run `test:mutation:pages`; commit it along. An old one makes the check slower, never wrong.
- **Tests that read the code of `index.html`** as text cannot run on the copy with planted bugs. They belong in `tests/unit/page.test.js`.
- **Going back takes a moment**, and two screens can have a button with the same name ("tap here to add a machine"). Wait until the new screen is there, as `backTo()` does.
- **A test that fails only on GitHub:** the log names its slowest steps. Run it here with `--repeat-each=50 --workers=4`; most often it does not wait for something.
- **Known flaw:** on a machine's page the lines with a small label ("main", "mostly") are 1 px too high, so what is under them slips off the ruled lines.
  `layout.spec.js` lets that pass (`slips`) until somebody fixes it.
- **`test:screens` and `test:like-main`** compare with `origin/main`: fetch it first.
