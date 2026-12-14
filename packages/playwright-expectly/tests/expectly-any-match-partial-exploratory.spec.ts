import { expect, test } from "@playwright/test";

import { getRejectedErrorSync, stripAnsi } from "../../../tests/common/assertion-utils";
import { expectlyAny } from "../src/expectly-any";

type User = { id: number; name: string; email: string; role: string };

const users: User[] = [
	{ id: 1, name: "Alice", email: "alice@example.com", role: "admin" },
	{ id: 2, name: "Bob", email: "bob@example.com", role: "user" },
	{ id: 3, name: "Carol", email: "carol@example.com", role: "user" },
];

function failureOf(assertion: () => void): string {
	return stripAnsi(getRejectedErrorSync(assertion).message);
}

/** A sparse array, built without a sparse literal. */
function withHole<T>(items: T[], holeIndex: number): T[] {
	const copy = [...items];
	// oxlint-disable-next-line typescript/no-array-delete
	delete copy[holeIndex];
	return copy;
}

test.describe("toEqualPartially - large arrays (#102)", () => {
	// Before the fix these took 16 s and 22 s. The limit is far above the few milliseconds they need now,
	// so that a slow machine does not fail the test, and far below the old times.
	const LIMIT_MS = 3_000;

	test("a long list of objects is matched without comparing every pair", () => {
		const rows = Array.from({ length: 3_000 }, (_, index) => ({ id: index, name: `user-${index}`, active: true }));
		const expected = rows.map(({ id }) => ({ id })).reverse();

		const start = Date.now();
		expectlyAny(rows).toEqualPartially(expected);
		expectlyAny(rows).toEqualPartially(expected, { arrayMode: "exactLength" });
		expect(Date.now() - start).toBeLessThan(LIMIT_MS);
	});

	test("a grid of nested arrays is matched quickly, also when rows and cells are shuffled", () => {
		const grid = Array.from({ length: 60 }, (_, row) => ({
			row,
			cells: Array.from({ length: 60 }, (_, column) => ({ column, value: `${row}:${column}` })),
		}));
		const expected = grid
			.map(({ row, cells }) => ({ row, cells: cells.map(({ value }) => ({ value })).reverse() }))
			.reverse();

		const start = Date.now();
		expectlyAny(grid).toEqualPartially(expected);
		expect(Date.now() - start).toBeLessThan(LIMIT_MS);
	});

	test("a long list of primitives is matched quickly", () => {
		const values = Array.from({ length: 5_000 }, (_, index) => `value-${index}`);

		const start = Date.now();
		expectlyAny(values).toEqualPartially([...values].reverse());
		expect(Date.now() - start).toBeLessThan(LIMIT_MS);
	});

	test("a failure in a long list is still explained", () => {
		const rows = Array.from({ length: 2_000 }, (_, index) => ({ id: index, name: `user-${index}` }));
		const message = failureOf(() => {
			expectlyAny(rows).toEqualPartially([{ id: 1_500, name: "someone else" }]);
		});

		expect(message).toMatch(/Closest actual\[1500\] \(50% match\)/);
		expect(message).toContain('"name": "user-1500"');
	});

	test("the lookup does not change which items match", () => {
		// 0 and -0, NaN, a missing key, a key that holds an object, and non-object items in one array.
		const received = [0, -0, Number.NaN, "1", 1, null, undefined, { id: 0 }, { id: -0 }, { id: { nested: 1 } }, {}];

		expectlyAny(received).toEqualPartially([Number.NaN, undefined, null, 1, "1"]);
		expectlyAny(received).toEqualPartially([{ id: { nested: 1 } }, { id: 0 }, { id: -0 }]);
		expectlyAny(received).not.toEqualPartially([-0, -0]);
		expectlyAny(received).not.toEqualPartially([{ id: 0 }, { id: 0 }]);
		expectlyAny(received).not.toEqualPartially([{ id: 1 }]);
		expectlyAny(received).not.toEqualPartially([1n]);
	});

	test("an item can still take the place another item would also fit", () => {
		// expected[0] fits both received items; expected[1] fits only the first.
		const received = [
			{ type: "a", id: 1 },
			{ type: "a", id: 2 },
		];
		expectlyAny(received).toEqualPartially([{ type: "a" }, { type: "a", id: 1 }]);
		expectlyAny(received).toEqualPartially([{ type: expect.any(String) }, { id: 1 }]);
	});
});

test.describe("toEqualPartially - explicit undefined keys are named (#103)", () => {
	test("at the top level", () => {
		const message = failureOf(() => {
			expectlyAny({ profile: { lastName: "Doe" } }).toEqualPartially(
				{ profile: { middleName: undefined } },
				{ requireExplicitUndefinedKeyPresence: true },
			);
		});

		expect(message).toContain(
			"Expected key explicitly set to undefined is missing in actual value: $.profile.middleName.",
		);
	});

	test("inside an array, with the undefined key visible in the call log", () => {
		const message = failureOf(() => {
			expectlyAny({ users: [{ id: 2, name: "Bob" }] }).toEqualPartially(
				{ users: [{ id: 2, deletedAt: undefined }] },
				{ requireExplicitUndefinedKeyPresence: true },
			);
		});

		expect(message).toContain("Why the match fails:");
		expect(message).toContain("missing in actual value: $.users[0].deletedAt.");
		expect(message).toContain('{"id":2,"deletedAt":undefined}');
		expect(message).toContain("Received array at $.users (1 item):");
		expect(message).toContain('"name": "Bob"');
	});
});

test.describe("toEqualPartially - length and duplicate failures (#104)", () => {
	test("exactLength leads with the length and shows the received array", () => {
		const message = failureOf(() => {
			expectlyAny([{ id: 1 }, { id: 2 }, { id: 3 }]).toEqualPartially([{ id: 1 }, { id: 2 }], {
				arrayMode: "exactLength",
			});
		});

		expect(message).toContain("Why the match fails:\n  - Array length mismatch at $: expected 2, received 3.");
		expect(message).toContain("Received array at $ (3 items):");
		expect(message).toContain('{"id": 3}');
		expect(message).not.toContain("Received partial");
	});

	test("exactOrder with a longer received array does the same", () => {
		const message = failureOf(() => {
			expectlyAny([1, 2, 3]).toEqualPartially([1, 2], { arrayMode: "exactOrder" });
		});

		expect(message).toContain("Array length mismatch at $: expected 2, received 3.");
		expect(message).toContain("Received array at $ (3 items):");
	});

	test("a nested array names its own path", () => {
		const message = failureOf(() => {
			expectlyAny({ rows: [{ cells: [1, 2, 3] }] }).toEqualPartially(
				{ rows: [{ cells: [1, 2] }] },
				{ arrayMode: "exactLength" },
			);
		});

		expect(message).toContain("Array length mismatch at $.rows[0].cells: expected 2, received 3.");
		expect(message).toContain("Received array at $.rows[0].cells (3 items):");
	});

	test("an item expected more often than it was received says which item is already used", () => {
		const message = failureOf(() => {
			expectlyAny([{ id: 1 }]).toEqualPartially([{ id: 1 }, { id: 1 }]);
		});

		expect(message).toContain(
			"No unmatched received item is left for expected index 1 at $[1]: it matches actual[0] (matched by expected[0]), " +
				"and each received item can match only one expected item.",
		);
		expect(message).toContain("Received array at $ (1 item):");
		expect(message).not.toContain("Received partial");
	});

	test("the same reason is given next to a closest candidate", () => {
		const message = failureOf(() => {
			expectlyAny([
				{ id: 1, name: "A" },
				{ id: 2, name: "A" },
			]).toEqualPartially([
				{ id: 1, name: "A" },
				{ id: 1, name: "A" },
			]);
		});

		expect(message).toMatch(/Closest actual\[1\] \(50% match\)/);
		expect(message).toContain("expected[1] does match actual[0], but expected[0] already uses that item");
		expect(message).toContain(
			"root array expected[1] has no unmatched received item left; it matches actual[0], which expected[0] already uses.",
		);
	});
});

test.describe("toEqualPartially - sparse expected arrays (#105)", () => {
	test("a hole is an expected undefined", () => {
		expectlyAny([1, undefined, 3]).toEqualPartially(withHole([1, 2, 3], 1));
		expectlyAny([1, undefined, 3]).toEqualPartially(withHole([1, 2, 3], 1), { arrayMode: "exactOrder" });
		expectlyAny([{ id: 1 }, undefined]).toEqualPartially(withHole([{ id: 1 }, { id: 2 }], 1), {
			arrayMode: "exactLength",
		});
	});

	test("a hole does not match a value", () => {
		expectlyAny([1, 2, 3]).not.toEqualPartially(withHole([1, 2, 3], 1));

		const message = failureOf(() => {
			expectlyAny([1, 2, 3]).toEqualPartially(withHole([1, 2, 3], 1), { arrayMode: "exactOrder" });
		});
		expect(message).toContain("First failing path: $[1]");
	});
});

test.describe("toEqualPartially - paths in failure messages (#106)", () => {
	test("out-of-order modes say that indexes are positions in the expected value", () => {
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially([{ id: 2, name: "Bobby" }]);
		});

		expect(message).toContain(
			"First failing path: $[0].name\n  (array indexes in this path are positions in the expected value, not in the received array)",
		);
		expect(message).toMatch(/Closest actual\[1\]/);
	});

	test("exactOrder needs no such note: both indexes are the same", () => {
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially([{ id: 2 }, { id: 2 }, { id: 3 }], { arrayMode: "exactOrder" });
		});

		expect(message).toContain("First failing path: $[0].id");
		expect(message).not.toContain("positions in the expected value");
	});

	test("keys that are not identifiers are quoted", () => {
		const message = failureOf(() => {
			expectlyAny({ "a.b": [{ x: 1 }], "first name": { "x-y": 1 } }).toEqualPartially({ "a.b": [{ x: 2 }] });
		});

		expect(message).toContain('First failing path: $["a.b"][0]');
		expect(message).toContain('Failing array: $["a.b"] (ArrayMatchMode: subset)');
		expect(message).toContain('"a.b" expected[0] did not fully match');
		expect(message).not.toContain("$.a.b");
	});

	test("a nested array under a quoted key keeps its route", () => {
		const message = failureOf(() => {
			expectlyAny({ "user.list": [{ id: 1, tags: ["a"] }] }).toEqualPartially({
				"user.list": [{ id: 1, tags: ["b"] }],
			});
		});

		expect(message).toContain('First failing path: $["user.list"][0].tags[0]');
		expect(message).toContain("tags expected[0] did not fully match");
	});
});

test.describe("toEqualPartially - every unmatched array item is explained (#107)", () => {
	test("the next unmatched items get their own closest candidate", () => {
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially([{ id: 2, name: "Bobby" }, { id: 3, name: "Caro" }, { id: 9 }]);
		});

		expect(message).toMatch(/Closest actual\[1\] \(50% match\)/);
		expect(message).toContain('"name": "Bob"');
		expect(message).toMatch(/Also unmatched: \$\[1\]\n\s+Closest actual\[2\] \(50% match\)/);
		expect(message).toContain('"name": "Carol"');
		expect(message).toMatch(/Also unmatched: \$\[2\]\n\s+No close match found\./);
	});

	test("the number of extra diffs is capped", () => {
		const expected = Array.from({ length: 8 }, (_, index) => ({ id: 1, name: `Wrong ${index}` }));
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially(expected);
		});

		expect(message.match(/Also unmatched: /g)).toHaveLength(3);
		expect(message).toContain("… 4 more expected items of $ have no match; see the call log.");
		expect(message).toContain("root array expected[7] did not fully match");
	});

	test("a long call log is cut off", () => {
		const expected = Array.from({ length: 30 }, (_, index) => ({ id: 100 + index }));
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially(expected);
		});

		expect(message).toContain("root array expected[19] did not fully match");
		expect(message).not.toContain("root array expected[20] did not fully match");
		expect(message).toContain("… 10 more entries not shown");
	});
});

test.describe("toEqualPartially - exactOrder names the other position (#108)", () => {
	test("an item found at another index is reported", () => {
		const message = failureOf(() => {
			expectlyAny([{ id: 1 }, { id: 2 }, { id: 3 }]).toEqualPartially([{ id: 2 }, { id: 1 }, { id: 3 }], {
				arrayMode: "exactOrder",
			});
		});

		expect(message).toContain("expected[0] matches actual[1]: the item is there, but at a different position");
		expect(message).toContain(
			"root array expected[0] did not fully match; closest candidate was actual[0]. It matches actual[1], at a different position.",
		);
		expect(message).toContain("expected[1] matches actual[0]: the item is there, but at a different position");
	});

	test("an item that is nowhere in the array gets no such note", () => {
		const message = failureOf(() => {
			expectlyAny([{ id: 1 }, { id: 2 }]).toEqualPartially([{ id: 1 }, { id: 9 }], { arrayMode: "exactOrder" });
		});

		expect(message).toContain("First failing path: $[1].id");
		expect(message).not.toContain("different position");
	});
});

test.describe("toEqualPartially - missing keys (#109)", () => {
	test("a missing key is named, next to the diff that shows undefined", () => {
		const message = failureOf(() => {
			expectlyAny({ name: "Alice", address: {} }).toEqualPartially({
				name: "Alice",
				phone: "06",
				address: { city: "Utrecht" },
			});
		});

		expect(message).toContain('+   "phone": undefined,');
		expect(message).toContain("Keys missing in received: $.phone, $.address.city");
	});

	test("a key that is present with the value undefined is not listed", () => {
		const message = failureOf(() => {
			expectlyAny({ name: "Alice", phone: undefined }).toEqualPartially({ name: "Alice", phone: "06" });
		});

		expect(message).not.toContain("Keys missing in received");
	});

	test("inside an array the key is missing in the closest received item", () => {
		const message = failureOf(() => {
			expectlyAny(users).toEqualPartially([{ id: 2, phone: "06" }]);
		});

		expect(message).toContain(
			"Keys missing in received: $[0].phone\n  (for an array item: missing in its closest received item)",
		);
	});

	test("a long list of missing keys is cut off", () => {
		const expected = Object.fromEntries(Array.from({ length: 14 }, (_, index) => [`key${index}`, index]));
		const message = failureOf(() => {
			expectlyAny({}).toEqualPartially(expected);
		});

		expect(message).toContain("$.key9 and 4 more");
		expect(message).not.toContain("$.key10");
	});

	test("a passing assertion and a candidate that is not chosen leave no trace", () => {
		// actual[0] lacks "role"; it is tested as a candidate and dropped. Only the real mismatch is reported.
		const message = failureOf(() => {
			expectlyAny({
				list: [{ id: 1 }, { id: 1, role: "admin" }],
				name: "x",
			}).toEqualPartially({ list: [{ id: 1, role: "admin" }], name: "y" });
		});

		expect(message).not.toContain("Keys missing in received");
	});
});

test.describe("toEqualPartially - hints for common slips (#110)", () => {
	test("a Promise: forgot to await", () => {
		const message = failureOf(() => {
			expectlyAny(Promise.resolve({ id: 1 })).toEqualPartially({ id: 1 });
		});

		expect(message).toContain("Hint: the received value is a Promise. Did you forget to await it?");
	});

	test("a JSON string where an object is expected", () => {
		const message = failureOf(() => {
			expectlyAny('{"id":1}').toEqualPartially({ id: 1 });
		});

		expect(message).toContain("Hint: the received value is a string that holds JSON");
		expect(failureOf(() => expectlyAny(' [{"id":1}] ').toEqualPartially([{ id: 1 }]))).toContain("holds JSON");
	});

	test("a response object instead of its body", () => {
		class FakeResponse {
			json(): Promise<unknown> {
				return Promise.resolve({ id: 1 });
			}
			text(): Promise<string> {
				return Promise.resolve('{"id":1}');
			}
		}

		expect(failureOf(() => expectlyAny(new FakeResponse()).toEqualPartially({ id: 1 }))).toContain(
			"Hint: the received value looks like a response object.",
		);
		expect(failureOf(() => expectlyAny(new Response("{}")).toEqualPartially({ id: 1 }))).toContain(
			"looks like a response object",
		);
	});

	test("no hint for an ordinary failure", () => {
		expect(failureOf(() => expectlyAny({ id: 2 }).toEqualPartially({ id: 1 }))).not.toContain("Hint:");
		expect(failureOf(() => expectlyAny("plain text").toEqualPartially({ id: 1 }))).not.toContain("Hint:");
		expect(failureOf(() => expectlyAny("{not json}").toEqualPartially({ id: 1 }))).not.toContain("Hint:");
		// A string is expected, so a JSON string is not a slip.
		expect(failureOf(() => expectlyAny('{"id":1}').toEqualPartially('{"id":2}'))).not.toContain("Hint:");
	});

	test("looking for a response object runs no getter", () => {
		const received = {
			id: 2,
			get json(): never {
				throw new Error("json getter was read");
			},
			get text(): never {
				throw new Error("text getter was read");
			},
		};

		expect(failureOf(() => expectlyAny(received).toEqualPartially({ id: 1 }))).not.toContain("getter was read");
	});
});

test.describe("toEqualPartially - .not failure shows what matched (#111)", () => {
	test("the matching part and the matched array items are shown, not the whole value", () => {
		const message = failureOf(() => {
			expectlyAny({ meta: { page: 1 }, users }).not.toEqualPartially({ users: [{ role: "user" }, { role: "admin" }] });
		});

		expect(message).toContain("Expected value to not partially match:");
		expect(message).toContain('Received (the part that matches):\n{"users": [{"role": "user"}, {"role": "admin"}]}');
		expect(message).toContain("Matched array items:");
		expect(message).toContain("$.users expected[0] matched actual[1] (id: 2)");
		expect(message).toContain("$.users expected[1] matched actual[0] (id: 1)");
		expect(message).not.toContain("alice@example.com");
		expect(message).not.toContain('"meta"');
	});

	test("an asymmetric matcher is shown with the value it matched", () => {
		const message = failureOf(() => {
			expectlyAny({ id: 7, name: "x" }).not.toEqualPartially({ id: expect.any(Number) });
		});

		expect(message).toContain('{"id": Any<Number>}');
		expect(message).toContain('Received (the part that matches):\n{"id": 7}');
		expect(message).not.toContain("Matched array items:");
	});

	test("many matched items are cut off", () => {
		const values = Array.from({ length: 15 }, (_, index) => index);
		const message = failureOf(() => {
			expectlyAny(values).not.toEqualPartially(values);
		});

		expect(message).toContain("$ expected[9] matched actual[9] (9)");
		expect(message).not.toContain("$ expected[10] matched");
		expect(message).toContain("… 5 more");
	});
});

test.describe("toEqualPartially - getters outside the expected structure (#113)", () => {
	test("a getter that is not expected is not read", () => {
		let reads = 0;
		const received = {
			a: 1,
			nested: {
				b: 2,
				get expensive(): number {
					reads++;
					return 1;
				},
			},
			get boom(): never {
				throw new Error("boom");
			},
		};

		expectlyAny(received).toEqualPartially({ a: 1, nested: { b: 2 } });
		expectlyAny([received]).toEqualPartially([{ a: 1 }]);
		expectlyAny(received).not.toEqualPartially({ a: 2 });
		expect(reads).toBe(0);
	});

	test("a getter that is expected is read", () => {
		const received = {
			get total(): number {
				return 3;
			},
		};

		expectlyAny(received).toEqualPartially({ total: 3 });
		expectlyAny(received).not.toEqualPartially({ total: 4 });
	});

	test("circular values are still rejected", () => {
		const circular: Record<string, unknown> = { a: 1 };
		circular.self = circular;

		expect(() => expectlyAny(circular).toEqualPartially({ a: 1 })).toThrow(/circular/);
		expect(() => expectlyAny({ a: 1 }).toEqualPartially(circular)).toThrow(/circular/);
	});
});
