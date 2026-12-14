---
"@cerios/playwright-expectly": minor
---

`pollAndReturn()` and `toPassAndReturn()` are reported exactly like Playwright's own `expect.poll()` and `toPass()`.

- The native step is located at the test's line, with its native title: a custom message, `.not` and `soft` show in the report, and nested retry steps no longer point into this package (#115). The boxed `expect.pollAndReturn.<matcher>` and `expect.toPassAndReturn` wrapper steps are gone; they remain only as a fallback for when the Playwright package cannot be located.
- An error that the callback of `pollAndReturn()` throws keeps its own stack, so the report shows the line that threw instead of the line of the assertion (#114).
- `pollAndReturn(...).toBeDefined()`, `toBeUndefined()`, `toBeNull()`, `toBeTruthy()` and `toBeFalsy()`, and their `.not` forms, resolve with the narrowed type: a `User` instead of a `User | undefined`. Soft polls do not narrow (#119).
- `pollAndReturn()` throws a clear `TypeError` for a first argument that is not a function, and `.not.not` is `undefined` as on a native poll (#116).
- The matcher types of `pollAndReturn()` keep every overload, so `toMatchSnapshot("name.png")` compiles (#117).
- The call site is read correctly from a path that contains ` (`, such as `Projects (old)` (#118).
