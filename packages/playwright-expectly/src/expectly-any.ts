import type { MatcherReturnType } from "@cerios/playwright-expectly-core";
import { withMatcherState } from "@cerios/playwright-expectly-core";
import type { Expect } from "@playwright/test";
import type { ExpectMatcherState } from "@playwright/test";
import { expect as baseExpect } from "@playwright/test";

import { isPromiseLike } from "./matchers/common-utils";
import { isEqual, isStrictEqual } from "./matchers/equality";
import type { PartialMatchOptions } from "./types/matcher-types";

const MAX_RECEIVED_ARRAY_LINES = 100;
const MAX_RECEIVED_ARRAY_ITEMS = 25;
const MAX_RECEIVED_OBJECT_KEYS = 25;
const MAX_RECEIVED_PREVIEW_DEPTH = 3;
const MAX_RECEIVED_STRING_LENGTH = 500;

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
		};

		if (optionsValidationError) {
			return {
				message: () => {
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

		assertAcyclicPartialInput(actual);
		assertAcyclicPartialInput(expected);

		// Extract only the expected fields from actual for comparison
		const actualSubset = extractMatchingStructure(actual, expected, extractionState, "$");
		const comparison = compareExtractedSubset(this.utils, actualSubset, expected);
		const finalComparison = applyExtractionStateConstraints(comparison, extractionState);

		const message = (): string => {
			const hint = this.utils.matcherHint(assertionName, undefined, undefined, {
				isNot: this.isNot,
			});

			if (finalComparison.pass && this.isNot) {
				return (
					hint +
					"\n\n" +
					"Expected value to not partially match:\n" +
					this.utils.printExpected(expected) +
					"\n\n" +
					"Received:\n" +
					this.utils.printReceived(actual)
				);
			}

			if (!finalComparison.pass && !this.isNot) {
				if (extractionState.arrayReports.length > 0) {
					return buildArrayFailureMessage(this, hint, expected, actualSubset, extractionState);
				}

				return `${hint} // partial match (${extractionState.arrayMode})\n\n${finalComparison.comparisonError}`;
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

function keyPath(path: string, key: PropertyKey): string {
	return `${path}.${String(key)}`;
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
	}>;
};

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

function formatExpectedValue(value: unknown): string {
	try {
		return JSON.stringify(value);
	} catch {
		return String(value);
	}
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
			"Expected key explicitly set to undefined is missing in actual value. In toEqualPartially, explicit undefined requires key presence.";
	}

	return { pass, comparisonError };
}

function createIsolatedExtractionState(state: ExtractionState): ExtractionState {
	return {
		allArrayItemsMatchedOneToOne: true,
		allExplicitUndefinedKeysExist: true,
		requireExplicitUndefinedKeyPresence: state.requireExplicitUndefinedKeyPresence,
		arrayMode: state.arrayMode,
		arrayMismatchDetails: [],
		arrayReports: [],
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
	const match = suffix.match(/^\[(\d+)\](?:\.|$)/);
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

	const lastDotIndex = path.lastIndexOf(".");
	return lastDotIndex === -1 ? path : path.slice(lastDotIndex + 1);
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

	if (item.nestedMismatchPath) {
		return `${baseMessage}; failure continues at ${item.nestedMismatchPath}.`;
	}

	if (item.diagnosticActualIndex !== undefined) {
		return `${baseMessage}; closest candidate was actual[${item.diagnosticActualIndex}].`;
	}

	return `${baseMessage}; no close match was found.`;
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
	item: ArrayMatchReport["unmatchedExpectedItems"][number],
	mismatchPath: string,
	state: ExtractionState,
): string {
	const failingItemPath = mismatchPath;
	const route = buildFailureRoute(state, report.path);
	const sections = [
		`First failing path: ${failingItemPath}`,
		`Failing array: ${report.path} (ArrayMatchMode: ${report.mode})`,
	];

	const routeText = formatFailureRoute(route);
	if (routeText) {
		sections.push(`Match route:\n${indentBlock(routeText)}`);
	}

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
		sections.push(
			formatArraySectionItem(
				"Received array",
				formatReceivedArrayPreview(matcherState, report.actual, MAX_RECEIVED_ARRAY_LINES),
			),
		);
	}

	return sections.join("\n\n");
}

function isOutsideArrays(state: ExtractionState, mismatchPath: string | undefined): boolean {
	return (
		mismatchPath !== undefined && !state.arrayReports.some((report) => pathOwnsMismatch(report.path, mismatchPath))
	);
}

function buildArrayFailureMessage(
	matcherState: ExpectMatcherState,
	hint: string,
	expected: unknown,
	actualSubset: unknown,
	state: ExtractionState,
): string {
	const sections = [`${hint} // partial match (${state.arrayMode})`];
	const primaryFailure = findPrimaryFailure(state, actualSubset, expected);

	if (primaryFailure) {
		sections.push(
			formatPrimaryArrayFailure(
				matcherState,
				primaryFailure.report,
				primaryFailure.item,
				primaryFailure.mismatchPath,
				state,
			),
		);

		const primaryCallLogEntries = primaryFailure.report.unmatchedExpectedItems.map((item) =>
			formatCallLogEntry(primaryFailure.report, item),
		);
		const relevantDetails = getRelevantMismatchDetails(state, primaryFailure.report.path).filter(
			(detail) => !detail.startsWith("Unmatched expected index "),
		);
		const callLogEntries = [...primaryCallLogEntries, ...relevantDetails];
		if (callLogEntries.length > 0) {
			sections.push(`Call log:\n${indentBlock(callLogEntries.map((detail) => `- ${detail}`).join("\n"))}`);
		}
	} else if (isOutsideArrays(state, findFirstMismatchPath(actualSubset, expected, "$"))) {
		// A plain field differs (arrays may fail too): the regular diff shows that field.
		sections.push(matcherState.utils.printDiffOrStringify(expected, actualSubset, "Expected", "Received", true));

		if (state.arrayMismatchDetails.length > 0) {
			sections.push(`Call log:\n${indentBlock(state.arrayMismatchDetails.map((detail) => `- ${detail}`).join("\n"))}`);
		}
	} else {
		sections.push(formatArraySectionItem("Expected", matcherState.utils.printExpected(expected)));
		sections.push(formatArraySectionItem("Received partial", matcherState.utils.printReceived(actualSubset)));

		if (state.arrayMismatchDetails.length > 0) {
			sections.push(`Call log:\n${indentBlock(state.arrayMismatchDetails.map((detail) => `- ${detail}`).join("\n"))}`);
		}
	}

	return sections.join("\n\n");
}

function checkArrayLengthForMode(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): void {
	if (
		(state.arrayMode === "exactLength" || state.arrayMode === "exactOrder") &&
		actualArray.length !== expectedArray.length
	) {
		state.allArrayItemsMatchedOneToOne = false;
		pushArrayMismatchDetail(
			state,
			`Array length mismatch at ${path}: expected ${expectedArray.length}, received ${actualArray.length}.`,
		);
	}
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

	for (let expectedIndex = 0; expectedIndex < expectedArray.length; expectedIndex++) {
		const expectedItem = expectedArray[expectedIndex];
		for (let actualIndex = 0; actualIndex < actualArray.length; actualIndex++) {
			const actualItem = actualArray[actualIndex];
			if (!isStructuredValue(actualItem) && !isStructuredValue(expectedItem) && !Object.is(actualItem, expectedItem))
				continue;
			const pairState = createIsolatedExtractionState(state);
			const extractedItem = extractMatchingStructure(actualItem, expectedItem, pairState, `${path}[${expectedIndex}]`);
			if (
				!isEqual(extractedItem, expectedItem) ||
				!pairState.allArrayItemsMatchedOneToOne ||
				!pairState.allExplicitUndefinedKeysExist
			) {
				continue;
			}
			candidateActualIndexesByExpected[expectedIndex].push(actualIndex);
			extractedByPair[expectedIndex][actualIndex] = extractedItem;
			pairStateByExpectedAndActual[expectedIndex][actualIndex] = pairState;
		}
	}

	return { candidateActualIndexesByExpected, extractedByPair, pairStateByExpectedAndActual };
}

function assignExpectedToActual(candidateActualIndexesByExpected: number[][], actualLength: number): number[] {
	const expectedOrder = candidateActualIndexesByExpected
		.map((_, index) => index)
		.sort((a, b) => candidateActualIndexesByExpected[a].length - candidateActualIndexesByExpected[b].length);

	const assignedExpectedByActual = Array<number>(actualLength).fill(-1);
	const assignedActualByExpected = Array<number>(candidateActualIndexesByExpected.length).fill(-1);

	const tryAssign = (expectedIndex: number, seenActualIndexes: boolean[]): boolean => {
		for (const actualIndex of candidateActualIndexesByExpected[expectedIndex]) {
			if (seenActualIndexes[actualIndex]) {
				continue;
			}
			seenActualIndexes[actualIndex] = true;

			const previousExpectedIndex = assignedExpectedByActual[actualIndex];
			if (previousExpectedIndex === -1 || tryAssign(previousExpectedIndex, seenActualIndexes)) {
				assignedExpectedByActual[actualIndex] = expectedIndex;
				assignedActualByExpected[expectedIndex] = actualIndex;
				return true;
			}
		}

		return false;
	};

	for (const expectedIndex of expectedOrder) {
		tryAssign(expectedIndex, Array<boolean>(actualLength).fill(false));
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

		return diagnosticItem;
	});

	return extractedArray;
}

function buildBestArraySubsetForExpected(
	actualArray: unknown[],
	expectedArray: unknown[],
	state: ExtractionState,
	path: string,
): unknown[] {
	checkArrayLengthForMode(actualArray, expectedArray, state, path);

	if (state.arrayMode === "exactOrder") {
		return buildExactOrderArraySubset(actualArray, expectedArray, state, path);
	}

	return buildSubsetModeArraySubset(actualArray, expectedArray, state, path);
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
			} else if (state.requireExplicitUndefinedKeyPresence && expected[key] === undefined) {
				state.allExplicitUndefinedKeysExist = false;
			}
			// Define rather than assign: assigning an own "__proto__" key would set the prototype instead.
			Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
		}
		return result;
	}

	// For primitives and special objects, return as-is
	return actual;
}

/** Cyclic partial structures are unsupported; shared non-cyclic references are valid. */
function assertAcyclicPartialInput(
	value: unknown,
	active = new WeakSet<object>(),
	checked = new WeakSet<object>(),
): void {
	if ((!Array.isArray(value) && !isPlainObject(value)) || (value && "$$typeof" in value)) return;
	if (active.has(value)) throw new TypeError("toEqualPartially does not support circular objects or arrays.");
	if (checked.has(value)) return;
	active.add(value);
	for (const child of Object.values(value)) assertAcyclicPartialInput(child, active, checked);
	active.delete(value);
	checked.add(value);
}
