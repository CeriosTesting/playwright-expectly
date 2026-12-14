import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { MatcherReturnType } from "@playwright/test";

import { getRejectedErrorSync, stripAnsi } from "../../../tests/common/assertion-utils";
import { expectly, expectlyMatchers } from "../src/expectly";
import { parseFrameLocation, withReturn, withReturnUnlocated } from "../src/expectly-return";
import type { ExpectWithReturn } from "../src/expectly-return";

function checkPollAndReturnMatcherTypes(matchers: ReturnType<typeof expectly.pollAndReturn<string>>): Promise<string> {
	const value: Promise<string> = matchers.toBeUUID(4);
	const negatedValue: Promise<string> = matchers.not.toBeUUID(4);
	// @ts-expect-error UUID versions outside the supported set must be rejected.
	void matchers.toBeUUID(9);
	// @ts-expect-error UUID versions outside the supported set must be rejected for `.not`.
	void matchers.not.toBeUUID(9);
	void negatedValue;
	return value;
}

void checkPollAndReturnMatcherTypes;

type Order = { id: number };

/** Type-checked by `npm run lint`: a passed matcher narrows the polled value (#119), overloads stay (#117). */
async function checkPollAndReturnResultTypes(
	findOrder: () => Promise<Order | undefined>,
	findNullable: () => Order | null,
	readFlag: () => boolean | undefined,
	readImage: () => Buffer,
): Promise<void> {
	const defined: Order = await expectly.pollAndReturn(findOrder).toBeDefined();
	const notUndefined: Order = await expectly.pollAndReturn(findOrder).not.toBeUndefined();
	const notNull: Order = await expectly.pollAndReturn(findNullable).not.toBeNull();
	const truthy: Order = await expectly.pollAndReturn(findOrder).toBeTruthy();
	const notFalsy: true = await expectly.pollAndReturn(readFlag).not.toBeFalsy();
	const isNull: null = await expectly.pollAndReturn(findNullable).toBeNull();
	const isUndefined: undefined = await expectly.pollAndReturn(findOrder).toBeUndefined();
	const notDefined: undefined = await expectly.pollAndReturn(findOrder).not.toBeDefined();
	const falsy: false | undefined = await expectly.pollAndReturn(readFlag).toBeFalsy();
	const notTruthy: null = await expectly.pollAndReturn(findNullable).not.toBeTruthy();
	const fromNative: Order = await withReturn(expect).pollAndReturn(findOrder).toBeDefined();

	// Any other matcher resolves with the polled type as it is.
	const matched: Order | undefined = await expectly.pollAndReturn(findOrder).toEqual({ id: 1 });
	// @ts-expect-error toEqual() does not prove that the value is defined.
	const matchedOrder: Order = await expectly.pollAndReturn(findOrder).toEqual({ id: 1 });

	// A soft poll also resolves after a failure, with the last polled value: it must not narrow.
	const soft: Order | undefined = await expectly.soft.pollAndReturn(findOrder).toBeDefined();
	// @ts-expect-error A soft poll does not narrow.
	const softOrder: Order = await expectly.soft.pollAndReturn(findOrder).toBeDefined();
	// @ts-expect-error A soft negated poll may resolve with the null that failed it.
	const softNotNull: Order | undefined = await expectly.soft.pollAndReturn(findNullable).not.toBeNull();
	// @ts-expect-error A soft poll from configure() does not narrow.
	const configuredSoft: Order = await expectly.configure({ soft: true }).pollAndReturn(findOrder).toBeTruthy();

	// Every overload of a native matcher is kept.
	const namedSnapshot: Buffer = await expectly.pollAndReturn(readImage).toMatchSnapshot("image.png");
	const namedSnapshotWithOptions: Buffer = await expectly
		.pollAndReturn(readImage)
		.toMatchSnapshot("image.png", { threshold: 0.1 });
	const snapshotByOptions: Buffer = await expectly.pollAndReturn(readImage).not.toMatchSnapshot({ name: "image.png" });
	// @ts-expect-error Arguments are still checked against the overloads.
	void expectly.pollAndReturn(readImage).toMatchSnapshot(5);
	// @ts-expect-error The callback must be a function.
	void expectly.pollAndReturn(readImage()).toBeDefined();

	void [
		defined,
		notUndefined,
		notNull,
		truthy,
		notFalsy,
		isNull,
		isUndefined,
		notDefined,
		falsy,
		notTruthy,
		fromNative,
		matched,
		matchedOrder,
		soft,
		softOrder,
		softNotNull,
		configuredSoft,
		namedSnapshot,
		namedSnapshotWithOptions,
		snapshotByOptions,
	];
}

void checkPollAndReturnResultTypes;

test.describe("pollAndReturn", () => {
	test("supports expectly custom matchers", async () => {
		const uuid = "550e8400-e29b-41d4-a716-446655440000";
		const result = await expectly.pollAndReturn(() => uuid).toBeUUID(4);
		expect(result).toBe(uuid);
	});

	test("returns the value that passed, without calling again", async () => {
		let attempts = 0;
		const order = await expectly
			.pollAndReturn(() => ({ id: "123", status: ++attempts < 3 ? "PENDING" : "COMPLETED" }), {
				timeout: 1_000,
				intervals: [10],
			})
			.toMatchObject({ status: "COMPLETED" });

		expect(order).toEqual({ id: "123", status: "COMPLETED" });
		expect(attempts).toBe(3);
	});

	test("supports .not and synchronous callbacks", async () => {
		const result = await expectly.pollAndReturn(() => "READY").not.toBe("PENDING");
		expect(result).toBe("READY");
	});

	test("propagates native timeout errors", async () => {
		await expect(
			expectly.pollAndReturn(() => "PENDING", { timeout: 100, intervals: [10] }).toBe("COMPLETED"),
		).rejects.toThrow();
	});
});

test.describe("pollAndReturn - exploratory regressions", () => {
	function firstFrame(error: unknown): string {
		const stack = error instanceof Error ? (error.stack ?? "") : "";
		return stack.split("\n").find((line) => line.trimStart().startsWith("at ")) ?? "";
	}

	test("an error thrown by the callback keeps its own stack (#114)", async () => {
		function readMissingValue(): number {
			throw new TypeError("no value yet");
		}

		const error: unknown = await expectly
			.pollAndReturn(() => readMissingValue())
			.toBe(1)
			.catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(TypeError);
		expect(firstFrame(error)).toContain("readMissingValue");
		expect((error as Error).stack).toContain("expectly-return.spec.ts");
	});

	test("an assertion failure points at the matcher call and at nothing internal (#114, #115)", async () => {
		const error: unknown = await expectly
			.pollAndReturn(() => 1, { timeout: 30, intervals: [1] })
			.not.toBe(1)
			.catch((caught: unknown) => caught);

		expect(firstFrame(error)).toContain("expectly-return.spec.ts");
		for (const internal of ["expectly-return.ts", "expectly-poll-and-return", "node_modules"]) {
			expect(firstFrame(error)).not.toContain(internal);
		}
		expect(stripAnsi((error as Error).message)).toContain("expect(received).not.toBe(expected)");
	});

	test("a first argument that is not a function is rejected by name (#116)", () => {
		const pollAndReturn = (callback: unknown): unknown => expectly.pollAndReturn(callback as () => unknown);

		for (const wrong of [5, "https://example.com", undefined, null, Promise.resolve(1), { then: 1 }]) {
			expect(() => pollAndReturn(wrong)).toThrow(TypeError);
			expect(() => pollAndReturn(wrong)).toThrow(
				"`expect.pollAndReturn()` accepts only a function as its first argument.",
			);
		}
		expect(() => expectly.soft.pollAndReturn(5 as unknown as () => unknown)).toThrow(TypeError);
	});

	test("a negated matcher object has no not of its own, as with expect.poll() (#116)", () => {
		const negated: object = expectly.pollAndReturn(() => 1).not;

		expect(Reflect.get(negated, "not")).toBeUndefined();
		expect(Reflect.get(expect.poll(() => 1).not, "not")).toBeUndefined();
	});

	test("a matcher object can be reused, detached and called concurrently", async () => {
		let calls = 0;
		const matchers = expectly.pollAndReturn(() => ++calls, { intervals: [1] });
		const { toBeGreaterThan } = matchers;

		const [first, second] = await Promise.all([toBeGreaterThan(3), matchers.toBeGreaterThan(6)]);

		expect(first).toBeGreaterThan(3);
		expect(second).toBeGreaterThan(6);
		expect(await matchers.not.toBe(0)).toBeGreaterThan(0);
	});
});

test.describe("call-site parsing (#118)", () => {
	test("reads frames with and without a function name", () => {
		expect(parseFrameLocation("    at run (C:\\work\\tests\\a.spec.ts:12:34)")).toEqual({
			file: "C:\\work\\tests\\a.spec.ts",
			line: 12,
			column: 34,
		});
		expect(parseFrameLocation("    at /home/me/tests/a.spec.ts:7:2")).toEqual({
			file: "/home/me/tests/a.spec.ts",
			line: 7,
			column: 2,
		});
		expect(parseFrameLocation("    at async /home/me/tests/a.spec.ts:7:2")?.file).toBe("/home/me/tests/a.spec.ts");
		expect(parseFrameLocation("    at new Helper (/home/me/tests/helper.ts:3:9)")?.file).toBe(
			"/home/me/tests/helper.ts",
		);
		expect(parseFrameLocation("    at Object.<anonymous> (/home/me/a.ts:1:1)")?.line).toBe(1);
	});

	test("keeps a path that contains parentheses whole", () => {
		expect(parseFrameLocation("    at C:\\Projects (old)\\tests\\a.spec.ts:7:2")).toEqual({
			file: "C:\\Projects (old)\\tests\\a.spec.ts",
			line: 7,
			column: 2,
		});
		expect(parseFrameLocation("    at helper (C:\\Projects (old)\\tests (copy)\\a.spec.ts:11:10)")).toEqual({
			file: "C:\\Projects (old)\\tests (copy)\\a.spec.ts",
			line: 11,
			column: 10,
		});
		expect(parseFrameLocation("    at /home/me/app (v2)/a.spec.ts:7:2")?.file).toBe("/home/me/app (v2)/a.spec.ts");
	});

	test("reads file URLs and ignores frames without a location", () => {
		const fromUrl = parseFrameLocation(`    at ${pathToFileURL(__filename).href}:5:3`);
		expect(fromUrl).toEqual({ file: __filename, line: 5, column: 3 });
		expect(parseFrameLocation("    at <anonymous>")).toBeUndefined();
		expect(parseFrameLocation("    at Array.map (<anonymous>)")).toBeUndefined();
		expect(parseFrameLocation("")).toBeUndefined();
	});
});

test.describe("withReturn when the Playwright package cannot be located", () => {
	const unlocated: ExpectWithReturn = withReturnUnlocated(expect);

	test("return-aware assertions resolve with the passing value", async () => {
		let attempts = 0;

		expect(await unlocated.pollAndReturn(() => ++attempts, { intervals: [1] }).toBeGreaterThan(2)).toBe(3);
		expect(await unlocated.pollAndReturn(() => "READY").not.toBe("PENDING")).toBe("READY");
		expect(await unlocated(() => 42).toPassAndReturn({ timeout: 100 })).toBe(42);
		expect(
			await unlocated
				.configure({ timeout: 100 })
				.pollAndReturn(() => 1)
				.toBe(1),
		).toBe(1);
	});

	test("failures point at the call", async () => {
		const error: unknown = await unlocated
			.pollAndReturn(() => 1, { timeout: 30, intervals: [1] })
			.toBe(2)
			.catch((caught: unknown) => caught);
		const typedError = getRejectedErrorSync(() => unlocated.not.toBeNull(null));

		for (const failure of [error, typedError]) {
			expect((failure as Error).stack).toContain("expectly-return.spec.ts");
			expect((failure as Error).stack).not.toContain("expectly-return.ts");
			expect((failure as Error & { matcherResult?: unknown }).matcherResult).toBeDefined();
		}
		expect(() => unlocated.toBeDefined("x")).not.toThrow();
	});
});

test.describe("toPassAndReturn", () => {
	test("returns the result from the successful attempt", async () => {
		let attempts = 0;
		const order = await expectly(() => {
			const current = { id: 42, status: ++attempts < 3 ? "PENDING" : "COMPLETED" };
			expect(current.status).toBe("COMPLETED");
			return current;
		}).toPassAndReturn({ timeout: 1_000, intervals: [10] });

		expect(order.id).toBe(42);
		expect(order.status).toBe("COMPLETED");
		expect(attempts).toBe(3);
	});

	test("supports Promise<void> and undefined returns", async () => {
		const value = await expectly(() => {
			expect(true).toBe(true);
			return Promise.resolve();
		}).toPassAndReturn({ timeout: 100 });
		expect(value).toBeUndefined();
	});

	test("preserves the native synchronous toThrow matcher", () => {
		expectly(() => {
			throw new Error("boom");
		}).toThrow("boom");
	});

	test("propagates native toPass timeout errors", async () => {
		await expect(
			expectly(async () => {
				await Promise.resolve();
				expect(false).toBe(true);
				return "never";
			}).toPassAndReturn({ timeout: 100, intervals: [10] }),
		).rejects.toThrow();
	});
});

test("withReturn works on configured expect instances", async () => {
	const custom = withReturn(expect.configure({ timeout: 100 }));
	const value = await custom.pollAndReturn(() => 42).toBe(42);
	expect(value).toBe(42);
	const configured = custom.configure({ timeout: 150 });
	expect(await configured(() => "ok").toPassAndReturn({ timeout: 100 })).toBe("ok");
});

test("preserves typed extensions through configure and extend chains", async () => {
	const custom = withReturn(expect)
		.extend({
			toExceed(received: number, minimum: number): MatcherReturnType {
				return { pass: received > minimum, message: () => "expected a larger number" };
			},
		})
		.configure({ timeout: 100 })
		.extend({
			toReturn(received: () => number, expected: number): MatcherReturnType {
				return { pass: received() === expected, message: () => "unexpected return value" };
			},
		});
	const value: number = await custom.pollAndReturn(() => 42).toExceed(10);
	expect(value).toBe(42);
	expect(await custom.pollAndReturn(() => 42).not.toExceed(50)).toBe(42);
	custom(() => 42).toReturn(42);
	custom(() => 42).not.toReturn(43);
	const returned: number = await custom(() => 42).toPassAndReturn({ timeout: 100 });
	expect(returned).toBe(42);
});

test("returns data from successful asynchronous callbacks without repeating them", async () => {
	let pollCalls = 0;
	const polled = await expectly
		.pollAndReturn(
			async () => {
				await Promise.resolve();
				return { attempt: ++pollCalls };
			},
			{ timeout: 1_000, intervals: [1] },
		)
		.toEqual({ attempt: 2 });
	expect(polled).toEqual({ attempt: 2 });
	expect(pollCalls).toBe(2);
	let passCalls = 0;
	const passed = await expectly(async () => {
		await Promise.resolve();
		const value = { attempt: ++passCalls };
		expect(value.attempt).toBe(2);
		return value;
	}).toPassAndReturn({ timeout: 1_000, intervals: [1] });
	expect(passed).toEqual({ attempt: 2 });
	expect(passCalls).toBe(2);
});

function checkSoftReturnTypes(): void {
	const softPoll: Promise<string | undefined> = expectly.soft.pollAndReturn(() => "x").toBe("x");
	const softNotPoll: Promise<string | undefined> = expectly.soft.pollAndReturn(() => "x").not.toBeUUID(4);
	const softPass: Promise<number | undefined> = expectly.soft(() => 1).toPassAndReturn();
	const configuredSoft: Promise<number | undefined> = expectly
		.configure({ soft: true })(() => 1)
		.toPassAndReturn();
	const hardAgain: Promise<number> = expectly.soft
		.configure({ soft: false })
		.pollAndReturn(() => 1)
		.toBe(1);
	const keepsSoft: Promise<number | undefined> = expectly.soft
		.configure({ timeout: 1 })
		.pollAndReturn(() => 1)
		.toBe(1);
	// @ts-expect-error Soft assertions may resolve without a passing value.
	const notNarrowed: Promise<number> = expectly.soft(() => 1).toPassAndReturn();
	const hard: Promise<number> = expectly(() => 1).toPassAndReturn();
	void [softPoll, softNotPoll, softPass, configuredSoft, hardAgain, keepsSoft, notNarrowed, hard];
}

void checkSoftReturnTypes;

test("soft return-aware assertions are available and return passing values", async () => {
	expect(await expectly.soft.pollAndReturn(() => 42).toBe(42)).toBe(42);
	expect(await expectly.soft(() => 42).toPassAndReturn({ timeout: 100 })).toBe(42);
	const configured = withReturn(expect).configure({ soft: true, message: "configured" });
	expect(await configured.pollAndReturn(() => "READY").not.toBe("PENDING")).toBe("READY");
	expect(await configured(() => "ok").toPassAndReturn({ timeout: 100 })).toBe("ok");
	const softExtended = expectly.soft.extend({
		toExceed(received: number, minimum: number): MatcherReturnType {
			return { pass: received > minimum, message: () => "expected a larger number" };
		},
	});
	expect(await softExtended.pollAndReturn(() => 2).toExceed(1)).toBe(2);
	expect(test.info().errors).toHaveLength(0);
});

test("non-soft return-aware assertions reject failures and preserve custom messages", async () => {
	// Soft failures would fail this test; the reporter fixture in expectly-return-stack.spec.ts covers them.
	await expect(
		expectly
			.configure({ soft: false })
			.pollAndReturn(() => "PENDING", { timeout: 30, intervals: [1], message: "order was not ready" })
			.toBe("READY"),
	).rejects.toThrow("order was not ready");
	await expect(
		expectly((): number => {
			throw new Error("not yet");
		}, "callback never succeeded").toPassAndReturn({ timeout: 30, intervals: [1] }),
	).rejects.toThrow("callback never succeeded");
});

/** Type-checked by `npm run lint`; `@ts-expect-error` lines must keep failing. */
function checkNarrowingAssertionTypes(): void {
	const maybe = (): string | null | undefined => "x";
	const flag = (): boolean | undefined => true;

	const defined = maybe();
	expectly.toBeDefined(defined);
	const definedValue: string | null = defined;

	const notUndefined = maybe();
	expectly.not.toBeUndefined(notUndefined);
	const notUndefinedValue: string | null = notUndefined;

	const notNull = maybe();
	expectly.not.toBeNull(notNull);
	const notNullValue: string | undefined = notNull;

	const truthy = maybe();
	expectly.toBeTruthy(truthy);
	const truthyValue: string = truthy;

	const notFalsy = flag();
	expectly.not.toBeFalsy(notFalsy);
	const notFalsyValue: true = notFalsy;

	const isNull = maybe();
	expectly.toBeNull(isNull);
	const nullValue: null = isNull;

	const isUndefined = maybe();
	expectly.toBeUndefined(isUndefined);
	const undefinedValue: undefined = isUndefined;

	const notDefined = maybe();
	expectly.not.toBeDefined(notDefined);
	const notDefinedValue: undefined = notDefined;

	// `if (!value)` keeps `string`, since "" cannot be singled out, but turns `true` into nothing.
	const falsy = flag();
	expectly.toBeFalsy(falsy);
	const falsyValue: false | undefined = falsy;
	const falsyString = maybe();
	expectly.not.toBeTruthy(falsyString);
	const falsyStringValue: string | null | undefined = falsyString;
	const falsyObject = ((): { id: number } | null => null)();
	expectly.toBeFalsy(falsyObject);
	const falsyObjectValue: null = falsyObject;

	// Works on any wrapped expect, also after configure() and extend().
	const native: ExpectWithReturn = withReturn(expect);
	const fromNative = maybe();
	native.toBeTruthy(fromNative);
	const fromNativeValue: string = fromNative;
	const configured: ExpectWithReturn<typeof expectlyMatchers> = expectly.configure({ timeout: 10 });
	const fromConfigured = maybe();
	configured.not.toBeNull(fromConfigured);
	const fromConfiguredValue: string | undefined = fromConfigured;
	// The documented `tests/support` module pattern.
	const support: ExpectWithReturn<typeof expectlyMatchers> = withReturn(expect.extend(expectlyMatchers));
	const fromSupport = maybe();
	support.not.toBeUndefined(fromSupport);
	const fromSupportValue: string | null = fromSupport;
	support("x").toBeValidEmail();

	// Soft assertions continue after a failure, so they must not narrow.
	const soft = maybe();
	expectly.soft.toBeDefined(soft);
	// @ts-expect-error A soft assertion does not narrow.
	const softValue: string | null = soft;
	const softNot = maybe();
	expectly.soft.not.toBeNull(softNot);
	// @ts-expect-error A soft negated assertion does not narrow.
	const softNotValue: string | undefined = softNot;
	const configuredSoft: ExpectWithReturn<typeof expectlyMatchers, true> = expectly.configure({ soft: true });
	const fromConfiguredSoft = maybe();
	configuredSoft.toBeTruthy(fromConfiguredSoft);
	// @ts-expect-error A soft assertion from configure() does not narrow.
	const configuredSoftValue: string = fromConfiguredSoft;

	// Playwright's asymmetric `expect.not` matchers stay available.
	const asymmetric: unknown = expectly.not.stringContaining("x");
	void [
		definedValue,
		notUndefinedValue,
		notNullValue,
		truthyValue,
		notFalsyValue,
		nullValue,
		undefinedValue,
		notDefinedValue,
		falsyValue,
		falsyStringValue,
		falsyObjectValue,
		fromNativeValue,
		fromConfiguredValue,
		fromSupportValue,
		softValue,
		softNotValue,
		configuredSoftValue,
		asymmetric,
	];
}

void checkNarrowingAssertionTypes;

test.describe("type-narrowing assertions", () => {
	type Assertion = (value: unknown) => void;
	const names = ["toBeDefined", "toBeUndefined", "toBeNull", "toBeTruthy", "toBeFalsy"] as const;
	const samples: unknown[] = [undefined, null, false, 0, "", "x", 1, {}, []];

	/** Runs an assertion and returns its error message, or `undefined` when it passes. */
	function failure(assertion: () => void): string | undefined {
		try {
			assertion();
			return undefined;
		} catch (error) {
			return (error as Error).message;
		}
	}

	for (const name of names) {
		test(`${name} and not.${name} behave exactly like the native matcher`, () => {
			for (const value of samples) {
				const typed: Assertion = expectly[name];
				const typedNot: Assertion = expectly.not[name];
				const native = (): void => expect(value)[name]();
				const nativeNot = (): void => expect(value).not[name]();
				expect(
					failure(() => typed(value)),
					`${name}(${String(value)})`,
				).toBe(failure(native));
				expect(
					failure(() => typedNot(value)),
					`not.${name}(${String(value)})`,
				).toBe(failure(nativeNot));
			}
		});
	}

	test("narrows after a passing check and throws Playwright's error otherwise", () => {
		const name = ((): string | undefined => "Ada")();
		expectly.toBeDefined(name);
		expect(name.toUpperCase()).toBe("ADA");

		const error = getRejectedErrorSync(() => expectly.toBeDefined(undefined));
		expect(stripAnsi(error.message)).toContain("expect(received).toBeDefined()");
		expect(error.stack).toContain("expectly-return.spec.ts");
		expect(error.stack).not.toContain("expectly-return.ts");
		expect((error as Error & { matcherResult?: unknown }).matcherResult).toBeDefined();
	});

	test("accepts a custom message like expect() does", () => {
		expect(getRejectedErrorSync(() => expectly.not.toBeNull(null, "user was not found")).message).toContain(
			"user was not found",
		);
		expect(getRejectedErrorSync(() => expectly.toBeTruthy("", { message: "token was empty" })).message).toContain(
			"token was empty",
		);
	});

	test("is available on every wrapped expect", () => {
		const extended = expectly.extend({
			toExceed(received: number, minimum: number): MatcherReturnType {
				return { pass: received > minimum, message: () => "expected a larger number" };
			},
		});
		for (const wrapped of [withReturn(expect), expectly.configure({ timeout: 10 }), extended]) {
			expect(() => wrapped.toBeDefined(1)).not.toThrow();
			expect(() => wrapped.not.toBeNull(null)).toThrow();
			expect(() => wrapped.toBeFalsy(1)).toThrow();
		}
		expect(extended(2).toExceed).toBeInstanceOf(Function);
	});

	test("keeps Playwright's asymmetric expect.not matchers", () => {
		expect({ name: "Ada" }).toEqual({ name: expectly.not.stringContaining("Bob") });
		expect(["a"]).toEqual(expectly.not.arrayContaining(["b"]));
	});

	test("soft assertions record the failure and let the test continue", () => {
		// Soft failures would fail this test; the reporter fixture in expectly-return-stack.spec.ts covers them.
		expect(() => expectly.soft.toBeDefined("x")).not.toThrow();
		expect(() => expectly.soft.not.toBeNull("x")).not.toThrow();
		expect(test.info().errors).toHaveLength(0);
	});
});
