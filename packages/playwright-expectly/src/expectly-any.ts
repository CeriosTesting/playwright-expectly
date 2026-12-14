import { withMatcherState } from "@cerios/playwright-expectly-core";
import type { MatcherReturnType } from "@cerios/playwright-expectly-core";
import { expect as baseExpect } from "@playwright/test";
import type { Expect } from "@playwright/test";
import type { ExpectMatcherState } from "@playwright/test";

import { isPromiseLike } from "./matchers/common-utils";
import { isEqual, isStrictEqual } from "./matchers/equality";
import type { PartialMatchOptions } from "./types/matcher-types";

const MAX_RECEIVED_ARRAY_LINES = 100;
const MAX_RECEIVED_ARRAY_ITEMS = 25;
const MAX_RECEIVED_OBJECT_KEYS = 25;
const MAX_RECEIVED_PREVIEW_DEPTH = 3;
const MAX_RECEIVED_STRING_LENGTH = 500;
/** exactOrder: for how many unmatched items per array another position is looked up. */
const MAX_ORDER_LOOKUPS = 5;
/** How many unmatched array items, besides the first, get their own closest-candidate diff. */
const MAX_EXTRA_UNMATCHED_DIFFS = 3;
/** How many paths a list in a failure message names before it is cut off. */
const MAX_LISTED_PATHS = 10;
/** Keys of one expected array item that are looked up in the received array to narrow its candidates. */
const MAX_INDEXED_KEYS = 4;
const MAX_CALL_LOG_ENTRIES = 20;
/** Constraint failures (length, duplicates) show the received arrays that cause them. */
const MAX_CONSTRAINT_ARRAYS = 2;
const MAX_CONSTRAINT_ARRAY_LINES = 40;
/** Longer strings are not parsed just to offer the "this is a JSON string" hint. */
const MAX_JSON_HINT_LENGTH = 100_000;

/**
 * Expectly Custom matchers for any type validations.
 */
export const expectlyAnyMatchers = withMatcherState({
	toBeAnyOf(this: ExpectMatcherState, received: unknown, ...possibilities: unknown[]): MatcherReturnType {
		const assertionName = "toBeAnyOf";
		const pass = possibilities.some((possibility) => {
			const possibilityIsStructured = isStructuredValue(possibility);
			const receivedIsStructured = isStructuredValue(received);

			if (possibilityIsStructured || receivedIsStructured) {
				return isStrictEqual(received, possibility);
			}

			return Object.is(received, possibility);
		});

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, undefined, {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to not be any of the provided possibilities\n\n` +
					`Received: ${this.utils.printReceived(received)}\n` +
					`Possibilities: ${this.utils.printExpected(possibilities)}`
				);
			}

			if (!pass && !this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to be one of the provided possibilities\n\n` +
					`Received: ${this.utils.printReceived(received)}\n` +
					`Possibilities: ${this.utils.printExpected(possibilities)}`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			expected: possibilities,
			actual: received,
		};
	},
	toBeNullish(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeNullish";
		const pass = received === null || received === undefined;

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to not be nullish (null or undefined)\n\n` +
					`Received: ${this.utils.printReceived(received)}`
				);
			}

			if (!pass && !this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to be nullish (null or undefined)\n\n` +
					`Received: ${this.utils.printReceived(received)}`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeInteger(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeInteger";
		const pass = Number.isInteger(received) || typeof received === "bigint";

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return `${hint}\n\nExpected value to not be an integer\n\nReceived: ${this.utils.printReceived(received)}`;
			}

			if (!pass && !this.isNot) {
				const receivedType = typeof received;
				return (
					hint +
					"\n\n" +
					`Expected value to be an integer\n\n` +
					`Received: ${this.utils.printReceived(received)} (${receivedType})`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeFloat(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeFloat";
		const pass =
			typeof received === "number" &&
			!Number.isNaN(received) &&
			!Number.isInteger(received) &&
			Number.isFinite(received);

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to not be a float (number with decimal places)\n\n` +
					`Received: ${this.utils.printReceived(received)}`
				);
			}

			if (!pass && !this.isNot) {
				const receivedType = typeof received;
				let reason = "";
				if (receivedType !== "number") {
					reason = ` (type is ${receivedType})`;
				} else if (Number.isNaN(received)) {
					reason = " (value is NaN)";
				} else if (!Number.isFinite(received)) {
					reason = ` (value is ${(received as number) > 0 ? "" : "-"}Infinity)`;
				} else if (Number.isInteger(received)) {
					reason = " (value is an integer)";
				}
				return (
					hint +
					"\n\n" +
					`Expected value to be a float (number with decimal places)\n\n` +
					`Received: ${this.utils.printReceived(received)}${reason}`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBePrimitive(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBePrimitive";
		const receivedType = received === null ? "null" : typeof received;
		const pass =
			received === null ||
			receivedType === "undefined" ||
			receivedType === "boolean" ||
			receivedType === "number" ||
			receivedType === "string" ||
			receivedType === "bigint" ||
			receivedType === "symbol";

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to not be a primitive type\n\n` +
					`Received: ${this.utils.printReceived(received)} (${receivedType})`
				);
			}

			if (!pass && !this.isNot) {
				return (
					hint +
					"\n\n" +
					`Expected value to be a primitive type (string, number, boolean, null, undefined, bigint, or symbol)\n\n` +
					`Received: ${this.utils.printReceived(received)} (${receivedType})`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeArray(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeArray";
		const pass = Array.isArray(received);

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return `${hint}\n\nExpected value to not be an array\n\nReceived: ${this.utils.printReceived(received)}`;
			}

			if (!pass && !this.isNot) {
				const receivedType = typeof received;
				return (
					hint +
					"\n\n" +
					`Expected value to be an array\n\n` +
					`Received: ${this.utils.printReceived(received)} (${receivedType})`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeObject(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeObject";
		const pass = typeof received === "object" && received !== null && !Array.isArray(received);

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, "", {
				isNot: this.isNot,
			});

			if (pass && this.isNot) {
				return `${hint}\n\nExpected value to not be an object\n\nReceived: ${this.utils.printReceived(received)}`;
			}

			if (!pass && !this.isNot) {
				const receivedType = typeof received;
				let actualType: string = receivedType;
				if (received === null) {
					actualType = "null";
				} else if (Array.isArray(received)) {
					actualType = "array";
				}
				return (
					hint +
					"\n\n" +
					`Expected value to be an object (plain object, not array or null)\n\n` +
					`Received: ${this.utils.printReceived(received)} (${actualType})`
				);
			}

			return hint;
		};

		return {
			message,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toEqualPartially(
		this: ExpectMatcherState,
		actual: unknown,
		expected: unknown,
		options?: PartialMatchOptions,
	): MatcherReturnType {
		const assertionName = "toEqualPartially";
		const { validatedOptions, optionsValidationError } = getValidatedPartialMatchOptions(options);
		const extractionState: ExtractionState = {
			allArrayItemsMatchedOneToOne: true,
			allExplicitUndefinedKeysExist: true,
			requireExplicitUndefinedKeyPresence: validatedOptions.requireExplicitUndefinedKeyPresence ?? false,
			arrayMode: validatedOptions.arrayMode ?? "subset",
			arrayMismatchDetails: [],
			arrayReports: [],
			candidateOnly: false,
			missingExplicitUndefinedPaths: [],
			missingKeyPaths: [],
		};

		if (optionsValidationError) {
			return {
				message: (): string => {
					const hint = this.utils.matcherHint(assertionName, undefined, undefined, {
						isNot: this.isNot,
					});
					return `${hint}\n\n${optionsValidationError}`;
				},
				pass: this.isNot,
				name: assertionName,
				expected,
				actual,
			};
		}

		assertAcyclicPartialInput(actual, false);
		assertAcyclicPartialInput(expected, true);

		// Extract only the expected fields from actual for comparison
		const actualSubset = extractMatchingStructure(actual, expected, extractionState, "$");
		const comparison = compareExtractedSubset(this.utils, actualSubset, expected);
		const finalComparison = applyExtractionStateConstraints(comparison, extractionState);

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, undefined, {
				isNot: this.isNot,
			});

			if (finalComparison.pass && this.isNot) {
				return buildNegatedMatchMessage(this, hint, expected, actualSubset, extractionState);
			}

			if (!finalComparison.pass && !this.isNot) {
				return buildPartialFailureMessage(
					this,
					hint,
					{ expected, actual, actualSubset },
					extractionState,
					finalComparison.comparisonError,
				);
			}

			return hint;
		};

		return {
			message,
			pass: finalComparison.pass,
			name: assertionName,
			expected,
			actual: actualSubset,
		};
	},
	toSatisfy(this: ExpectMatcherState, received: unknown, predicate: (value: unknown) => unknown): MatcherReturnType {
		const assertionName = "toSatisfy";
		if (typeof predicate !== "function") throw new TypeError(`${assertionName}: predicate must be a function`);
		const result = predicate(received);
		if (isPromiseLike(result)) {
			throw new TypeError(
				`${assertionName}: predicate must return a value synchronously, got a Promise. Await the value first and assert it with a synchronous predicate.`,
			);
		}
		const pass = Boolean(result);
		return {
			message: () =>
				`${this.utils.matcherHint(assertionName, undefined, "predicate", { isNot: this.isNot })}\n\n` +
				`Expected value to ${this.isNot ? "not " : ""}satisfy the predicate${predicate.name ? ` ${predicate.name}` : ""}\n` +
				`Received: ${this.utils.printReceived(received)}`,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeEven(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		return parityResult(this, "toBeEven", received, "even");
	},
	toBeOdd(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		return parityResult(this, "toBeOdd", received, "odd");
	},
	toBeFinite(this: ExpectMatcherState, received: unknown): MatcherReturnType {
		const assertionName = "toBeFinite";
		const pass = typeof received === "number" && Number.isFinite(received);
		return {
			message: () =>
				`${this.utils.matcherHint(assertionName, undefined, "", { isNot: this.isNot })}\n\n` +
				`Expected value to ${this.isNot ? "not " : ""}be a finite number (not NaN or ±Infinity)\n` +
				`Received: ${this.utils.printReceived(received)}`,
			pass,
			name: assertionName,
			actual: received,
		};
	},
	toBeNear(this: ExpectMatcherState, received: unknown, expected: number, options: NearOptions): MatcherReturnType {
		const assertionName = "toBeNear";
		assertFiniteArgument(assertionName, "expected", expected);
		const { allowed, label } = nearAllowance(assertionName, expected, options);
		const isNumber = typeof received === "number" && Number.isFinite(received);
		const difference = isNumber ? Math.abs(received - expected) : undefined;
		// Decimal inputs are binary approximations: 20 - 19.99 is 0.010000000000001563, which must still be
		// within a tolerance of 0.01. Allow the rounding error of the subtraction (a few ULPs of the operands).
		// Integers are exact, so there is no rounding to absorb (above 2^51 the slack would reach 1).
		const exact = isNumber && Number.isInteger(received) && Number.isInteger(expected);
		const slack =
			isNumber && !exact ? 4 * Number.EPSILON * Math.max(Math.abs(received), Math.abs(expected), allowed) : 0;
		const pass = difference !== undefined && difference <= allowed + slack;
		return {
			message: () =>
				`${this.utils.matcherHint(assertionName, undefined, "expected", { isNot: this.isNot })}\n\n` +
				`Expected value to ${this.isNot ? "not " : ""}be within ${label} of ${this.utils.printExpected(expected)}\n` +
				`Received:   ${this.utils.printReceived(received)}${isNumber ? "" : " (not a finite number)"}` +
				(difference === undefined ? "" : `\nDifference: ${formatDifference(difference, allowed)}`) +
				`\nAllowed:    ${label}`,
			pass,
			name: assertionName,
			expected,
			actual: received,
		};
	},
	toBeWithin(this: ExpectMatcherState, received: unknown, min: number, max: number): MatcherReturnType {
		const assertionName = "toBeWithin";
		assertFiniteArgument(assertionName, "min", min);
		assertFiniteArgument(assertionName, "max", max);
		if (min > max) throw new TypeError(`${assertionName}: min (${min}) must not be greater than max (${max})`);
		const isNumber = typeof received === "number" && !Number.isNaN(received);
		const pass = isNumber && received >= min && received <= max;
		return {
			message: () =>
				`${this.utils.matcherHint(assertionName, undefined, "min, max", { isNot: this.isNot })}\n\n` +
				`Expected value to ${this.isNot ? "not " : ""}be within ${this.utils.printExpected(min)} and ${this.utils.printExpected(max)} (inclusive)\n` +
				`Received: ${this.utils.printReceived(received)}${isNumber ? "" : " (not a number)"}`,
			pass,
			name: assertionName,
			expected: { min, max },
			actual: received,
		};
	},
});

/** The allowed deviation of `toBeNear()`: an absolute `tolerance` or a `percent` of `|expected|`. */
export type NearOptions = { tolerance: number; percent?: never } | { percent: number; tolerance?: never };

function assertFiniteArgument(assertionName: string, label: string, value: unknown): asserts value is number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new TypeError(`${assertionName}: ${label} must be a finite number, got: ${String(value)}`);
	}
}

function nearAllowance(
	assertionName: string,
	expected: number,
	options: NearOptions | undefined,
): { allowed: number; label: string } {
	const tolerance = options?.tolerance;
	const percent = options?.percent;
	if ((tolerance === undefined) === (percent === undefined)) {
		throw new TypeError(`${assertionName}: pass exactly one of { tolerance } or { percent }`);
	}
	const amount = (tolerance ?? percent) as number;
	if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
		throw new TypeError(
			`${assertionName}: ${tolerance === undefined ? "percent" : "tolerance"} must be a non-negative finite number, got: ${String(amount)}`,
		);
	}
	if (tolerance !== undefined) return { allowed: tolerance, label: `±${formatNumber(tolerance)}` };
	// Divide first: |expected| * percent can overflow to Infinity for large finite inputs (1e308 * 10).
	const allowed = (Math.abs(expected) / 100) * amount;
	return { allowed, label: `±${formatNumber(amount)}% (±${formatNumber(allowed)})` };
}

/** Rounds away floating-point noise such as `0.30000000000000004` for display. */
function formatNumber(value: number): string {
	return String(Number(value.toPrecision(12)));
}

/** Like `formatNumber`, but never rounds a difference that exceeds `allowed` down to it. */
function formatDifference(difference: number, allowed: number): string {
	const rounded = formatNumber(difference);
	return difference > allowed && Number(rounded) <= allowed ? String(difference) : rounded;
}

/** Integers (numbers or BigInts) that are even or odd; other values never match either. */
function parityResult(
	state: ExpectMatcherState,
	assertionName: string,
	received: unknown,
	parity: "even" | "odd",
): MatcherReturnType {
	let remainder: number | undefined;
	if (typeof received === "bigint") remainder = Number(received % 2n);
	else if (typeof received === "number" && Number.isInteger(received)) remainder = Math.abs(received % 2);
	const pass = remainder !== undefined && (parity === "even" ? remainder === 0 : remainder !== 0);
	return {
		message: () =>
			`${state.utils.matcherHint(assertionName, undefined, "", { isNot: state.isNot })}\n\n` +
			`Expected value to ${state.isNot ? "not " : ""}be an ${parity} integer\n` +
			`Received: ${state.utils.printReceived(received)}`,
		pass,
		name: assertionName,
		actual: received,
	};
}

export const expectlyAny: Expect<typeof expectlyAnyMatchers> = baseExpect.extend(expectlyAnyMatchers);

/**
 * Extracts a subset of the actual value that matches the structure of expected.
 * This allows us to compare only the relevant fields and get a clean diff.
 *
 * For objects: extracts only the properties present in expected
 * For arrays: returns the full array (partial matching is value-based, not index-based)
 * For primitives: returns as-is
 * For asymmetric matchers: returns actual as-is (let Playwright's toEqual handle the matching)
 */
function isPlainObject(value: unknown): value is Record<PropertyKey, unknown> {
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}

	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

/**
 * Objects whose properties can be matched partially: plain objects, class instances, objects with a custom
 * prototype and errors. Built-in value types (Date, RegExp, Map, Set, typed arrays, …) are compared whole.
 */
const WHOLE_VALUE_TYPES = [
	Date,
	RegExp,
	Map,
	Set,
	WeakMap,
	WeakSet,
	Promise,
	ArrayBuffer,
	String,
	Number,
	Boolean,
] as const;

function isPartialObjectTarget(value: unknown): value is Record<PropertyKey, unknown> {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
	if (isPlainObject(value)) return true;
	return !ArrayBuffer.isView(value) && !WHOLE_VALUE_TYPES.some((type) => value instanceof type);
}

/** Own enumerable keys of an expected structure, including symbols. */
function expectedKeys(expected: Record<PropertyKey, unknown>): PropertyKey[] {
	return Reflect.ownKeys(expected).filter((key) => Object.prototype.propertyIsEnumerable.call(expected, key));
}

/**
 * Whether the actual object has the key: as an own property, or inherited from a class prototype (getters).
 * Keys inherited from Object.prototype, such as `toString`, do not count.
 */
function hasPartialKey(actual: Record<PropertyKey, unknown>, key: PropertyKey): boolean {
	for (
		let owner: object | null = actual;
		owner !== null && owner !== Object.prototype;
		owner = Object.getPrototypeOf(owner)
	) {
		if (Object.prototype.hasOwnProperty.call(owner, key)) return true;
	}
	return false;
}

const IDENTIFIER_KEY = /^[A-Za-z_$][\w$]*$/;
/** The last key of a path, with the array indexes that follow it. */
const LAST_PATH_KEY = /(?:\.([A-Za-z_$][\w$]*)|\[("(?:[^"\\]|\\.)*"|Symbol\([^)]*\))\])((?:\[\d+\])*)$/;

/** Keys that are not identifiers are quoted, so `$["a.b"]` cannot be read as key `b` inside `a`. */
function keyPath(path: string, key: PropertyKey): string {
	if (typeof key === "symbol") return `${path}[${String(key)}]`;
	const name = String(key);
	return IDENTIFIER_KEY.test(name) ? `${path}.${name}` : `${path}[${JSON.stringify(name)}]`;
}

function isStructuredValue(value: unknown): boolean {
	return (typeof value === "object" && value !== null) || typeof value === "function";
}

type ExtractionState = {
	allArrayItemsMatchedOneToOne: boolean;
	allExplicitUndefinedKeysExist: boolean;
	requireExplicitUndefinedKeyPresence: boolean;
	arrayMode: ArrayMatchMode;
	arrayMismatchDetails: string[];
	arrayReports: ArrayMatchReport[];
	/**
	 * True while a pair of array items is only tested as a candidate. Such a state is discarded unless the
	 * pair matches, so it skips the diagnostics that only a failure message needs.
	 */
	candidateOnly: boolean;
	/** Paths of keys expected as an explicit `undefined` that the received value does not have. */
	missingExplicitUndefinedPaths: string[];
	/** Paths of other expected keys that the received value does not have. */
	missingKeyPaths: string[];
};

type ArrayMatchMode = "subset" | "exactLength" | "exactOrder";

type ArrayMatchReport = {
	path: string;
	mode: ArrayMatchMode;
	expected: unknown[];
	actual: unknown[];
	matchedPairs: Array<{
		expectedIndex: number;
		actualIndex: number;
		expectedItem: unknown;
		actualItem: unknown;
		extractedActual: unknown;
	}>;
	unmatchedExpectedItems: Array<{
		expectedIndex: number;
		expectedItem: unknown;
		diagnosticActualIndex?: number;
		diagnosticExtractedActual?: unknown;
		diagnosticMatchPercentage?: number;
		nestedMismatchPath?: string;
		/** Received items that match this expected item but are matched by another expected item. */
		takenBy?: Array<{ actualIndex: number; expectedIndex: number }>;
		/** exactOrder: another position at which the received array does hold a matching item. */
		foundAtActualIndex?: number;
	}>;
	/** exactLength and exactOrder: the arrays differ in length. */
	lengthMismatch?: boolean;
};

type UnmatchedExpectedItem = ArrayMatchReport["unmatchedExpectedItems"][number];

function validatePartialMatchOptions(options: PartialMatchOptions | undefined): PartialMatchOptions {
	if (options === undefined) {
		return {};
	}

	if (typeof options !== "object" || options === null || Array.isArray(options)) {
		throw new Error("toEqualPartially: options must be an object.");
	}

	const candidate = options as Record<string, unknown>;
	const allowedKeys = new Set(["requireExplicitUndefinedKeyPresence", "arrayMode"]);

	for (const key of Object.keys(candidate)) {
		if (!allowedKeys.has(key)) {
			throw new Error(
				`toEqualPartially: unknown option "${key}". Allowed options: requireExplicitUndefinedKeyPresence, arrayMode.`,
			);
		}
	}

	if (
		candidate.requireExplicitUndefinedKeyPresence !== undefined &&
		typeof candidate.requireExplicitUndefinedKeyPresence !== "boolean"
	) {
		throw new Error('toEqualPartially: option "requireExplicitUndefinedKeyPresence" must be a boolean when provided.');
	}

	if (
		candidate.arrayMode !== undefined &&
		candidate.arrayMode !== "subset" &&
		candidate.arrayMode !== "exactLength" &&
		candidate.arrayMode !== "exactOrder"
	) {
		throw new Error('toEqualPartially: option "arrayMode" must be one of: subset, exactLength, exactOrder.');
	}

	return options;
}

const UNDEFINED_MARKER = "\u0000undefined\u0000";

/** JSON, except that keys and items with the value `undefined` stay visible: they can be what is expected. */
function formatExpectedValue(value: unknown): string {
	try {
		const json = JSON.stringify(value, (_key, item: unknown) => (item === undefined ? UNDEFINED_MARKER : item));
		return json.split(JSON.stringify(UNDEFINED_MARKER)).join("undefined");
	} catch {
		return String(value);
	}
}

/** Names up to `MAX_LISTED_PATHS` paths and counts the rest. */
function listPaths(paths: readonly string[]): string {
	const shown = paths.slice(0, MAX_LISTED_PATHS).join(", ");
	return paths.length > MAX_LISTED_PATHS ? `${shown} and ${paths.length - MAX_LISTED_PATHS} more` : shown;
}

function explicitUndefinedReason(state: ExtractionState): string | undefined {
	if (state.missingExplicitUndefinedPaths.length === 0) return undefined;
	return (
		`Expected key explicitly set to undefined is missing in actual value: ${listPaths(state.missingExplicitUndefinedPaths)}. ` +
		"In toEqualPartially, explicit undefined requires key presence."
	);
}

function pushArrayMismatchDetail(state: ExtractionState, detail: string): void {
	if (!state.arrayMismatchDetails.includes(detail)) {
		state.arrayMismatchDetails.push(detail);
	}
}

function getValidatedPartialMatchOptions(options: PartialMatchOptions | undefined): {
	validatedOptions: PartialMatchOptions;
	optionsValidationError: string | undefined;
} {
	try {
		return {
			validatedOptions: validatePartialMatchOptions(options),
			optionsValidationError: undefined,
		};
	} catch (error: unknown) {
		return {
			validatedOptions: {},
			optionsValidationError: error instanceof Error ? error.message : String(error),
		};
	}
}

function compareExtractedSubset(
	utils: ExpectMatcherState["utils"],
	actualSubset: unknown,
	expected: unknown,
): { pass: boolean; comparisonError: string } {
	if (isEqual(actualSubset, expected)) {
		return { pass: true, comparisonError: "" };
	}
	// The same diff `toEqual` prints, so failure output reads like a regular assertion.
	return {
		pass: false,
		comparisonError: utils.printDiffOrStringify(expected, actualSubset, "Expected", "Received", true),
	};
}

function applyExtractionStateConstraints(
	comparison: { pass: boolean; comparisonError: string },
	state: ExtractionState,
): { pass: boolean; comparisonError: string } {
	let { pass, comparisonError } = comparison;

	if (pass && !state.allArrayItemsMatchedOneToOne) {
		pass = false;
		comparisonError =
			"Unable to satisfy expected array matches one-to-one: one or more expected array items did not have a unique matching actual item.";
		if (state.arrayMismatchDetails.length > 0) {
			comparisonError += `\n${state.arrayMismatchDetails.join("\n")}`;
		}
	}

	if (!state.allArrayItemsMatchedOneToOne && state.arrayMismatchDetails.length > 0) {
		const diagnosticsText = state.arrayMismatchDetails.join("\n");
		if (!comparisonError.includes(diagnosticsText)) {
			comparisonError = comparisonError ? `${comparisonError}\n${diagnosticsText}` : diagnosticsText;
		}
	}

	if (pass && !state.allExplicitUndefinedKeysExist) {
		pass = false;
		comparisonError =
			explicitUndefinedReason(state) ??
			"Expected key explicitly set to undefined is missing in actual value. In toEqualPartially, explicit undefined requires key presence.";
	}

	return { pass, comparisonError };
}

function createIsolatedExtractionState(state: ExtractionState, candidateOnly = state.candidateOnly): ExtractionState {
	return {
		allArrayItemsMatchedOneToOne: true,
		allExplicitUndefinedKeysExist: true,
		requireExplicitUndefinedKeyPresence: state.requireExplicitUndefinedKeyPresence,
		arrayMode: state.arrayMode,
		arrayMismatchDetails: [],
		arrayReports: [],
		candidateOnly,
		missingExplicitUndefinedPaths: [],
		missingKeyPaths: [],
	};
}

function registerUnmatchedExpectedIndex(
	state: ExtractionState,
	report: ArrayMatchReport,
	path: string,
	index: number,
	expectedItem: unknown,
	diagnosticActualIndex?: number,
	diagnosticExtractedActual?: unknown,
	diagnosticMatchPercentage?: number,
	nestedMismatchPath?: string,
): void {
	state.allArrayItemsMatchedOneToOne = false;
	report.unmatchedExpectedItems.push({
		expectedIndex: index,
		expectedItem,
		diagnosticActualIndex,
		diagnosticExtractedActual,
		diagnosticMatchPercentage,
		nestedMismatchPath,
	});
	pushArrayMismatchDetail(
		state,
		`Unmatched expected index ${index} at ${path}[${index}]: ${formatExpectedValue(expectedItem)}.`,
	);
}

function mergeExtractionState(targetState: ExtractionState, sourceState: ExtractionState): void {
	for (const detail of sourceState.arrayMismatchDetails) {
		pushArrayMismatchDetail(targetState, detail);
	}

	targetState.arrayReports.push(...sourceState.arrayReports);
	pushUnique(targetState.missingExplicitUndefinedPaths, sourceState.missingExplicitUndefinedPaths);
	pushUnique(targetState.missingKeyPaths, sourceState.missingKeyPaths);
}

function pushUnique(target: string[], values: readonly string[]): void {
	for (const value of values) {
		if (!target.includes(value)) target.push(value);
	}
}

function createArrayMatchReport(
	path: string,
	mode: ArrayMatchMode,
	expected: unknown[],
	actual: unknown[],
): ArrayMatchReport {
	return {
		path,
		mode,
		expected,
		actual,
		matchedPairs: [],
		unmatchedExpectedItems: [],
	};
}

function getDeepestNestedMismatchPath(state: ExtractionState): string | undefined {
	let deepestPath: string | undefined;

	for (const report of state.arrayReports) {
		if (deepestPath === undefined || report.path.length > deepestPath.length) {
			deepestPath = report.path;
		}
	}

	return deepestPath;
}

function isAsymmetricMatcher(value: unknown): boolean {
	return !!value && typeof value === "object" && "$$typeof" in value;
}

function scoreExactMatch(actual: unknown, expected: unknown): number {
	return isEqual(actual, expected) ? 1 : 0;
}

function getMatchPercentageFromUnits(expected: unknown, matchedUnits: number): number {
	const totalUnits = countExpectedMatchUnits(expected);
	return Math.round((matchedUnits / totalUnits) * 100);
}

function findBestArrayMatch(
	actual: unknown[],
	expectedItem: unknown,
	usedActualIndexes: Set<number>,
): { bestActualIndex: number; bestScore: number } {
	let bestActualIndex = -1;
	let bestScore = -1;

	for (let actualIndex = 0; actualIndex < actual.length; actualIndex++) {
		if (usedActualIndexes.has(actualIndex)) {
			continue;
		}

		const candidateScore = countDeepMatches(actual[actualIndex], expectedItem);
		if (candidateScore > bestScore) {
			bestScore = candidateScore;
			bestActualIndex = actualIndex;
		}
	}

	return { bestActualIndex, bestScore };
}

function scoreArrayMatch(actual: unknown[], expected: unknown[]): number {
	const usedActualIndexes = new Set<number>();
	let score = 0;

	for (const expectedItem of expected) {
		const { bestActualIndex, bestScore } = findBestArrayMatch(actual, expectedItem, usedActualIndexes);
		if (bestActualIndex !== -1 && bestScore > 0) {
			usedActualIndexes.add(bestActualIndex);
			score += bestScore;
		}
	}

	return score;
}

function scoreObjectMatch(actual: Record<PropertyKey, unknown>, expected: Record<PropertyKey, unknown>): number {
	let score = 0;

	for (const key of expectedKeys(expected)) {
		if (hasPartialKey(actual, key)) {
			score += countDeepMatches(actual[key], expected[key]);
		}
	}

	return score;
}

function countDeepMatches(actual: unknown, expected: unknown): number {
	if (isAsymmetricMatcher(expected)) {
		return scoreExactMatch(actual, expected);
	}

	if (Array.isArray(expected)) {
		return Array.isArray(actual) ? scoreArrayMatch(actual, expected) : 0;
	}

	if (isPlainObject(expected)) {
		return isPartialObjectTarget(actual) ? scoreObjectMatch(actual, expected) : 0;
	}

	return scoreExactMatch(actual, expected);
}

function findBestDiagnosticActualIndex(
	actualArray: unknown[],
	expectedItem: unknown,
	matchedActualIndexes: Set<number>,
): number | undefined {
	const candidateGroups = [
		actualArray.map((_, index) => index).filter((index) => !matchedActualIndexes.has(index)),
		actualArray.map((_, index) => index),
	];

	for (const candidateIndexes of candidateGroups) {
		let bestIndex: number | undefined;
		let bestScore = -1;

		for (const actualIndex of candidateIndexes) {
			const score = countDeepMatches(actualArray[actualIndex], expectedItem);
			if (score > bestScore) {
				bestScore = score;
				bestIndex = actualIndex;
			}
		}

		if (bestIndex !== undefined && bestScore > 0) {
			return bestIndex;
		}
	}

	return undefined;
}

function countExpectedMatchUnits(expected: unknown): number {
	if (isAsymmetricMatcher(expected)) {
		return 1;
	}

	if (Array.isArray(expected)) {
		const total = expected.reduce((sum, item) => sum + countExpectedMatchUnits(item), 0);
		return Math.max(1, total);
	}

	if (isPlainObject(expected)) {
		const total = expectedKeys(expected).reduce<number>((sum, key) => sum + countExpectedMatchUnits(expected[key]), 0);
		return Math.max(1, total);
	}

	return 1;
}

function getMatchPercentage(actual: unknown, expected: unknown): number {
	const matchedUnits = countDeepMatches(actual, expected);
	return getMatchPercentageFromUnits(expected, matchedUnits);
}

function findBestDiagnosticActualIndexByScore(
	scoresByActualIndex: Array<number | undefined>,
	matchedActualIndexes: Set<number>,
	preferUnmatchedOnly: boolean,
): number | undefined {
	let bestIndex: number | undefined;
	let bestScore = -1;

	for (let actualIndex = 0; actualIndex < scoresByActualIndex.length; actualIndex++) {
		const score = scoresByActualIndex[actualIndex] ?? 0;
		if (preferUnmatchedOnly && matchedActualIndexes.has(actualIndex)) {
			continue;
		}

		if (score > bestScore) {
			bestScore = score;
			bestIndex = actualIndex;
		}
	}

	return bestScore > 0 ? bestIndex : undefined;
}

function findFirstMismatchPath(actual: unknown, expected: unknown, path: string): string | undefined {
	if (isAsymmetricMatcher(expected)) {
		return scoreExactMatch(actual, expected) === 1 ? undefined : path;
	}

	if (Array.isArray(expected)) {
		if (!Array.isArray(actual)) {
			return path;
		}

		for (let index = 0; index < expected.length; index++) {
			const mismatchPath = findFirstMismatchPath(actual[index], expected[index], `${path}[${index}]`);
			if (mismatchPath) {
				return mismatchPath;
			}
		}

		return undefined;
	}

	if (isPlainObject(expected)) {
		if (!isPartialObjectTarget(actual)) {
			return path;
		}

		for (const key of expectedKeys(expected)) {
			const mismatchPath = findFirstMismatchPath(actual[key], expected[key], keyPath(path, key));
			if (mismatchPath) {
				return mismatchPath;
			}
		}

		return undefined;
	}

	return scoreExactMatch(actual, expected) === 1 ? undefined : path;
}

function indentBlock(text: string, prefix = "  "): string {
	return text
		.split("\n")
		.map((line) => `${prefix}${line}`)
		.join("\n");
}

function formatArraySectionItem(label: string, value: string): string {
	return `${label}:\n${indentBlock(value)}`;
}

function formatClosestCandidateDiff(
	matcherState: ExpectMatcherState,
	expectedItem: unknown,
	diagnosticExtractedActual: unknown,
): string {
	return matcherState.utils.printDiffOrStringify(
		expectedItem,
		diagnosticExtractedActual,
		"Expected partial",
		"Closest candidate",
		false,
	);
}

function isArrayPathAncestor(ancestorPath: string, descendantPath: string): boolean {
	return descendantPath === ancestorPath || descendantPath.startsWith(`${ancestorPath}[`);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pathOwnsMismatch(ownerPath: string, mismatchPath: string): boolean {
	return (
		mismatchPath === ownerPath || mismatchPath.startsWith(`${ownerPath}.`) || mismatchPath.startsWith(`${ownerPath}[`)
	);
}

function getExpectedIndexForChildPath(parentPath: string, childPath: string): number | undefined {
	if (!childPath.startsWith(parentPath)) {
		return undefined;
	}

	const suffix = childPath.slice(parentPath.length);
	const match = suffix.match(/^\[(\d+)\](?:\.|\[|$)/);
	return match ? Number(match[1]) : undefined;
}

function findPrimaryFailure(
	state: ExtractionState,
	actualSubset: unknown,
	expected: unknown,
):
	| {
			report: ArrayMatchReport;
			item: ArrayMatchReport["unmatchedExpectedItems"][number];
			mismatchPath: string;
	  }
	| undefined {
	const mismatchPath = findFirstMismatchPath(actualSubset, expected, "$");
	if (!mismatchPath) {
		return undefined;
	}

	let selected:
		| {
				report: ArrayMatchReport;
				item: ArrayMatchReport["unmatchedExpectedItems"][number];
				mismatchPath: string;
				itemPathLength: number;
		  }
		| undefined;

	for (const report of state.arrayReports) {
		for (const item of report.unmatchedExpectedItems) {
			const itemPath = `${report.path}[${item.expectedIndex}]`;
			if (!pathOwnsMismatch(itemPath, mismatchPath)) {
				continue;
			}

			if (!selected || itemPath.length > selected.itemPathLength) {
				selected = {
					report,
					item,
					mismatchPath,
					itemPathLength: itemPath.length,
				};
			}
		}
	}

	if (selected) {
		return {
			report: selected.report,
			item: selected.item,
			mismatchPath: selected.mismatchPath,
		};
	}

	// Only an array that contains the mismatch explains it; a plain field mismatch gets the regular diff.
	const fallbackReports = state.arrayReports.filter(
		(report) => report.unmatchedExpectedItems.length > 0 && pathOwnsMismatch(report.path, mismatchPath),
	);
	const fallbackReport = fallbackReports.sort((left, right) => right.path.length - left.path.length)[0];
	const fallbackItem = fallbackReport?.unmatchedExpectedItems[0];
	if (!fallbackReport || !fallbackItem) {
		return undefined;
	}

	return {
		report: fallbackReport,
		item: fallbackItem,
		mismatchPath,
	};
}

function buildFailureRoute(state: ExtractionState, failurePath: string): Array<ArrayMatchReport> {
	return state.arrayReports
		.filter((report) => isArrayPathAncestor(report.path, failurePath))
		.sort((left, right) => left.path.length - right.path.length);
}

function getRelevantMismatchDetails(state: ExtractionState, failurePath: string): string[] {
	const escapedFailurePath = escapeRegExp(failurePath);
	const relevantPathPattern = new RegExp(` at ${escapedFailurePath}(?:\\[|\\.|:|$)`);

	return state.arrayMismatchDetails.filter((detail) => relevantPathPattern.test(detail));
}

function getArrayLabel(path: string): string {
	if (path === "$") {
		return "root array";
	}

	const match = LAST_PATH_KEY.exec(path);
	if (!match) return path;
	return `${match[1] ?? match[2]}${match[3]}`;
}

function formatIdentityValue(value: unknown): string | undefined {
	if (typeof value === "string") {
		return value;
	}

	if (typeof value === "number" || typeof value === "boolean") {
		return String(value);
	}

	return undefined;
}

function getActualIdentitySnippet(actualItem: unknown): string | undefined {
	if (!isPartialObjectTarget(actualItem)) {
		return formatIdentityValue(actualItem);
	}

	const preferredKeys = ["id", "name", "title", "type", "author"] as const;
	for (const key of preferredKeys) {
		const formattedValue = formatIdentityValue(actualItem[key]);
		if (formattedValue !== undefined) {
			return `${key}: ${formattedValue}`;
		}
	}

	return undefined;
}

function formatRouteLine(
	report: ArrayMatchReport,
	expectedIndex: number,
	actualIndex: number,
	actualItem: unknown,
): string {
	const arrayLabel = getArrayLabel(report.path);
	const identitySnippet = getActualIdentitySnippet(actualItem);
	return identitySnippet
		? `${arrayLabel} expected[${expectedIndex}] matched actual[${actualIndex}] (${identitySnippet})`
		: `${arrayLabel} expected[${expectedIndex}] matched actual[${actualIndex}]`;
}

function formatCallLogEntry(
	report: ArrayMatchReport,
	item: ArrayMatchReport["unmatchedExpectedItems"][number],
): string {
	const arrayLabel = getArrayLabel(report.path);
	const baseMessage = `${arrayLabel} expected[${item.expectedIndex}] did not fully match`;

	if (item.takenBy && item.takenBy.length > 0) {
		const taken = item.takenBy[0];
		return (
			`${arrayLabel} expected[${item.expectedIndex}] has no unmatched received item left; ` +
			`it matches actual[${taken.actualIndex}], which expected[${taken.expectedIndex}] already uses.`
		);
	}

	const elsewhere =
		item.foundAtActualIndex === undefined
			? ""
			: ` It matches actual[${item.foundAtActualIndex}], at a different position.`;

	if (item.nestedMismatchPath) {
		return `${baseMessage}; failure continues at ${item.nestedMismatchPath}.${elsewhere}`;
	}

	if (item.diagnosticActualIndex !== undefined) {
		return `${baseMessage}; closest candidate was actual[${item.diagnosticActualIndex}].${elsewhere}`;
	}

	return `${baseMessage}; no close match was found.${elsewhere}`;
}

function formatFailureRoute(route: Array<ArrayMatchReport>): string | undefined {
	if (route.length <= 1) {
		return undefined;
	}

	const lines: string[] = [];

	for (let index = 0; index < route.length - 1; index++) {
		const report = route[index];
		const nextReport = route[index + 1];
		const expectedIndex = getExpectedIndexForChildPath(report.path, nextReport.path);
		if (expectedIndex === undefined) {
			continue;
		}

		const matchedPair = report.matchedPairs.find((pair) => pair.expectedIndex === expectedIndex);
		if (!matchedPair) {
			continue;
		}

		lines.push(formatRouteLine(report, expectedIndex, matchedPair.actualIndex, matchedPair.actualItem));
	}

	return lines.length > 0 ? lines.join("\n") : undefined;
}

function splitLines(text: string): string[] {
	return text.split(/\r?\n/);
}

function prettyPrintReceivedValue(matcherState: ExpectMatcherState, value: unknown): string {
	return splitLines(matcherState.utils.printReceived(value)).join("\n");
}

function buildReceivedPreviewValue(value: unknown, remainingDepth = MAX_RECEIVED_PREVIEW_DEPTH): unknown {
	if (remainingDepth <= 0) {
		return value;
	}

	if (typeof value === "string" && value.length > MAX_RECEIVED_STRING_LENGTH) {
		return `${value.slice(0, MAX_RECEIVED_STRING_LENGTH)}… (${value.length - MAX_RECEIVED_STRING_LENGTH} more characters not shown)`;
	}

	if (Array.isArray(value)) {
		const previewItems = value
			.slice(0, MAX_RECEIVED_ARRAY_ITEMS)
			.map((item) => buildReceivedPreviewValue(item, remainingDepth - 1));
		const omittedItemsCount = value.length - previewItems.length;
		if (omittedItemsCount > 0) {
			previewItems.push(`… (${omittedItemsCount} more items not shown)`);
		}
		return previewItems;
	}

	if (isPlainObject(value)) {
		const entries = Object.entries(value);
		const previewEntries = entries
			.slice(0, MAX_RECEIVED_OBJECT_KEYS)
			.map(([key, itemValue]) => [key, buildReceivedPreviewValue(itemValue, remainingDepth - 1)]);
		const omittedPropertiesCount = entries.length - previewEntries.length;
		if (omittedPropertiesCount > 0) {
			previewEntries.push(["…", `(${omittedPropertiesCount} more properties not shown)`]);
		}
		return Object.fromEntries(previewEntries);
	}

	return value;
}

function formatReceivedArrayPreview(matcherState: ExpectMatcherState, value: unknown[], maxLines: number): string {
	const lines = ["["];
	let nextIndex = 0;

	for (; nextIndex < value.length && nextIndex < MAX_RECEIVED_ARRAY_ITEMS; nextIndex++) {
		const previewItem = buildReceivedPreviewValue(value[nextIndex]);
		const itemLines = splitLines(prettyPrintReceivedValue(matcherState, previewItem)).map((line) => `  ${line}`);
		itemLines[itemLines.length - 1] += ",";
		const reservedLines = 1 + (nextIndex < value.length - 1 ? 1 : 0);
		if (lines.length + itemLines.length + reservedLines > maxLines) {
			break;
		}
		lines.push(...itemLines);
	}

	const omittedItemsCount = value.length - nextIndex;
	if (omittedItemsCount > 0) {
		lines.push(`  … (${omittedItemsCount} more items not shown)`);
	}

	lines.push("]");
	return lines.join("\n");
}

function formatPrimaryArrayFailure(
	matcherState: ExpectMatcherState,
	report: ArrayMatchReport,
	item: UnmatchedExpectedItem,
	mismatchPath: string,
	state: ExtractionState,
): string {
	const route = buildFailureRoute(state, report.path);
	// Out of order matching pairs expected[0] with any received item, so the index is not a received position.
	const indexNote =
		report.mode !== "exactOrder" && /\[\d+\]/.test(mismatchPath)
			? "\n  (array indexes in this path are positions in the expected value, not in the received array)"
			: "";
	const sections = [
		`First failing path: ${mismatchPath}${indexNote}`,
		`Failing array: ${report.path} (ArrayMatchMode: ${report.mode})`,
	];

	const routeText = formatFailureRoute(route);
	if (routeText) {
		sections.push(`Match route:\n${indentBlock(routeText)}`);
	}

	sections.push(...formatUnmatchedItem(matcherState, report, item, true));
	return sections.join("\n\n");
}

/** What is known about one expected array item without a match: its closest candidate and where it went. */
function formatUnmatchedItem(
	matcherState: ExpectMatcherState,
	report: ArrayMatchReport,
	item: UnmatchedExpectedItem,
	showReceivedArray: boolean,
): string[] {
	const sections: string[] = [];

	if (item.diagnosticActualIndex !== undefined && item.diagnosticExtractedActual !== undefined) {
		const matchPercentage =
			item.diagnosticMatchPercentage ?? getMatchPercentage(item.diagnosticExtractedActual, item.expectedItem);
		sections.push(
			formatArraySectionItem(
				`Closest actual[${item.diagnosticActualIndex}] (${matchPercentage}% match)`,
				formatClosestCandidateDiff(matcherState, item.expectedItem, item.diagnosticExtractedActual),
			),
		);
	} else if (item.nestedMismatchPath) {
		sections.push(`Failure continues at: ${item.nestedMismatchPath}`);
	} else {
		sections.push("No close match found.");
		sections.push(formatArraySectionItem("Expected partial", matcherState.utils.printExpected(item.expectedItem)));
		if (showReceivedArray) {
			sections.push(
				formatArraySectionItem(
					"Received array",
					formatReceivedArrayPreview(matcherState, report.actual, MAX_RECEIVED_ARRAY_LINES),
				),
			);
		}
	}

	const positionNote = formatPositionNote(item);
	if (positionNote) sections.push(positionNote);
	return sections;
}

/** The item does exist in the received array: another expected item uses it, or it sits at another index. */
function formatPositionNote(item: UnmatchedExpectedItem): string | undefined {
	const taken = item.takenBy?.[0];
	if (taken) {
		return (
			`expected[${item.expectedIndex}] does match actual[${taken.actualIndex}], but expected[${taken.expectedIndex}] already uses ` +
			"that item: each received item can match only one expected item."
		);
	}
	if (item.foundAtActualIndex !== undefined) {
		return (
			`expected[${item.expectedIndex}] matches actual[${item.foundAtActualIndex}]: the item is there, but at a different ` +
			"position (exactOrder compares position by position)."
		);
	}
	return undefined;
}

/** Diffs for the next few unmatched items of the failing array, so that one run shows more than one fix. */
function formatOtherUnmatchedItems(
	matcherState: ExpectMatcherState,
	report: ArrayMatchReport,
	primaryItem: UnmatchedExpectedItem,
): string[] {
	const others = report.unmatchedExpectedItems.filter((item) => item !== primaryItem);
	const sections = others.slice(0, MAX_EXTRA_UNMATCHED_DIFFS).map((item) => {
		const body = formatUnmatchedItem(matcherState, report, item, false).join("\n\n");
		return `Also unmatched: ${report.path}[${item.expectedIndex}]\n${indentBlock(body)}`;
	});
	const omitted = others.length - sections.length;
	if (omitted > 0) {
		sections.push(`… ${omitted} more expected items of ${report.path} have no match; see the call log.`);
	}
	return sections;
}

function formatCallLog(entries: readonly string[]): string {
	const lines = entries.slice(0, MAX_CALL_LOG_ENTRIES).map((entry) => `- ${entry}`);
	if (entries.length > lines.length) lines.push(`… ${entries.length - lines.length} more entries not shown`);
	return `Call log:\n${indentBlock(lines.join("\n"))}`;
}

function isOutsideArrays(state: ExtractionState, mismatchPath: string | undefined): boolean {
	return (
		mismatchPath !== undefined && !state.arrayReports.some((report) => pathOwnsMismatch(report.path, mismatchPath))
	);
}

function isConstraintReason(detail: string): boolean {
	return detail.startsWith("Array length mismatch at ") || detail.startsWith("No unmatched received item is left ");
}

/** The arrays that explain a constraint failure: the cause itself, else the deepest array with an unmatched item. */
function constraintFailureReports(state: ExtractionState): ArrayMatchReport[] {
	const causes = state.arrayReports.filter(
		(report) => report.lengthMismatch === true || report.unmatchedExpectedItems.some((item) => item.takenBy),
	);
	if (causes.length > 0) return causes.slice(0, MAX_CONSTRAINT_ARRAYS);
	return state.arrayReports
		.filter((report) => report.unmatchedExpectedItems.length > 0)
		.sort((left, right) => right.path.length - left.path.length)
		.slice(0, 1);
}

/**
 * Every expected value was found, yet the match fails: on a length, on an item that is expected more often
 * than it was received, or on a key that must exist. The projection equals the expected value then, so the
 * message leads with the reason and shows the received array instead.
 */
function formatConstraintFailure(
	matcherState: ExpectMatcherState,
	expected: unknown,
	state: ExtractionState,
): string[] {
	const reasons = state.arrayMismatchDetails.filter(isConstraintReason);
	const undefinedReason = explicitUndefinedReason(state);
	if (undefinedReason) reasons.push(undefinedReason);
	if (reasons.length === 0) {
		reasons.push("One or more expected array items did not have a unique matching received item.");
	}

	const shownReasons = reasons.slice(0, MAX_LISTED_PATHS).map((reason) => `- ${reason}`);
	if (reasons.length > shownReasons.length) shownReasons.push(`… ${reasons.length - shownReasons.length} more`);

	const sections = [
		`Why the match fails:\n${indentBlock(shownReasons.join("\n"))}`,
		formatArraySectionItem("Expected", matcherState.utils.printExpected(expected)),
	];
	for (const report of constraintFailureReports(state)) {
		sections.push(
			formatArraySectionItem(
				`Received array at ${report.path} (${report.actual.length} ${report.actual.length === 1 ? "item" : "items"})`,
				formatReceivedArrayPreview(matcherState, report.actual, MAX_CONSTRAINT_ARRAY_LINES),
			),
		);
	}
	// The duplicate reason is given in full above; the log keeps the line that names the item.
	const logEntries = state.arrayMismatchDetails.filter(
		(detail) => !detail.startsWith("No unmatched received item is left "),
	);
	if (logEntries.length > 0) sections.push(formatCallLog(logEntries));
	return sections;
}

function buildArrayFailureMessage(
	matcherState: ExpectMatcherState,
	hint: string,
	expected: unknown,
	actualSubset: unknown,
	state: ExtractionState,
): string {
	const sections = [`${hint} // partial match (${state.arrayMode})`];
	const mismatchPath = findFirstMismatchPath(actualSubset, expected, "$");
	const primaryFailure = findPrimaryFailure(state, actualSubset, expected);

	if (primaryFailure) {
		const { report, item } = primaryFailure;
		sections.push(formatPrimaryArrayFailure(matcherState, report, item, primaryFailure.mismatchPath, state));
		sections.push(...formatOtherUnmatchedItems(matcherState, report, item));

		const primaryCallLogEntries = report.unmatchedExpectedItems.map((unmatched) =>
			formatCallLogEntry(report, unmatched),
		);
		const relevantDetails = getRelevantMismatchDetails(state, report.path).filter(
			(detail) =>
				!detail.startsWith("Unmatched expected index ") && !detail.startsWith("No unmatched received item is left "),
		);
		const callLogEntries = [...primaryCallLogEntries, ...relevantDetails];
		if (callLogEntries.length > 0) sections.push(formatCallLog(callLogEntries));
	} else if (mismatchPath === undefined) {
		sections.push(...formatConstraintFailure(matcherState, expected, state));
	} else if (isOutsideArrays(state, mismatchPath)) {
		// A plain field differs (arrays may fail too): the regular diff shows that field.
		sections.push(matcherState.utils.printDiffOrStringify(expected, actualSubset, "Expected", "Received", true));
		if (state.arrayMismatchDetails.length > 0) sections.push(formatCallLog(state.arrayMismatchDetails));
	} else {
		sections.push(formatArraySectionItem("Expected", matcherState.utils.printExpected(expected)));
		sections.push(formatArraySectionItem("Received partial", matcherState.utils.printReceived(actualSubset)));
		if (state.arrayMismatchDetails.length > 0) sections.push(formatCallLog(state.arrayMismatchDetails));
	}

	return sections.join("\n\n");
}

/** A key that the received value lacks is projected as `undefined`; this line tells the two apart. */
function formatMissingKeys(state: ExtractionState): string | undefined {
	if (state.missingKeyPaths.length === 0) return undefined;
	const insideArray = state.missingKeyPaths
		.slice(0, MAX_LISTED_PATHS)
		.some((path) => state.arrayReports.some((report) => path.startsWith(`${report.path}[`)));
	const note = insideArray ? "\n  (for an array item: missing in its closest received item)" : "";
	return `Keys missing in received: ${listPaths(state.missingKeyPaths)}${note}`;
}

/** Whether `name` is a method of the value. Property descriptors are inspected, so no getter runs. */
function hasMethod(value: unknown, name: string): boolean {
	if (typeof value !== "object" || value === null) return false;
	for (let owner: unknown = value; owner !== null && owner !== undefined; owner = Object.getPrototypeOf(owner)) {
		const descriptor = Object.getOwnPropertyDescriptor(owner, name);
		if (descriptor) return typeof descriptor.value === "function";
	}
	return false;
}

function holdsJsonStructure(text: string): boolean {
	const trimmed = text.trim();
	if (trimmed.length > MAX_JSON_HINT_LENGTH || !/^[[{]/.test(trimmed)) return false;
	try {
		JSON.parse(trimmed);
		return true;
	} catch {
		return false;
	}
}

/** The usual slips behind a failure that the diff does not explain. */
function describeReceivedSlip(actual: unknown, expected: unknown): string | undefined {
	if (isPromiseLike(actual)) {
		return "Hint: the received value is a Promise. Did you forget to await it?";
	}
	if (!Array.isArray(expected) && !isPlainObject(expected)) return undefined;
	if (typeof actual === "string" && holdsJsonStructure(actual)) {
		return (
			"Hint: the received value is a string that holds JSON, while an object or array is expected. " +
			"Parse it first, for example with JSON.parse(text) or await response.json()."
		);
	}
	if (hasMethod(actual, "json") && hasMethod(actual, "text")) {
		return (
			"Hint: the received value looks like a response object. " +
			"Assert on its parsed body, for example await response.json()."
		);
	}
	return undefined;
}

function buildPartialFailureMessage(
	matcherState: ExpectMatcherState,
	hint: string,
	values: { expected: unknown; actual: unknown; actualSubset: unknown },
	state: ExtractionState,
	comparisonError: string,
): string {
	const sections =
		state.arrayReports.length > 0
			? [buildArrayFailureMessage(matcherState, hint, values.expected, values.actualSubset, state)]
			: [`${hint} // partial match (${state.arrayMode})`, comparisonError];
	const missingKeys = formatMissingKeys(state);
	if (missingKeys) sections.push(missingKeys);
	const slip = describeReceivedSlip(values.actual, values.expected);
	if (slip) sections.push(slip);
	return sections.join("\n\n");
}

/** `.not` failed: show the part of the received value that matches, not the whole value. */
function buildNegatedMatchMessage(
	matcherState: ExpectMatcherState,
	hint: string,
	expected: unknown,
	actualSubset: unknown,
	state: ExtractionState,
): string {
	const sections = [
		hint,
		`Expected value to not partially match:\n${matcherState.utils.printExpected(expected)}`,
		`Received (the part that matches):\n${matcherState.utils.printReceived(actualSubset)}`,
	];

	const matchedLines: string[] = [];
	let matchedCount = 0;
	for (const report of state.arrayReports) {
		for (const pair of report.matchedPairs) {
			matchedCount++;
			if (matchedLines.length >= MAX_LISTED_PATHS) continue;
			const identity = getActualIdentitySnippet(pair.actualItem);
			matchedLines.push(
				`${report.path} expected[${pair.expectedIndex}] matched actual[${pair.actualIndex}]${identity ? ` (${identity})` : ""}`,
			);
		}
	}
	if (matchedLines.length > 0) {
		if (matchedCount > matchedLines.length) matchedLines.push(`… ${matchedCount - matchedLines.length} more`);
		sections.push(`Matched array items:\n${indentBlock(matchedLines.join("\n"))}`);
	}

	return sections.join("\n\n");
}

function checkArrayLengthForMode(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): boolean {
	if (
		(state.arrayMode === "exactLength" || state.arrayMode === "exactOrder") &&
		actualArray.length !== expectedArray.length
	) {
		state.allArrayItemsMatchedOneToOne = false;
		pushArrayMismatchDetail(
			state,
			`Array length mismatch at ${path}: expected ${expectedArray.length}, received ${actualArray.length}.`,
		);
		return true;
	}
	return false;
}

function buildExactOrderArraySubset(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): unknown[] {
	const result: unknown[] = [];
	const report = createArrayMatchReport(path, state.arrayMode, expectedArray, actualArray);
	state.arrayReports.push(report);

	for (let index = 0; index < expectedArray.length; index++) {
		const expectedItem = expectedArray[index];
		const actualItem = actualArray[index];
		const indexedPath = `${path}[${index}]`;

		if (index >= actualArray.length) {
			registerUnmatchedExpectedIndex(state, report, path, index, expectedItem);
			result.push(undefined);
			continue;
		}

		const pairState = createIsolatedExtractionState(state);
		const extractedItem = extractMatchingStructure(actualItem, expectedItem, pairState, indexedPath);
		if (!isEqual(extractedItem, expectedItem)) {
			// A candidate that fails is discarded: nothing needs to explain it.
			if (state.candidateOnly) {
				state.allArrayItemsMatchedOneToOne = false;
				result.push(extractedItem);
				continue;
			}
			const diagnosticState = createIsolatedExtractionState(state);
			const diagnosticItem = extractMatchingStructure(actualItem, expectedItem, diagnosticState, indexedPath);
			mergeExtractionState(state, diagnosticState);
			registerUnmatchedExpectedIndex(
				state,
				report,
				path,
				index,
				expectedItem,
				index,
				diagnosticItem,
				undefined,
				getDeepestNestedMismatchPath(diagnosticState),
			);
			// The usual cause is the right item at the wrong position. Only the first few are looked up:
			// every lookup scans the received array.
			if (report.unmatchedExpectedItems.length <= MAX_ORDER_LOOKUPS) {
				const foundAt = actualArray.findIndex(
					(candidate, actualIndex) =>
						actualIndex !== index && matchCandidate(candidate, expectedItem, state, indexedPath) !== undefined,
				);
				if (foundAt !== -1)
					report.unmatchedExpectedItems[report.unmatchedExpectedItems.length - 1].foundAtActualIndex = foundAt;
			}
			result.push(diagnosticItem);
			continue;
		}

		if (!pairState.allArrayItemsMatchedOneToOne || !pairState.allExplicitUndefinedKeysExist) {
			mergeExtractionState(state, pairState);
			registerUnmatchedExpectedIndex(
				state,
				report,
				path,
				index,
				expectedItem,
				undefined,
				undefined,
				undefined,
				getDeepestNestedMismatchPath(pairState),
			);
			result.push(extractedItem);
			continue;
		}

		mergeExtractionState(state, pairState);
		report.matchedPairs.push({
			expectedIndex: index,
			actualIndex: index,
			expectedItem,
			actualItem,
			extractedActual: extractedItem,
		});
		result.push(extractedItem);
	}

	return result;
}

function buildPairCandidates(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): {
	candidateActualIndexesByExpected: number[][];
	extractedByPair: unknown[][];
	pairStateByExpectedAndActual: Array<Array<ExtractionState | undefined>>;
} {
	const candidateActualIndexesByExpected: number[][] = expectedArray.map(() => []);
	const extractedByPair: unknown[][] = expectedArray.map(() => []);
	const pairStateByExpectedAndActual: Array<Array<ExtractionState | undefined>> = expectedArray.map(() => []);

	const receivedIndex = createReceivedIndex(actualArray);

	for (let expectedIndex = 0; expectedIndex < expectedArray.length; expectedIndex++) {
		const expectedItem = expectedArray[expectedIndex];
		// Without a primitive to look up, every received item is a possible match.
		const possibleIndexes = possibleActualIndexes(receivedIndex, expectedItem);
		const possibleCount = possibleIndexes?.length ?? actualArray.length;
		for (let position = 0; position < possibleCount; position++) {
			const actualIndex = possibleIndexes ? possibleIndexes[position] : position;
			const candidate = matchCandidate(actualArray[actualIndex], expectedItem, state, `${path}[${expectedIndex}]`);
			if (!candidate) continue;
			candidateActualIndexesByExpected[expectedIndex].push(actualIndex);
			extractedByPair[expectedIndex][actualIndex] = candidate.extracted;
			pairStateByExpectedAndActual[expectedIndex][actualIndex] = candidate.pairState;
		}
	}

	return { candidateActualIndexesByExpected, extractedByPair, pairStateByExpectedAndActual };
}

/** Received array items by a primitive value, with the items that only a full comparison can judge. */
type ReceivedValueIndex = { byValue: Map<unknown, number[]>; unindexed: number[] };

/**
 * Lookup tables over one received array, built on first use: by the item itself for primitive items, and
 * per key by the primitive value an object item holds for it. They turn "compare every expected item with
 * every received item" into a lookup, which is what keeps a list of thousands of rows fast.
 */
type ReceivedIndex = {
	actualArray: unknown[];
	primitives?: ReceivedValueIndex;
	byKey: Map<PropertyKey, ReceivedValueIndex>;
};

function createReceivedIndex(actualArray: unknown[]): ReceivedIndex {
	return { actualArray, byKey: new Map() };
}

function addToValueIndex(index: ReceivedValueIndex, value: unknown, actualIndex: number): void {
	const bucket = index.byValue.get(value);
	if (bucket) bucket.push(actualIndex);
	else index.byValue.set(value, [actualIndex]);
}

function indexPrimitiveItems(actualArray: unknown[]): ReceivedValueIndex {
	const index: ReceivedValueIndex = { byValue: new Map(), unindexed: [] };
	for (let actualIndex = 0; actualIndex < actualArray.length; actualIndex++) {
		const item = actualArray[actualIndex];
		if (isStructuredValue(item)) index.unindexed.push(actualIndex);
		else addToValueIndex(index, item, actualIndex);
	}
	return index;
}

/** Items without the key are left out: they cannot match an expected item that holds a primitive for it. */
function indexItemsByKey(actualArray: unknown[], key: PropertyKey): ReceivedValueIndex {
	const index: ReceivedValueIndex = { byValue: new Map(), unindexed: [] };
	for (let actualIndex = 0; actualIndex < actualArray.length; actualIndex++) {
		const item = actualArray[actualIndex];
		if (!isPartialObjectTarget(item)) {
			index.unindexed.push(actualIndex);
		} else if (hasPartialKey(item, key)) {
			const value = item[key];
			if (isStructuredValue(value)) index.unindexed.push(actualIndex);
			else addToValueIndex(index, value, actualIndex);
		}
	}
	return index;
}

function lookUp(index: ReceivedValueIndex, value: unknown): { bucket: number[]; unindexed: number[] } {
	return { bucket: index.byValue.get(value) ?? [], unindexed: index.unindexed };
}

/**
 * The received items that can match the expected item, in ascending order, or `undefined` when all of them
 * can. It is a superset: `matchCandidate` still decides. (A Map treats 0 and -0 as one key; `cannotMatch`
 * then tells them apart.)
 */
function possibleActualIndexes(receivedIndex: ReceivedIndex, expectedItem: unknown): number[] | undefined {
	if (!isStructuredValue(expectedItem)) {
		receivedIndex.primitives ??= indexPrimitiveItems(receivedIndex.actualArray);
		const { bucket, unindexed } = lookUp(receivedIndex.primitives, expectedItem);
		return mergeAscending(bucket, unindexed);
	}
	if (!isPlainObject(expectedItem)) return undefined;

	// The key with the fewest possible items narrows the most; a few keys are enough to find a good one.
	let best: { bucket: number[]; unindexed: number[] } | undefined;
	let lookups = 0;
	for (const key of expectedKeys(expectedItem)) {
		const expectedValue = expectedItem[key];
		if (expectedValue === undefined || isStructuredValue(expectedValue)) continue;
		let keyIndex = receivedIndex.byKey.get(key);
		if (!keyIndex) {
			keyIndex = indexItemsByKey(receivedIndex.actualArray, key);
			receivedIndex.byKey.set(key, keyIndex);
		}
		const found = lookUp(keyIndex, expectedValue);
		if (!best || found.bucket.length + found.unindexed.length < best.bucket.length + best.unindexed.length) {
			best = found;
		}
		if (++lookups >= MAX_INDEXED_KEYS) break;
	}
	return best ? mergeAscending(best.bucket, best.unindexed) : undefined;
}

/** Merges two ascending lists of distinct indexes, so that candidates keep the order of the received array. */
function mergeAscending(left: number[], right: number[]): number[] {
	if (right.length === 0) return left;
	if (left.length === 0) return right;
	const merged: number[] = [];
	let leftPosition = 0;
	let rightPosition = 0;
	while (leftPosition < left.length && rightPosition < right.length) {
		merged.push(left[leftPosition] < right[rightPosition] ? left[leftPosition++] : right[rightPosition++]);
	}
	while (leftPosition < left.length) merged.push(left[leftPosition++]);
	while (rightPosition < right.length) merged.push(right[rightPosition++]);
	return merged;
}

/**
 * Whether a received array item fully matches an expected item, with its projection. The pair is tested in
 * a candidate-only state: most pairs do not match, and their diagnostics would be thrown away.
 */
function matchCandidate(
	actualItem: unknown,
	expectedItem: unknown,
	state: ExtractionState,
	itemPath: string,
): { extracted: unknown; pairState: ExtractionState } | undefined {
	if (cannotMatch(actualItem, expectedItem)) return undefined;
	const pairState = createIsolatedExtractionState(state, true);
	const extracted = extractMatchingStructure(actualItem, expectedItem, pairState, itemPath);
	if (
		!isEqual(extracted, expectedItem) ||
		!pairState.allArrayItemsMatchedOneToOne ||
		!pairState.allExplicitUndefinedKeysExist
	) {
		return undefined;
	}
	return { extracted, pairState };
}

/**
 * A cheap and certain "no", so that large arrays are not compared in full pair by pair: two different
 * primitives, or an expected object with a primitive field that the received object lacks or holds as a
 * different primitive. Anything else is left to the full comparison.
 */
function cannotMatch(actualItem: unknown, expectedItem: unknown): boolean {
	if (!isStructuredValue(expectedItem)) {
		return !isStructuredValue(actualItem) && !Object.is(actualItem, expectedItem);
	}
	if (!isPlainObject(expectedItem) || !isPartialObjectTarget(actualItem)) return false;
	for (const key of expectedKeys(expectedItem)) {
		const expectedValue = expectedItem[key];
		if (expectedValue === undefined || isStructuredValue(expectedValue)) continue;
		if (!hasPartialKey(actualItem, key)) return true;
		const actualValue = actualItem[key];
		if (!isStructuredValue(actualValue) && !Object.is(actualValue, expectedValue)) return true;
	}
	return false;
}

function assignExpectedToActual(candidateActualIndexesByExpected: number[][], actualLength: number): number[] {
	const expectedOrder = candidateActualIndexesByExpected
		.map((_, index) => index)
		.sort((a, b) => candidateActualIndexesByExpected[a].length - candidateActualIndexesByExpected[b].length);

	const assignedExpectedByActual = Array<number>(actualLength).fill(-1);
	const assignedActualByExpected = Array<number>(candidateActualIndexesByExpected.length).fill(-1);

	// A received item is tried once per round; stamping the round avoids a fresh "seen" array every round.
	const seenInRound = new Int32Array(actualLength);
	let round = 0;

	const tryAssign = (expectedIndex: number): boolean => {
		for (const actualIndex of candidateActualIndexesByExpected[expectedIndex]) {
			if (seenInRound[actualIndex] === round) {
				continue;
			}
			seenInRound[actualIndex] = round;

			const previousExpectedIndex = assignedExpectedByActual[actualIndex];
			if (previousExpectedIndex === -1 || tryAssign(previousExpectedIndex)) {
				assignedExpectedByActual[actualIndex] = expectedIndex;
				assignedActualByExpected[expectedIndex] = actualIndex;
				return true;
			}
		}

		return false;
	};

	for (const expectedIndex of expectedOrder) {
		round++;
		tryAssign(expectedIndex);
	}

	return assignedActualByExpected;
}

function buildSubsetModeArraySubset(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): unknown[] {
	const report = createArrayMatchReport(path, state.arrayMode, expectedArray, actualArray);
	state.arrayReports.push(report);
	const { candidateActualIndexesByExpected, extractedByPair, pairStateByExpectedAndActual } = buildPairCandidates(
		actualArray,
		expectedArray,
		state,
		path,
	);
	const assignedActualByExpected = assignExpectedToActual(candidateActualIndexesByExpected, actualArray.length);
	const usedActualIndexes = new Set<number>();

	const extractedArray = expectedArray.map((expectedItem, expectedIndex) => {
		const assignedActualIndex = assignedActualByExpected[expectedIndex];
		if (assignedActualIndex !== -1) {
			usedActualIndexes.add(assignedActualIndex);
			const pairState = pairStateByExpectedAndActual[expectedIndex][assignedActualIndex];
			if (pairState) {
				mergeExtractionState(state, pairState);
			}

			report.matchedPairs.push({
				expectedIndex,
				actualIndex: assignedActualIndex,
				expectedItem,
				actualItem: actualArray[assignedActualIndex],
				extractedActual: extractedByPair[expectedIndex][assignedActualIndex],
			});

			return extractedByPair[expectedIndex][assignedActualIndex];
		}

		// A candidate that fails is discarded: no closest match is needed to explain it.
		if (state.candidateOnly) {
			state.allArrayItemsMatchedOneToOne = false;
			return undefined;
		}

		const fallbackScores = actualArray.map((actualItem) => countDeepMatches(actualItem, expectedItem));
		const fallbackIndex =
			findBestDiagnosticActualIndexByScore(fallbackScores, usedActualIndexes, true) ??
			findBestDiagnosticActualIndexByScore(fallbackScores, usedActualIndexes, false) ??
			findBestDiagnosticActualIndex(actualArray, expectedItem, usedActualIndexes);
		const fallbackItem = fallbackIndex === undefined ? undefined : actualArray[fallbackIndex];
		const fallbackMatchPercentage =
			fallbackIndex === undefined
				? undefined
				: getMatchPercentageFromUnits(expectedItem, fallbackScores[fallbackIndex] ?? 0);
		const diagnosticState = createIsolatedExtractionState(state);
		const diagnosticItem =
			fallbackItem !== undefined
				? extractMatchingStructure(fallbackItem, expectedItem, diagnosticState, `${path}[${expectedIndex}]`)
				: undefined;

		mergeExtractionState(state, diagnosticState);

		registerUnmatchedExpectedIndex(
			state,
			report,
			path,
			expectedIndex,
			expectedItem,
			fallbackIndex,
			diagnosticItem,
			fallbackMatchPercentage,
			getDeepestNestedMismatchPath(diagnosticState),
		);

		// Matching received items exist, but each of them is needed by another expected item.
		const takenBy = candidateActualIndexesByExpected[expectedIndex]
			.map((actualIndex) => ({ actualIndex, expectedIndex: assignedActualByExpected.indexOf(actualIndex) }))
			.filter((taken) => taken.expectedIndex !== -1);
		if (takenBy.length > 0) {
			report.unmatchedExpectedItems[report.unmatchedExpectedItems.length - 1].takenBy = takenBy;
			pushArrayMismatchDetail(state, describeTakenItem(path, expectedIndex, takenBy));
		}

		return diagnosticItem;
	});

	return extractedArray;
}

function describeTakenItem(
	path: string,
	expectedIndex: number,
	takenBy: ReadonlyArray<{ actualIndex: number; expectedIndex: number }>,
): string {
	const shown = takenBy
		.slice(0, 3)
		.map((taken) => `actual[${taken.actualIndex}] (matched by expected[${taken.expectedIndex}])`)
		.join(", ");
	const more = takenBy.length > 3 ? ` and ${takenBy.length - 3} more` : "";
	return (
		`No unmatched received item is left for expected index ${expectedIndex} at ${path}[${expectedIndex}]: ` +
		`it matches ${shown}${more}, and each received item can match only one expected item.`
	);
}

function buildBestArraySubsetForExpected(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): unknown[] {
	// A hole in the expected array is an expected `undefined`, as for toEqual; `map` would skip it.
	const expectedItems = Array.from(expectedArray);
	const lengthMismatch = checkArrayLengthForMode(actualArray, expectedItems, state, path);
	// Both builders register their own report first.
	const reportIndex = state.arrayReports.length;
	const subset =
		state.arrayMode === "exactOrder"
			? buildExactOrderArraySubset(actualArray, expectedItems, state, path)
			: buildSubsetModeArraySubset(actualArray, expectedItems, state, path);
	if (lengthMismatch) state.arrayReports[reportIndex].lengthMismatch = true;
	return subset;
}

/** The projection shows a missing key as `undefined`; the failure message names it as missing. */
function registerMissingKey(state: ExtractionState, path: string, expectedUndefined: boolean): void {
	if (!expectedUndefined) {
		if (!state.candidateOnly) state.missingKeyPaths.push(path);
		return;
	}
	if (!state.requireExplicitUndefinedKeyPresence) return;
	state.allExplicitUndefinedKeysExist = false;
	if (!state.candidateOnly) state.missingExplicitUndefinedPaths.push(path);
}

function extractMatchingStructure(actual: unknown, expected: unknown, state: ExtractionState, path: string): unknown {
	// Handle null/undefined
	if (actual === null || actual === undefined) {
		return actual;
	}

	// Handle Playwright's asymmetric matchers (expect.any, expect.objectContaining, etc.)
	// These have an $$typeof property that identifies them as asymmetric matchers
	if (expected && typeof expected === "object" && "$$typeof" in expected) {
		// Return actual as-is; let Playwright's toEqual handle the asymmetric matcher comparison
		return actual;
	}

	// For expected array, we need to check if actual array contains matching items
	if (Array.isArray(expected)) {
		if (!Array.isArray(actual)) {
			return actual; // Type mismatch will be caught by comparison
		}

		return buildBestArraySubsetForExpected(actual, expected, state, path);
	}

	// For expected object, extract only matching properties
	if (isPlainObject(expected)) {
		if (!isPartialObjectTarget(actual)) {
			return actual; // Type mismatch will be caught by comparison
		}

		// The projection is a plain object, so class instances and errors are matched by their fields only.
		const result: Record<PropertyKey, unknown> = {};
		for (const key of expectedKeys(expected)) {
			let value: unknown;
			if (hasPartialKey(actual, key)) {
				value = extractMatchingStructure(actual[key], expected[key], state, keyPath(path, key));
			} else {
				registerMissingKey(state, keyPath(path, key), expected[key] === undefined);
			}
			// Define rather than assign: assigning an own "__proto__" key would set the prototype instead.
			Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
		}
		return result;
	}

	// For primitives and special objects, return as-is
	return actual;
}

/**
 * Cyclic partial structures are unsupported; shared non-cyclic references are valid.
 *
 * With `readGetters` off (the received value), accessor properties are not invoked: only the keys named in
 * the expected structure are ever read from the received value, and that traversal is bounded by the
 * (acyclic) expected structure.
 */
function assertAcyclicPartialInput(
	value: unknown,
	readGetters: boolean,
	active = new WeakSet<object>(),
	checked = new WeakSet<object>(),
): void {
	if ((!Array.isArray(value) && !isPlainObject(value)) || (value && "$$typeof" in value)) return;
	if (active.has(value)) throw new TypeError("toEqualPartially does not support circular objects or arrays.");
	if (checked.has(value)) return;
	active.add(value);
	for (const child of childValues(value, readGetters)) assertAcyclicPartialInput(child, readGetters, active, checked);
	active.delete(value);
	checked.add(value);
}

function childValues(value: unknown[] | Record<PropertyKey, unknown>, readGetters: boolean): unknown[] {
	if (readGetters || Array.isArray(value)) return Object.values(value);
	const values: unknown[] = [];
	for (const key of Object.keys(value)) {
		const descriptor = Object.getOwnPropertyDescriptor(value, key);
		if (descriptor && "value" in descriptor) values.push(descriptor.value);
	}
	return values;
}
