import { expectly, withReturn } from "@cerios/playwright-expectly";
import type { PartialExpectation, WithReturn } from "@cerios/playwright-expectly";
import { expectlyFuzzy } from "@cerios/playwright-expectly-fuzzy";
import { expect as baseExpect, mergeExpects } from "@playwright/test";

// Regression guard: exported `expectly` must remain merge-compatible with Playwright's base expect.
const expect = mergeExpects(baseExpect, expectly);

expect([1, 2, 3]).toHaveLength(3);
expect("user@example.com").toBeValidEmail();

// Regression guard: Playwright's numeric `toBeCloseTo` keeps its own signature, and the Date
// matcher is only available as `toBeDateCloseTo`.
expect(0.1 + 0.2).toBeCloseTo(0.3);
expect(0.1 + 0.2).toBeCloseTo(0.3, 5);
expect(new Date()).toBeDateCloseTo(new Date(), { seconds: 1 });
// @ts-expect-error - Dates are not accepted by Playwright's numeric `toBeCloseTo`.
expect(new Date()).toBeCloseTo(new Date(), { seconds: 1 });

// Type-narrowing assertions on a merged expect with the fuzzy package and a user's own matchers.
// `WithReturn<typeof merged>` is the explicit annotation TS2775 asks for, without listing matcher types.
const userExpect = baseExpect.extend({
	toExceed(received: number, minimum: number): { pass: boolean; message: () => string } {
		return { pass: received > minimum, message: () => "expected a larger number" };
	},
});
const merged = mergeExpects(baseExpect, expectly, expectlyFuzzy, userExpect);
const narrowingExpect: WithReturn<typeof merged> = withReturn(merged);

narrowingExpect(2).toExceed(1);
narrowingExpect("hello world").toMatchFuzzy("world hello");
narrowingExpect("user@example.com").toBeValidEmail();
// @ts-expect-error - Registered matchers keep their argument types.
narrowingExpect(2).toExceed("1");

function checkMergedNarrowing(name: string | null | undefined): string {
	narrowingExpect.toBeDefined(name);
	narrowingExpect.not.toBeNull(name);
	return name;
}

function checkMergedSoftDoesNotNarrow(name: string | undefined): string {
	narrowingExpect.soft.toBeDefined(name);
	// @ts-expect-error - Soft assertions do not narrow.
	return name;
}

// `toEqualPartially` types its expected value as a partial of the received value, so that an editor can
// suggest the keys. That is a suggestion only: every other expected value must keep compiling.
type PartialUser = { id: number; name: string; address: { city: string; zip: string }; tags: string[] };

function checkPartialExpectationTypes(user: PartialUser, userList: PartialUser[], untyped: unknown): void {
	expect(user).toEqualPartially({ name: "Alice", address: { city: "Utrecht" } });
	expect(userList).toEqualPartially([{ id: 1, tags: ["a"] }]);
	expect(user).not.toEqualPartially({ name: "Bob" }, { arrayMode: "exactOrder" });

	// Asymmetric matchers, other shapes, other types, null and undefined stay accepted.
	expect(user).toEqualPartially({ id: baseExpect.any(Number), address: baseExpect.objectContaining({ zip: "1" }) });
	expect(user).toEqualPartially({ unknownKey: 1 });
	expect(user).toEqualPartially({ id: "1" });
	expect(user).toEqualPartially("text");
	expect(user).toEqualPartially(null);
	expect(user).toEqualPartially(undefined);
	expect(userList).toEqualPartially({ length: 1 });
	expect(untyped).toEqualPartially({ anything: [1, "two"] });
	expect(JSON.parse("{}")).toEqualPartially({ anything: 1 });
	// An expected value typed unknown, any or as a type parameter is accepted as well.
	expect(user).toEqualPartially(untyped);
	expect(user).toEqualPartially(JSON.parse("{}"));
	const checkGeneric = <TExpected>(expected: TExpected): void => expect(user).toEqualPartially(expected);
	checkGeneric({ id: 1 });
	// @ts-expect-error - Options keep their own type.
	expect(user).toEqualPartially({ name: "Alice" }, { arrayMode: "sorted" });

	// The exported type is the strict shape: use it to declare an expected value with checked keys.
	const expectedUsers: PartialExpectation<PartialUser[]> = [{ address: { zip: "1234" } }, { tags: [] }];
	const expectedReadonly: PartialExpectation<readonly PartialUser[]> = expectedUsers;
	// @ts-expect-error - A value of the wrong type is rejected by the strict shape.
	const wrongValue: PartialExpectation<PartialUser> = { id: "1" };
	// @ts-expect-error - So is a key that the received type does not have.
	const wrongKey: PartialExpectation<PartialUser> = { nickname: "Al" };
	// Dates and other leaf values are kept whole.
	const expectedEvent: PartialExpectation<{ at: Date; pattern: RegExp; count: bigint }> = { at: new Date(0) };

	expect(userList).toEqualPartially(expectedUsers);
	void [expectedReadonly, wrongValue, wrongKey, expectedEvent];
}

void [checkMergedNarrowing, checkMergedSoftDoesNotNarrow, checkPartialExpectationTypes];
