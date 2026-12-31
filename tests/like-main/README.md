# The check "like main"

A pull request brings its own tests. It could change a test together with what it breaks, or take it out,
and still be green. So every pull request also has to pass the tests of **main**:

    npm run test:like-main          # the same check on your own machine, against origin/main

## How it works

1. `run.js` takes main out of git and runs main's browser tests on the app of the pull request.
   A test that fails is something that worked on main and works differently now.
2. `hand-over.spec.js` writes a notebook with main's version of the app and opens it in this one, and the other way
   around. An update must not lose anything, and neither must going back to the version before.
3. There may not be fewer tests than on main.

What is different is listed in one comment on the pull request, by the names of the tests.

## When something works differently on purpose

The check fails, so a change nobody meant does not slip through. When every line in the comment is meant, add the
label **works differently on purpose** to the pull request: the check runs again and passes. A new push takes the label off,
because it can bring something nobody has looked at yet.
