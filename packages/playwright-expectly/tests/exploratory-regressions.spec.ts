import { expect, test } from "@playwright/test";

import { getRejectedErrorSync, stripAnsi } from "../../../tests/common/assertion-utils";
import { expectly } from "../src/expectly";
import { expectlyAny } from "../src/expectly-any";
import { expectlyCollection } from "../src/expectly-collection";
import { expectlyNumberArray } from "../src/expectly-number-array";
import { expectlyObjectArray } from "../src/expectly-object-array";
import { expectlyString } from "../src/expectly-string";
import { expectlyStringArray } from "../src/expectly-string-array";

test.describe("toBeNear with large integers", () => {
	test("whole-number differences are not absorbed by the rounding allowance", () => {
		expectlyAny(1.7e15 + 1).not.toBeNear(1.7e15, { tolerance: 0 });
		expectlyAny(4503599627370497).not.toBeNear(4503599627370496, { tolerance: 0 });
		expectlyAny(9007199254740996).not.toBeNear(9007199254740992, { tolerance: 1 });
		expectlyAny(1.7e15 + 1).toBeNear(1.7e15, { tolerance: 1 });
	});

	test("decimal inputs still absorb binary rounding", () => {
		expectlyAny(19.99).toBeNear(20, { tolerance: 0.01 });
	});

	test("the reported difference is never rounded down to the allowed amount", () => {
		const error = getRejectedErrorSync(() => expectlyAny(101.0000000000002).toBeNear(100, { tolerance: 1 }));
		const difference = /Difference: (\S+)/.exec(stripAnsi(error.message))?.[1];
		expect(Number(difference)).toBeGreaterThan(1);
	});
});

test.describe("toSatisfy with an async predicate", () => {
	test("throws instead of treating the promise as truthy", () => {
		expect(() => expectlyAny(1).toSatisfy(() => Promise.resolve(false))).toThrow(
			"toSatisfy: predicate must return a value synchronously",
		);
		expect(() => expectlyAny(1).not.toSatisfy(() => Promise.resolve(true))).toThrow("synchronously");
	});
});

test.describe("toEqualPartially with an own __proto__ key", () => {
	test("projects the key as data instead of setting the prototype", () => {
		const payload: unknown = JSON.parse('{"__proto__":{"x":1},"a":1}');
		expectlyAny(payload).toEqualPartially(payload);
		expectlyAny(payload).toEqualPartially(JSON.parse('{"__proto__":{"x":1}}'));
		expectlyAny(payload).not.toEqualPartially(JSON.parse('{"__proto__":{"x":2}}'));
	});
});

test.describe("toEqualPartially failure message", () => {
	test("shows a plain field mismatch even when an array also fails", () => {
		const error = getRejectedErrorSync(() => expectlyAny({ a: 1, list: [1, 2] }).toEqualPartially({ a: 2, list: [3] }));
		const message = stripAnsi(error.message);
		expect(message).toMatch(/-\s+"a": 2/);
		expect(message).toMatch(/\+\s+"a": 1/);
	});
});

test.describe("merged array matchers", () => {
	test("name both supported element types for an unsupported array", () => {
		expect(() => expectly([1, "2"] as unknown as number[]).toHaveAscendingOrder()).toThrow(
			"received value must be a number array or string array, got: array of number | string",
		);
		expect(() => expectly([1n, 2n] as unknown as number[]).toHaveUniqueValues()).toThrow(
			"must be a number array or string array, got: array of bigint",
		);
	});
});

test.describe("generic matcher messages", () => {
	test("matchers without an argument do not print (expected) in the hint", () => {
		for (const assertion of [
			(): void => expectlyAny(1).toBeNullish(),
			(): void => expectlyAny(1.5).toBeInteger(),
			(): void => expectlyAny(1).toBeFloat(),
			(): void => expectlyAny({}).toBePrimitive(),
			(): void => expectlyAny(1).toBeArray(),
			(): void => expectlyAny(1).toBeObject(),
		]) {
			const message = stripAnsi(getRejectedErrorSync(assertion).message);
			expect(message).not.toContain("(expected)");
			expect(message).toMatch(/expect\(received\)\.\w+\(\)/);
		}
	});

	test("toBePrimitive names null as null", () => {
		const error = getRejectedErrorSync(() => expectlyAny(null).not.toBePrimitive());
		expect(stripAnsi(error.message)).toContain("null (null)");
	});

	test("toBeFloat reports -Infinity as -Infinity", () => {
		const error = getRejectedErrorSync(() => expectlyAny(-Infinity).toBeFloat());
		expect(stripAnsi(error.message)).toContain("(value is -Infinity)");
	});
});

test.describe("order matchers with numeric: false", () => {
	test("an explicit default keeps code-unit order", () => {
		expectlyStringArray(["Z", "a"]).toHaveAscendingOrder();
		expectlyStringArray(["Z", "a"]).toHaveAscendingOrder({ numeric: false });
		expectlyStringArray(["a", "Z"]).toHaveDescendingOrder({ numeric: false });
		expectlyStringArray(["a", "Z"]).not.toHaveAscendingOrder({ numeric: false });
	});
});

test.describe("toContainEntries argument validation", () => {
	test("every entry must be a [key, value] pair", () => {
		const pairError = "toContainEntries: every entry must be a [key, value] pair";
		expect(() => expectlyCollection({ a: "1" }).toContainEntries(["a1"] as never)).toThrow(pairError);
		expect(() => expectlyCollection({ a: 1 }).toContainEntries([["a", 1, "x"]] as never)).toThrow(pairError);
		expect(() => expectlyCollection({ a: 1 }).toContainEntries([{ a: 1 }] as never)).toThrow(pairError);
	});
});

test.describe("invalid expected arguments", () => {
	test("toStartWith and toEndWith require a string", () => {
		expect(() => expectlyString("undefined_id").toStartWith(undefined as unknown as string)).toThrow(
			"toStartWith: expected value must be a string, got: undefined",
		);
		expect(() => expectlyString("id-null").toEndWith(null as unknown as string)).toThrow(
			"toEndWith: expected value must be a string, got: null",
		);
		expect(() => expectlyString("abc").toStartWith(/a/ as unknown as string)).toThrow("must be a string");
	});

	test("case and whitespace insensitive equality require a string", () => {
		expect(() => expectlyString("5").toEqualCaseInsensitive(5 as unknown as string)).toThrow(
			"toEqualCaseInsensitive: expected value must be a string",
		);
		expect(() => expectlyString("5").toEqualIgnoringWhitespace(5 as unknown as string)).toThrow(
			"toEqualIgnoringWhitespace: expected value must be a string",
		);
	});

	test("toBeUUID rejects an unsupported version", () => {
		expect(() => expectlyString("00000000-0000-9000-8000-000000000000").toBeUUID(9 as never)).toThrow(
			"toBeUUID: version must be an integer from 1 to 8, got: 9",
		);
		expect(() => expectlyString("00000000-0000-1000-8000-000000000000").toBeUUID(0 as never)).toThrow(
			"version must be an integer from 1 to 8",
		);
	});
});

test.describe("toBeValidEmail with combining marks", () => {
	test("accepts internationalized domains whose labels contain marks", () => {
		expectlyString("user@उदाहरण.भारत").toBeValidEmail();
		expectlyString("u@café.com").toBeValidEmail();
		expectlyString("u@́cafe.com").not.toBeValidEmail();
	});
});

test.describe("object order matchers on a single item", () => {
	test("still validate the property", () => {
		expect(() => expectlyObjectArray([{ age: 1 }]).toHaveObjectsInAscendingOrderBy("agee")).toThrow("agee");
		expect(() => expectlyObjectArray([{ age: 1 }]).toHaveObjectsInDescendingOrderBy("agee")).toThrow("agee");
		expectlyObjectArray([{ age: 1 }]).toHaveObjectsInAscendingOrderBy("age");
	});
});

test.describe("number-array rounding tolerance", () => {
	test("is relative to tiny values too", () => {
		expectlyNumberArray([1e-17, 1e-17]).not.toHaveSum(0);
		expectlyNumberArray([1e-20]).not.toHaveSum(2e-20);
		expectlyNumberArray([5e-17]).not.toHaveAverage(0);
		expectlyNumberArray([0, 1e-17]).not.toHaveRange(0);
		expectlyNumberArray([0.1e-17, 0.2e-17]).toHaveSum(0.3e-17);
		expectlyNumberArray([0, 0]).toHaveSum(0);
	});
});

test.describe("toIncludeAnyMembers with no candidates", () => {
	test("throws instead of passing vacuously", () => {
		expect(() => expectlyCollection([1]).not.toIncludeAnyMembers([])).toThrow("expected");
		expect(() => expectlyCollection([1]).toIncludeAnyMembers([])).toThrow("expected");
	});
});

/** `[first, <hole>, last]`: index 1 was never assigned. */
function withHole<T>(first: T, last: T): T[] {
	const array: T[] = [first];
	array[2] = last;
	return array;
}

test.describe("sparse arrays", () => {
	test("typed array matchers reject holes", () => {
		expect(() => expectlyNumberArray(withHole(1, 2)).toBeAllPositive()).toThrow("got: array with holes");
		expect(() => expectlyNumberArray(withHole(5, 1)).toHaveMin(1)).toThrow("array with holes");
		expect(() => expectlyStringArray(withHole("a", "b")).toHaveAscendingOrder()).toThrow("array with holes");
	});

	test("toSatisfyAll visits holes as undefined", () => {
		expectlyCollection(withHole(1, 2)).not.toSatisfyAll((value) => value !== undefined);
	});
});
