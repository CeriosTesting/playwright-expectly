import { expect, test } from "@playwright/test";

import { withReturn, withReturnUnlocated } from "../../../packages/playwright-expectly/src/expectly-return";
import type { ExpectWithReturn } from "../../../packages/playwright-expectly/src/expectly-return";

// The same reporter fixture can verify source imports and built CJS/ESM entries.
const wrap = process.env.EXPECTLY_STACK_ENTRY
	? (require(process.env.EXPECTLY_STACK_ENTRY) as { withReturn: typeof withReturn }).withReturn
	: withReturn;
// Explicitly typed: type-narrowing assertions require it (TS2775).
const wrapped: ExpectWithReturn = wrap(expect);
// The mode for when the Playwright package cannot be located: boxed steps instead of native ones.
const unlocated: ExpectWithReturn = withReturnUnlocated(expect);
const options = { timeout: 30, intervals: [1] };

function readMissingValue(): number {
	const data = undefined as unknown as { missing: { value: number } };
	return data.missing.value; // crash-line
}

test("regular", () => {
	wrapped(1).toBe(2); // call:regular
});

test("poll", async () => {
	await wrapped.pollAndReturn(() => 1, options).toBe(2); // call:poll
});

test("negated", async () => {
	await wrapped.pollAndReturn(() => 1, options).not.toBe(1); // call:negated
});

test("pass", async () => {
	const assertion = wrapped(async () => {
		await Promise.resolve();
		expect(1).toBe(2);
		return 1;
	});
	await assertion.toPassAndReturn(options); // call:pass
});

test("detached", async () => {
	const matcher = wrapped.pollAndReturn(() => 1, options).toBe;
	await matcher(2); // call:detached
});

test("success", async () => {
	await wrapped.pollAndReturn(() => 1, options).toBe(1); // call:success
});

test("soft-pass", async () => {
	const assertion = wrapped.soft((): number => {
		throw new Error("not yet");
	});
	const value = await assertion.toPassAndReturn(options); // call:soft-pass
	test.info().annotations.push({ type: "returned", description: JSON.stringify(value ?? null) });
	test.info().annotations.push({ type: "continued", description: "yes" });
});

test("soft-poll", async () => {
	const value = await wrapped.soft.pollAndReturn(() => 1, options).toBe(2); // call:soft-poll
	test.info().annotations.push({ type: "returned", description: JSON.stringify(value ?? null) });
	test.info().annotations.push({ type: "continued", description: "yes" });
});

test("message", async () => {
	await wrapped.pollAndReturn(() => 1, { ...options, message: "order is ready" }).toBe(2); // call:message
});

test("pass-message", async () => {
	const assertion = wrapped((): number => {
		throw new Error("not yet");
	}, "callback never passed");
	await assertion.toPassAndReturn(options); // call:pass-message
});

test("crash", async () => {
	await wrapped.pollAndReturn(() => readMissingValue(), options).toBe(1); // call:crash
});

test("soft-crash", async () => {
	const value = await wrapped.soft.pollAndReturn(() => readMissingValue(), options).toBe(1); // call:soft-crash
	test.info().annotations.push({ type: "returned", description: JSON.stringify(value ?? null) });
	test.info().annotations.push({ type: "continued", description: "yes" });
});

test("unlocated-poll", async () => {
	await unlocated.pollAndReturn(() => 1, options).toBe(2); // call:unlocated-poll
});

test("unlocated-pass", async () => {
	const assertion = unlocated((): number => {
		throw new Error("not yet");
	});
	await assertion.toPassAndReturn(options); // call:unlocated-pass
});

test("unlocated-typed", () => {
	unlocated.toBeDefined(undefined); // call:unlocated-typed
});

test("typed", () => {
	wrapped.toBeDefined(undefined); // call:typed
});

test("typed-not", () => {
	wrapped.not.toBeNull(null); // call:typed-not
});

test("typed-soft", () => {
	wrapped.soft.toBeDefined(undefined); // call:typed-soft
	test.info().annotations.push({ type: "continued", description: "yes" });
});
