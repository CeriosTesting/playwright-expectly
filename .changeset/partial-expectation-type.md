---
"@cerios/playwright-expectly": minor
---

`toEqualPartially()` types its expected value as a partial of the received value, so editors suggest the keys of the received type, also in nested objects and array items (#112). Every other expected value still compiles. The new exported type `PartialExpectation<T>` declares an expected value with checked keys and value types.
