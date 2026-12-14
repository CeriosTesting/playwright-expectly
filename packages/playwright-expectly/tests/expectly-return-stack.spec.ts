import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test } from "@playwright/test";

import type { ReportedStep, ReportedTest } from "../../../tests/common/return-stack/reporter";
import { withReturn } from "../src/expectly-return";

test("caught errors point to the matcher invocation and retain native details", async () => {
	const wrapped = withReturn(expect);
	const matcher = wrapped.pollAndReturn(() => 1, { timeout: 30, intervals: [1] }).toBe;
	const error = await matcher(2).catch((caught: unknown) => caught);
	expect(error).toBeInstanceOf(Error);
	const failure = error as Error & { matcherResult: unknown };
	expect(failure.stack).toContain("expectly-return-stack.spec.ts");
	expect(failure.stack).not.toContain("expectly-return.ts");
	expect(failure.message).toContain("Timeout 30ms");
	expect(failure.matcherResult).toBeDefined();
});

function allSteps(steps: ReportedStep[]): ReportedStep[] {
	return steps.flatMap((step) => [step, ...allSteps(step.steps)]);
}

function callLine(source: string[], title: string): number {
	const line = source.findIndex((text) => text.includes(`// call:${title}`)) + 1;
	expect(line).toBeGreaterThan(0);
	return line;
}

/**
 * Type-narrowing assertions report exactly like a native matcher: the native step,
 * located at the test's line, and errors (soft ones too) that start at that line.
 */
function checkTypedAssertionReports(reports: ReportedTest[], source: string[], casesFile: string): void {
	const stepTitles: Record<string, string> = {
		typed: 'Expect "toBeDefined"',
		"typed-not": 'Expect "not toBeNull"',
		"typed-soft": 'Expect "soft toBeDefined"',
	};
	for (const [title, stepTitle] of Object.entries(stepTitles)) {
		const report = reports.find((candidate) => candidate.title === title);
		const line = callLine(source, title);
		expect(report?.status, title).toBe("failed");
		expect(report?.errors, title).toHaveLength(1);
		const steps = report?.steps.filter((step) => step.category === "expect") ?? [];
		expect(steps.map((step) => step.title)).toEqual([stepTitle]);
		expect(steps[0].location, title).toEqual(expect.objectContaining({ file: casesFile, line }));
		for (const stack of [report?.errors[0].stack, steps[0].error?.stack]) {
			expect(
				stack?.split("\n").find((text) => text.trimStart().startsWith("at ")),
				title,
			).toContain(`cases.ts:${line}:`);
			expect(stack, title).not.toContain("expectly-return.ts");
			expect(stack, title).not.toContain("expectly-typed-assertion");
		}
		if (title === "typed-soft") {
			expect(report?.annotations).toEqual([{ type: "continued", description: "yes" }]);
		}
	}
}

test("reports failures and assertion boundaries at user call sites", () => {
	const testInfo = test.info();
	const fixtureDir = path.resolve(__dirname, "../../../tests/common/return-stack");
	const source = readFileSync(path.join(fixtureDir, "cases.ts"), "utf8").split("\n");
	const result = spawnSync(
		process.execPath,
		[require.resolve("@playwright/test/cli"), "test", "--config", path.join(fixtureDir, "playwright.config.ts")],
		{
			encoding: "utf8",
			timeout: 20_000,
			env: { ...process.env, EXPECTLY_STACK_OUTPUT: testInfo.outputPath("child-results") },
		},
	);
	expect(result.error, result.stderr).toBeUndefined();
	expect(result.status, result.stderr).toBe(1);
	const reports = JSON.parse(result.stdout) as ReportedTest[];
	expect(reports).toHaveLength(18);
	const casesFile = path.join(fixtureDir, "cases.ts");
	checkTypedAssertionReports(reports, source, casesFile);
	checkNativeReports(reports, source, casesFile);
	checkCallbackErrorReports(reports, source);
	checkUnlocatedReports(reports, source, casesFile);
	// Soft failures are recorded, the test continues, and the call resolves with what it has.
	const softReturns: Record<string, string> = { "soft-pass": "null", "soft-poll": "1", "soft-crash": "null" };
	for (const [title, returned] of Object.entries(softReturns)) {
		const report = reports.find((candidate) => candidate.title === title);
		expect(report?.errors, title).toHaveLength(1);
		expect(report?.annotations, title).toEqual([
			{ type: "returned", description: returned },
			{ type: "continued", description: "yes" },
		]);
	}
});

const INTERNAL_FILES = ["expectly-return.ts", "expectly-poll-and-return", "expectly-to-pass-and-return"];

function firstFrame(stack: string | undefined): string | undefined {
	return stack?.split("\n").find((text) => text.trimStart().startsWith("at "));
}

/**
 * Return-aware assertions report exactly like the native `expect.poll()` and `toPass()`: the native step,
 * with its native title, located at the test's line. Nothing in the report points into this package.
 */
function checkNativeReports(reports: ReportedTest[], source: string[], casesFile: string): void {
	const stepTitles: Record<string, string> = {
		regular: 'Expect "toBe"',
		poll: 'Expect "poll toBe"',
		negated: 'Expect "poll not toBe"',
		pass: 'Expect "toPass"',
		detached: 'Expect "poll toBe"',
		success: 'Expect "poll toBe"',
		"soft-pass": 'Expect "soft toPass"',
		"soft-poll": 'Expect "poll soft toBe"',
		message: "order is ready",
		"pass-message": "callback never passed",
	};
	for (const [title, stepTitle] of Object.entries(stepTitles)) {
		const report = reports.find((candidate) => candidate.title === title);
		const line = callLine(source, title);
		const topLevel = report?.steps.filter((step) => step.category !== "hook") ?? [];
		expect(
			topLevel.map((step) => [step.category, step.title]),
			title,
		).toEqual([["expect", stepTitle]]);
		expect(topLevel[0].location, title).toEqual(expect.objectContaining({ file: casesFile, line }));
		for (const step of allSteps(topLevel)) {
			expect(step.category, title).toBe("expect");
			expect(step.location?.file, title).toBe(casesFile);
			expectNothingInternal(step.error?.stack, title);
		}
		expect(report?.status, title).toBe(title === "success" ? "passed" : "failed");
		expect(report?.errors, title).toHaveLength(title === "success" ? 0 : 1);
		for (const error of report?.errors ?? []) {
			expect(firstFrame(error.stack), title).toContain(`cases.ts:${line}:`);
			expectNothingInternal(error.stack, title);
		}
	}
}

function expectNothingInternal(stack: string | undefined, title: string): void {
	for (const internal of INTERNAL_FILES) expect(stack ?? "", title).not.toContain(internal);
}

/** An error that the callback itself throws keeps its own stack, as with the native `expect.poll()`. */
function checkCallbackErrorReports(reports: ReportedTest[], source: string[]): void {
	const crashLine = source.findIndex((text) => text.includes("// crash-line")) + 1;
	expect(crashLine).toBeGreaterThan(0);
	for (const title of ["crash", "soft-crash"]) {
		const report = reports.find((candidate) => candidate.title === title);
		expect(report?.status, title).toBe("failed");
		expect(report?.errors, title).toHaveLength(1);
		expect(report?.errors[0].message, title).toContain("Cannot read properties of undefined");
		expect(firstFrame(report?.errors[0].stack), title).toContain(`cases.ts:${crashLine}:`);
		expect(report?.errors[0].location?.line, title).toBe(crashLine);
		expect(report?.errors[0].stack, title).toContain(`cases.ts:${callLine(source, title)}:`);
		const step = report?.steps.find((candidate) => candidate.category === "expect");
		expect(step?.location?.line, title).toBe(callLine(source, title));
	}
}

/**
 * Without the Playwright package location, return-aware assertions are boxed steps at the test's line, and
 * errors are moved there, so the failure still points at the call.
 */
function checkUnlocatedReports(reports: ReportedTest[], source: string[], casesFile: string): void {
	for (const title of ["unlocated-poll", "unlocated-pass", "unlocated-typed"]) {
		const report = reports.find((candidate) => candidate.title === title);
		const line = callLine(source, title);
		expect(report?.status, title).toBe("failed");
		expect(firstFrame(report?.errors[0].stack), title).toContain(`cases.ts:${line}:`);
		expect(report?.errors[0].stack, title).not.toContain("expectly-return.ts");
		if (title === "unlocated-typed") continue;
		const boundary = report?.steps.find((step) => step.category === "test.step");
		expect(boundary?.location, title).toEqual(expect.objectContaining({ file: casesFile, line }));
		for (const step of allSteps(report?.steps ?? [])) {
			if (step.error?.stack) expect(step.error.stack, title).not.toContain("expectly-return.ts");
		}
	}
}
