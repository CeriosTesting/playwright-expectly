---
"@cerios/playwright-expectly-fuzzy": patch
---

- `toMatchFuzzy()` scores strings that still differ after preprocessing at most 99, so a threshold of 100 no longer passes for long strings that differ by a character (#95).
- `toMatchFuzzy()` throws a clear `TypeError` for a non-string expected value (#86).
