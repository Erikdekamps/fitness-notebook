# Fitness Notebook

A fitness log that looks and feels like a paper notebook. The whole app is `index.html` plus its font in `fonts/`. Your notebook is saved in the browser.

## Use it

Open `index.html` in a browser, or the GitHub Pages site.

## Test it

```sh
npm test                     # unit tests (Node 22, nothing to install)
npm ci                       # once, for the checks below
npm run lint                 # ESLint: index.html and the tests
npm run types                # type check: the app in index.html, the tests and the tools
npm run test:clocks          # the unit tests on other days and in other time zones
npm run test:e2e             # browser tests: Chrome and Safari, desktop and phone, WCAG 2.2 AA
npm run test:crap            # CRAP score, 5 at most per function
npm run test:mutation        # plants bugs in the logic: do the unit tests notice? min 95%
npm run test:screens         # every screen next to the same one on main
npm run test:like-main       # the tests of main on this version, and saved notebooks from one to the other
npm run test:all             # all of the above
npm run test:mutation:pages  # plants bugs in the code that draws the page: do the browser tests notice? takes an hour or more
```

GitHub runs all of it on every pull request. **Green is safe to merge without looking:**

- Every planted bug has to be noticed by a test, so the tests themselves are tested too. The few that nobody could ever see are listed with the reason, in `tests/mutation/known-survivors.json` and `tests/mutation/pages/known-survivors.json`.
- What looks or works differently from `main` makes the pull request red, also when it is meant. A comment on the pull request shows what it is. All of it on purpose? Put the label on it that the comment names, and the check runs again.
- After a merge everything is tested once more, and only then does it go live. Then the live site itself is opened and tried.

Logic lives in `<script data-testable>` blocks of `index.html`; those have the unit tests. What a screen decides (which key does what, what a button says) is in the `decide` block, so it is tested there too; the page blocks only draw, and the browser tests check those.

How to work on this repo, for an AI or a person, is in [AGENTS.md](AGENTS.md).

## Cardio

Cardio is a name with one number: minutes ("Treadmill 15 min") or the number of a class ("French Polynesia #3"). It is on the machine wheel of a new line, above the machines. The kg wheel then turns into minutes or the class number.

Bike, cross trainer, rowing machine, stair climber and treadmill are always there. To add your own, write it once in the text field, like "French Polynesia #1". The next time it is on the wheel: minutes start on those of last time, a class on the next number. A class leaves the wheel when it is not in your last 30 times of cardio. While nothing is done yet today, the wheel starts on the cardio you did last.

Cardio is saved as a text line, so old notebooks and backups work as they are.

## Machines

A new notebook has 149 machines: the list in the `machineList` block of `index.html`, and Dumbbells. You find a machine on the page of its muscle group. Not there? Add it at the bottom of the plans and machines tab, under "your own machines". Drag it left to remove it; the lines you wrote with it stay. The machines of the list are not renamed or removed. Each machine has its own page: its muscle groups, what it works, and your weights on it.

There are twelve muscle groups: chest, back, shoulders, biceps, triceps, forearms, abs, glutes, quads, hamstrings, inner thighs and calves. A machine's main group is the group of what it works mostly; its second groups are those of what else it works. Each group has its own page: the machines it is the main group of, by muscle, then the ones it is a second group of. Dumbbells and your own machines are in no group.

What each machine works comes from the list of exercises of [Workout Guide](https://github.com/bryllim/workout-guide) by Bryl Lim (`packages/workout-guide/manifest.json`, as it was on 27 August 2026, commit `aac599224bb9780305239607ef98540b7e0ce389`), under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Here it is in plainer words: "back of the shoulders" for rear delts. Changed this way, it is shared under the same license. Rotary torso and Glute ham raise are not in Workout Guide: what they work is our own. The rest of the app keeps its own license (see `LICENSE`).
