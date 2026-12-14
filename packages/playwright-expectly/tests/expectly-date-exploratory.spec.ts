import { expect, test } from "@playwright/test";

import { expectlyDate } from "../src/expectly-date";

test.describe("UTC offsets with minutes over 59", () => {
	const overflowing = "2024-01-01T10:00:00+05:99";

	test("are not valid ISO date-times", () => {
		expectlyDate(overflowing).not.toBeValidISODateTime();
		expectlyDate("2024-01-01T10:00:00+05:59").toBeValidISODateTime();
	});

	test("are rejected when parsed", () => {
		expect(() => expectlyDate(overflowing).toBeSameInstant("2024-01-01T03:21:00Z")).toThrow();
		expect(() => expectlyDate("2024-01-01T10:00:00+05:00").toHaveOffset("+05:99")).toThrow();
	});

	test("are rejected as a timeZone option and as an annotation", () => {
		expect(() => expectlyDate("2024-01-01T10:00:00Z").toBeSameDay("2024-01-01", { timeZone: "+05:99" })).toThrow();
		expect(() => expectlyDate("2024-01-01T10:00:00+05:00[+05:99]").toBeSameDay("2024-01-01")).toThrow();
		expectlyDate("2024-01-01T10:00:00Z").toBeSameDay("2024-01-01", { timeZone: "+05:30" });
	});
});

test.describe("ranges ending on a whole-day date", () => {
	test("accept a start earlier on the same day", () => {
		expectlyDate("2026-10-31T18:00:00Z").toBeBetween("2026-10-31T12:00:00Z", "2026-10-31", { timeZone: "UTC" });
		expectlyDate(["2026-10-31T18:00:00Z"]).toHaveDatesWithinRange("2026-10-31T12:00:00Z", "2026-10-31", {
			timeZone: "UTC",
		});
	});

	test("still reject a start after the end day", () => {
		expect(() =>
			expectlyDate("2026-11-01T18:00:00Z").toBeBetween("2026-11-01T12:00:00Z", "2026-10-31", { timeZone: "UTC" }),
		).toThrow("Invalid range");
	});
});

test.describe("calendar gaps with conflicting zones", () => {
	const amsterdam = "2026-10-24T12:00:00+02:00[Europe/Amsterdam]";
	const tokyo = "2026-10-25T20:00:00+09:00[Asia/Tokyo]";

	test("throw in either argument order instead of letting the order decide", () => {
		for (const values of [
			[amsterdam, tokyo],
			[tokyo, amsterdam],
		]) {
			expect(() => expectlyDate(values).toHaveMaximumDateGap({ days: 1 })).toThrow("timeZone");
			expect(() => expectlyDate(values).toHaveDateRange({ days: 1 })).toThrow("timeZone");
			expect(() => expectlyDate(values).toHaveDateGapsLargerThan({ days: 1 })).toThrow("timeZone");
		}
	});

	test("are compared once a zone is given", () => {
		expectlyDate([amsterdam, tokyo]).toHaveMaximumDateGap({ days: 2 }, { timeZone: "UTC" });
		expectlyDate([tokyo, amsterdam]).toHaveMaximumDateGap({ days: 2 }, { timeZone: "UTC" });
	});
});

test.describe("toBeTruncatedTo in a DST gap", () => {
	test("does not pass when the floor falls into a skipped half hour", () => {
		// Lord Howe skips 02:00-02:30 on 2026-10-04, so 02:30 is not on an hour boundary.
		expectlyDate("2026-10-04T02:30:00+11:00[Australia/Lord_Howe]").not.toBeTruncatedTo("hour");
		expectlyDate("2026-10-04T03:00:00+11:00[Australia/Lord_Howe]").toBeTruncatedTo("hour");
	});
});

test.describe("timeZone option without an absolute value", () => {
	test("throws for calendar matchers instead of being ignored", () => {
		expect(() => expectlyDate("2024-01-01").toBeSameDay("2024-01-01", { timeZone: "UTC" })).toThrow("timeZone");
		expect(() => expectlyDate("2024-01-01").toBeWeekday({ timeZone: "UTC" })).toThrow("timeZone");
		expect(() => expectlyDate(["2024-01-01", "2024-01-02"]).toHaveConsecutiveDates("day", { timeZone: "UTC" })).toThrow(
			"timeZone",
		);
		expect(() =>
			expectlyDate(["2024-01-01", "2024-01-02"]).toHaveUniqueDates({ ignoreTime: true, timeZone: "UTC" }),
		).toThrow("timeZone");
	});

	test("is still accepted when a value is absolute", () => {
		expectlyDate("2024-01-01T10:00:00Z").toBeSameDay("2024-01-01", { timeZone: "UTC" });
		expectlyDate("2024-01-01T10:00:00Z").toBeWeekday({ timeZone: "UTC" });
	});
});
