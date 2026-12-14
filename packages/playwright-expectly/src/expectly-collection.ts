import { withMatcherState } from "@cerios/playwright-expectly-core";
import type { Expect, ExpectMatcherState } from "@playwright/test";
import { expect as baseExpect } from "@playwright/test";

import { assertReceivedType } from "./matchers/common-utils";
import { isEqual } from "./matchers/equality";
import type { ExpectlyMatcherResult } from "./matchers/matcher-result";

function containsEqual(values: readonly unknown[], expected: unknown): boolean {
	return values.some((value) => isEqual(value, expected));
}

/**
 * Pairs received and expected members one-to-one (a maximum bipartite matching), so duplicates must appear as often
 * and overlapping asymmetric matchers such as `[expect.any(Number), 1]` are paired the way that satisfies both.
 * Returns the expected members left without a partner (`missing`) and the received members left over (`extra`).
 */
function matchMembers(
	received: readonly unknown[],
	expected: readonly unknown[],
): { missing: unknown[]; extra: unknown[] } {
	const candidates = expected.map((member) =>
		received.flatMap((value, index) => (isEqual(value, member) ? [index] : [])),
	);
	/** For each received index, the index of the expected member it is paired with, or -1. */
	const pairedWith = Array.from({ length: received.length }, () => -1);

	const assign = (expectedIndex: number, visited: Set<number>): boolean => {
		for (const receivedIndex of candidates[expectedIndex]) {
			if (visited.has(receivedIndex)) continue;
			visited.add(receivedIndex);
			// Take a free member, or move its current partner to another of that partner's candidates.
			if (pairedWith[receivedIndex] === -1 || assign(pairedWith[receivedIndex], visited)) {
				pairedWith[receivedIndex] = expectedIndex;
				return true;
			}
		}
		return false;
	};

	const missing = expected.filter((_, index) => !assign(index, new Set()));
	const extra = received.filter((_, index) => pairedWith[index] === -1);
	return { missing, extra };
}

function assertObject(assertionName: string, received: unknown): asserts received is Record<PropertyKey, unknown> {
	if (typeof received !== "object" || received === null || Array.isArray(received)) {
		throw new TypeError(
			`${assertionName}: received value must be an object, got: ${received === null ? "null" : Array.isArray(received) ? "array" : typeof received}`,
		);
	}
}

function assertArgumentArray(assertionName: string, label: string, value: unknown): asserts value is unknown[] {
	if (!Array.isArray(value)) throw new TypeError(`${assertionName}: ${label} must be an array`);
}

function assertPredicate(
	assertionName: string,
	predicate: unknown,
): asserts predicate is (value: unknown, index: number) => unknown {
	if (typeof predicate !== "function") throw new TypeError(`${assertionName}: predicate must be a function`);
}

function result(
	state: ExpectMatcherState,
	assertionName: string,
	pass: boolean,
	expectation: string,
	details: () => string,
	expected?: unknown,
	actual?: unknown,
): ExpectlyMatcherResult {
	const message = (): string => {
		const hint = state.utils.matcherHint(assertionName, undefined, undefined, { isNot: state.isNot });
		return `${hint}\n\nExpected value to ${state.isNot ? "not " : ""}${expectation}\n${details()}`;
	};
	return { message, pass, name: assertionName, expected, actual };
}

/** Own enumerable string and symbol keys. */
function ownKeys(value: Record<PropertyKey, unknown>): PropertyKey[] {
	return Reflect.ownKeys(value).filter((key) => Object.prototype.propertyIsEnumerable.call(value, key));
}

/** Values of the own enumerable string and symbol keys. */
function ownValues(value: Record<PropertyKey, unknown>): unknown[] {
	return ownKeys(value).map((key) => value[key]);
}

/** An empty list would make an "any of" matcher fail always, so its `.not` would pass vacuously. */
function assertNonEmpty(assertionName: string, label: string, value: readonly unknown[]): void {
	if (value.length === 0) throw new TypeError(`${assertionName}: ${label} must not be empty`);
}

function assertEntryPairs(assertionName: string, entries: readonly unknown[]): void {
	if (entries.some((entry) => !Array.isArray(entry) || entry.length !== 2)) {
		throw new TypeError(`${assertionName}: every entry must be a [key, value] pair`);
	}
}

function hasEntry(received: Record<PropertyKey, unknown>, entry: unknown): boolean {
	if (!Array.isArray(entry) || entry.length !== 2) return false;
	const [key, value] = entry as [PropertyKey, unknown];
	return Object.prototype.hasOwnProperty.call(received, key) && isEqual(received[key], value);
}

/**
 * Array and object content matchers: members (order-insensitive), predicates, keys and entries.
 * Values are compared with `toEqual` semantics, so asymmetric matchers work as members and values.
 */
export const expectlyCollectionMatchers = withMatcherState({
	toSatisfyAll(received: unknown[], predicate: (value: unknown, index: number) => unknown) {
		const assertionName = "toSatisfyAll";
		assertReceivedType(assertionName, received, "array");
		assertPredicate(assertionName, predicate);
		// Array.from visits holes as undefined, as toSatisfyAny (findIndex) does; flatMap would skip them.
		const failing = Array.from(received).flatMap((value, index) => (predicate(value, index) ? [] : [index]));
		return result(
			this,
			assertionName,
			failing.length === 0,
			"have every element satisfy the predicate",
			() =>
				failing.length > 0
					? `Failing indexes: ${failing.join(", ")}\nFailing values: ${this.utils.printReceived(failing.map((i) => received[i]))}`
					: `Received: ${this.utils.printReceived(received)}`,
			undefined,
			received,
		);
	},
	toSatisfyAny(received: unknown[], predicate: (value: unknown, index: number) => unknown) {
		const assertionName = "toSatisfyAny";
		assertReceivedType(assertionName, received, "array");
		assertPredicate(assertionName, predicate);
		const index = received.findIndex((value, i) => Boolean(predicate(value, i)));
		return result(
			this,
			assertionName,
			index !== -1,
			"have at least one element satisfy the predicate",
			() =>
				index !== -1
					? `Satisfied at index ${index}: ${this.utils.printReceived(received[index])}`
					: `Received: ${this.utils.printReceived(received)}`,
			undefined,
			received,
		);
	},
	toIncludeSameMembers(received: unknown[], expected: unknown[]) {
		const assertionName = "toIncludeSameMembers";
		assertReceivedType(assertionName, received, "array");
		assertArgumentArray(assertionName, "expected", expected);
		const { missing, extra } = matchMembers(received, expected);
		return result(
			this,
			assertionName,
			missing.length === 0 && extra.length === 0,
			"have the same members in any order",
			() =>
				`Expected: ${this.utils.printExpected(expected)}\nReceived: ${this.utils.printReceived(received)}` +
				(missing.length > 0 ? `\nMissing: ${this.utils.printExpected(missing)}` : "") +
				(extra.length > 0 ? `\nUnexpected: ${this.utils.printReceived(extra)}` : ""),
			expected,
			received,
		);
	},
	toIncludeAllMembers(received: unknown[], expected: unknown[]) {
		const assertionName = "toIncludeAllMembers";
		assertReceivedType(assertionName, received, "array");
		assertArgumentArray(assertionName, "expected", expected);
		const { missing } = matchMembers(received, expected);
		return result(
			this,
			assertionName,
			missing.length === 0,
			"include all of these members",
			() =>
				`Expected: ${this.utils.printExpected(expected)}\nReceived: ${this.utils.printReceived(received)}` +
				(missing.length > 0 ? `\nMissing: ${this.utils.printExpected(missing)}` : ""),
			expected,
			received,
		);
	},
	toIncludeAnyMembers(received: unknown[], expected: unknown[]) {
		const assertionName = "toIncludeAnyMembers";
		assertReceivedType(assertionName, received, "array");
		assertArgumentArray(assertionName, "expected", expected);
		assertNonEmpty(assertionName, "expected", expected);
		const found = expected.filter((member) => containsEqual(received, member));
		return result(
			this,
			assertionName,
			found.length > 0,
			"include at least one of these members",
			() =>
				`Expected any of: ${this.utils.printExpected(expected)}\nReceived: ${this.utils.printReceived(received)}` +
				(found.length > 0 ? `\nFound: ${this.utils.printReceived(found)}` : ""),
			expected,
			received,
		);
	},
	toContainKey(received: object, key: PropertyKey) {
		const assertionName = "toContainKey";
		assertObject(assertionName, received);
		return result(
			this,
			assertionName,
			Object.prototype.hasOwnProperty.call(received, key),
			`have own key ${this.utils.printExpected(key)}`,
			() => `Received keys: ${this.utils.printReceived(ownKeys(received))}`,
			key,
			received,
		);
	},
	toContainKeys(received: object, keys: PropertyKey[]) {
		const assertionName = "toContainKeys";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "keys", keys);
		const missing = keys.filter((key) => !Object.prototype.hasOwnProperty.call(received, key));
		return result(
			this,
			assertionName,
			missing.length === 0,
			`have all own keys ${this.utils.printExpected(keys)}`,
			() =>
				(missing.length > 0 ? `Missing keys: ${this.utils.printExpected(missing)}\n` : "") +
				`Received keys: ${this.utils.printReceived(ownKeys(received))}`,
			keys,
			received,
		);
	},
	toContainAllKeys(received: object, keys: PropertyKey[]) {
		const assertionName = "toContainAllKeys";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "keys", keys);
		const actualKeys = ownKeys(received);
		// Object keys are strings or symbols, so the number 1 names the key "1" (as in toContainKey).
		const asKey = (key: PropertyKey): string | symbol => (typeof key === "symbol" ? key : String(key));
		const expectedKeys = keys.map(asKey);
		const missing = keys.filter((key) => !actualKeys.includes(asKey(key)));
		const extra = actualKeys.filter((key) => !expectedKeys.includes(asKey(key)));
		return result(
			this,
			assertionName,
			missing.length === 0 && extra.length === 0,
			`have exactly the keys ${this.utils.printExpected(keys)}`,
			() =>
				(missing.length > 0 ? `Missing keys: ${this.utils.printExpected(missing)}\n` : "") +
				(extra.length > 0 ? `Unexpected keys: ${this.utils.printReceived(extra)}\n` : "") +
				`Received keys: ${this.utils.printReceived(actualKeys)}`,
			keys,
			received,
		);
	},
	toContainAnyKeys(received: object, keys: PropertyKey[]) {
		const assertionName = "toContainAnyKeys";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "keys", keys);
		assertNonEmpty(assertionName, "keys", keys);
		const found = keys.filter((key) => Object.prototype.hasOwnProperty.call(received, key));
		return result(
			this,
			assertionName,
			found.length > 0,
			`have at least one of the own keys ${this.utils.printExpected(keys)}`,
			() =>
				(found.length > 0 ? `Found keys: ${this.utils.printReceived(found)}\n` : "") +
				`Received keys: ${this.utils.printReceived(ownKeys(received))}`,
			keys,
			received,
		);
	},
	toContainValue(received: object, value: unknown) {
		const assertionName = "toContainValue";
		assertObject(assertionName, received);
		const values = ownValues(received);
		return result(
			this,
			assertionName,
			containsEqual(values, value),
			`have value ${this.utils.printExpected(value)}`,
			() => `Received values: ${this.utils.printReceived(values)}`,
			value,
			received,
		);
	},
	toContainValues(received: object, values: unknown[]) {
		const assertionName = "toContainValues";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "values", values);
		const actualValues = ownValues(received);
		const missing = values.filter((value) => !containsEqual(actualValues, value));
		return result(
			this,
			assertionName,
			missing.length === 0,
			`have all values ${this.utils.printExpected(values)}`,
			() =>
				(missing.length > 0 ? `Missing values: ${this.utils.printExpected(missing)}\n` : "") +
				`Received values: ${this.utils.printReceived(actualValues)}`,
			values,
			received,
		);
	},
	toContainAllValues(received: object, values: unknown[]) {
		const assertionName = "toContainAllValues";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "values", values);
		const actualValues = ownValues(received);
		const { missing, extra } = matchMembers(actualValues, values);
		return result(
			this,
			assertionName,
			missing.length === 0 && extra.length === 0,
			`have exactly the values ${this.utils.printExpected(values)} in any order`,
			() =>
				(missing.length > 0 ? `Missing values: ${this.utils.printExpected(missing)}\n` : "") +
				(extra.length > 0 ? `Unexpected values: ${this.utils.printReceived(extra)}\n` : "") +
				`Received values: ${this.utils.printReceived(actualValues)}`,
			values,
			received,
		);
	},
	toContainAnyValues(received: object, values: unknown[]) {
		const assertionName = "toContainAnyValues";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "values", values);
		assertNonEmpty(assertionName, "values", values);
		const actualValues = ownValues(received);
		const found = values.filter((value) => containsEqual(actualValues, value));
		return result(
			this,
			assertionName,
			found.length > 0,
			`have at least one of the values ${this.utils.printExpected(values)}`,
			() =>
				(found.length > 0 ? `Found values: ${this.utils.printReceived(found)}\n` : "") +
				`Received values: ${this.utils.printReceived(actualValues)}`,
			values,
			received,
		);
	},
	toContainEntry(received: object, entry: [PropertyKey, unknown]) {
		const assertionName = "toContainEntry";
		assertObject(assertionName, received);
		if (!Array.isArray(entry) || entry.length !== 2) {
			throw new TypeError(`${assertionName}: entry must be a [key, value] pair`);
		}
		const [key, value] = entry;
		const has = Object.prototype.hasOwnProperty.call(received, key);
		return result(
			this,
			assertionName,
			has && isEqual(received[key], value),
			`have entry ${this.utils.printExpected(key)}: ${this.utils.printExpected(value)}`,
			() =>
				has
					? `Received value: ${this.utils.printReceived(received[key])}`
					: `Received keys: ${this.utils.printReceived(ownKeys(received))}`,
			entry,
			received,
		);
	},
	toContainEntries(received: object, entries: [PropertyKey, unknown][]) {
		const assertionName = "toContainEntries";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "entries", entries);
		assertEntryPairs(assertionName, entries);
		const mismatched = entries.filter(
			([key, value]) => !Object.prototype.hasOwnProperty.call(received, key) || !isEqual(received[key], value),
		);
		return result(
			this,
			assertionName,
			mismatched.length === 0,
			`have all entries ${this.utils.printExpected(entries)}`,
			() =>
				(mismatched.length > 0 ? `Missing or different: ${this.utils.printExpected(mismatched)}\n` : "") +
				`Received: ${this.utils.printReceived(received)}`,
			entries,
			received,
		);
	},
	toContainAnyEntries(received: object, entries: [PropertyKey, unknown][]) {
		const assertionName = "toContainAnyEntries";
		assertObject(assertionName, received);
		assertArgumentArray(assertionName, "entries", entries);
		assertNonEmpty(assertionName, "entries", entries);
		assertEntryPairs(assertionName, entries);
		const found = entries.filter((entry) => hasEntry(received, entry));
		return result(
			this,
			assertionName,
			found.length > 0,
			`have at least one of the entries ${this.utils.printExpected(entries)}`,
			() =>
				(found.length > 0 ? `Found entries: ${this.utils.printReceived(found)}\n` : "") +
				`Received: ${this.utils.printReceived(received)}`,
			entries,
			received,
		);
	},
	toBeEmptyObject(received: unknown) {
		const assertionName = "toBeEmptyObject";
		const isObject = typeof received === "object" && received !== null && !Array.isArray(received);
		// A Map or Set keeps its entries outside own keys, so count those too.
		const entries = received instanceof Map || received instanceof Set ? [...received.keys()] : [];
		const keys = isObject ? [...ownKeys(received as Record<PropertyKey, unknown>), ...entries] : [];
		return result(
			this,
			assertionName,
			isObject && keys.length === 0,
			"be an empty object",
			() =>
				isObject
					? `Received keys: ${this.utils.printReceived(keys)}`
					: `Received: ${this.utils.printReceived(received)} (not an object)`,
			undefined,
			received,
		);
	},
});

export const expectlyCollection: Expect<typeof expectlyCollectionMatchers> =
	baseExpect.extend(expectlyCollectionMatchers);
