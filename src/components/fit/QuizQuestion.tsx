import { cn } from "cn";
import type { KeyboardEvent, RefObject } from "react";
import { type FitSearch, fitInputs } from "#/lib/fit";
import {
	canAdvance,
	QUIZ_STEPS,
	type QuestionScreen,
	type QuizField,
	type QuizStep,
} from "#/lib/fitQuiz";
import type { FieldEntry } from "#/lib/numberEntry";
import { BudgetField, ModelPicker, UsageField } from "./QuizFields";
import { useQuestionFocus } from "./useQuestionFocus";

/** Each question's wording, and the hint under it. */
const QUESTIONS = {
	models: {
		title: "Which models do you use?",
		hint: "Pick all that apply, or let each plan run its own flagship.",
	},
	usage: {
		title: "How much do you use them in a week?",
		hint: "In API-priced dollars, as ccusage reports them, or in benchmark tasks.",
	},
	budget: {
		title: "Is there a most you'd pay a month?",
		hint: "Optional. Plans above it are set aside.",
	},
} satisfies Record<QuizStep, { title: string; hint: string }>;

/**
 * One question of the plan-fit quiz. Enter or Next moves on, unless a field
 * holds no answer, which it points the visitor to; Back returns to the
 * previous question, or to the result when there is one to return to.
 */
export function QuizQuestion({
	screen,
	benchmarkName,
	backLabel,
	onAnswer,
	onEntry,
	onBack,
	onNext,
}: {
	screen: QuestionScreen;
	benchmarkName: string;
	/** Null hides Back, on a first question with nothing to go back to. */
	backLabel: string | null;
	onAnswer: (patch: Partial<FitSearch>) => void;
	onEntry: (field: QuizField, entry: FieldEntry) => void;
	onBack: () => void;
	onNext: () => void;
}) {
	const { index } = screen;
	const step = QUIZ_STEPS[index];
	const { fieldsetRef, legendRef, stepped } = useQuestionFocus(step, index);
	return (
		// Not a fix, a design call: progress is client state (finished answers reach
		// the URL), so a no-JavaScript submit has nothing to post; the handler advances it.
		// oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, react-doctor/no-prevent-default -- Enter from the focused question heading submits, as it does from the fields; the controls inside stay native
		<form
			onKeyDown={submitOnEnter}
			onSubmit={(event) => {
				event.preventDefault();
				advance(screen, fieldsetRef.current, onNext);
			}}
		>
			<Question
				key={index}
				ref={fieldsetRef}
				legendRef={legendRef}
				stepped={stepped}
				screen={screen}
				benchmarkName={benchmarkName}
				onAnswer={onAnswer}
				onEntry={onEntry}
			/>
			<QuizNav
				backLabel={backLabel}
				nextLabel={index === QUIZ_STEPS.length - 1 ? "See my plan" : "Next"}
				onBack={onBack}
			/>
		</form>
	);
}

/** Moves on, or takes the visitor to a field that holds no answer. */
function advance(
	screen: QuestionScreen,
	fieldset: HTMLFieldSetElement | null,
	onNext: () => void,
) {
	if (canAdvance(screen)) {
		onNext();
		return;
	}
	fieldset?.querySelector<HTMLInputElement>("[aria-invalid]")?.focus();
}

function Question({
	ref,
	legendRef,
	stepped,
	...body
}: {
	ref: RefObject<HTMLFieldSetElement | null>;
	legendRef: RefObject<HTMLLegendElement | null>;
	stepped: boolean;
	screen: QuestionScreen;
	benchmarkName: string;
	onAnswer: (patch: Partial<FitSearch>) => void;
	onEntry: (field: QuizField, entry: FieldEntry) => void;
}) {
	return (
		<fieldset
			ref={ref}
			className={cn("flex flex-col", QUESTION_HEIGHT, stepped && STEP_IN)}
		>
			<QuestionLegend legendRef={legendRef} index={body.screen.index} />
			<QuestionBody {...body} />
		</fieldset>
	);
}

function QuestionLegend({
	legendRef,
	index,
}: {
	legendRef: RefObject<HTMLLegendElement | null>;
	index: number;
}) {
	const { title, hint } = QUESTIONS[QUIZ_STEPS[index]];
	return (
		<legend
			ref={legendRef}
			tabIndex={-1}
			className="mb-5 flex flex-col outline-none"
		>
			<QuizProgress index={index} />
			<span className="mt-3 text-20md leading-7 font-medium text-balance sm:text-22md">
				{title}
			</span>
			<span className="mt-1 text-13md text-muted">{hint}</span>
		</legend>
	);
}

/**
 * Room for the tallest question, the models with two share fields, so Next
 * stays put and the charts below hold still from one question to the next.
 * From lg the charts share the screen with the quiz. With "More models" closed
 * and two models picked from it, the options fill four rows at lg and three
 * from xl. More picks or an open list grow the question.
 */
const QUESTION_HEIGHT = "lg:min-h-[390px] xl:min-h-[338px]";

/** A question slides up into place after a step; still where motion is off. */
const STEP_IN =
	"transition-[opacity,translate] duration-200 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none";

/**
 * Enter moves on from anywhere in a question, a focused heading or number
 * field included; on a button it presses the button.
 */
function submitOnEnter(event: KeyboardEvent<HTMLFormElement>) {
	const pressesButton = event.target instanceof HTMLButtonElement;
	if (event.key !== "Enter" || pressesButton || event.nativeEvent.isComposing)
		return;
	event.preventDefault();
	event.currentTarget.requestSubmit();
}

/** "1 of 3" beside a slim bar of the questions, the reached ones filled. */
function QuizProgress({ index }: { index: number }) {
	return (
		<span className="flex items-center gap-3 text-12md text-subtle tabular-nums">
			{index + 1} of {QUIZ_STEPS.length}
			<ProgressBar index={index} />
		</span>
	);
}

function ProgressBar({ index }: { index: number }) {
	return (
		<span aria-hidden="true" className="flex gap-1">
			{QUIZ_STEPS.map((step, i) => (
				<span
					key={step}
					className={cn(
						"h-0.5 w-5 rounded-full transition-colors",
						i <= index ? "bg-fg/70" : "bg-grid",
					)}
				/>
			))}
		</span>
	);
}

function QuestionBody({
	screen,
	benchmarkName,
	onAnswer,
	onEntry,
}: {
	screen: QuestionScreen;
	benchmarkName: string;
	onAnswer: (patch: Partial<FitSearch>) => void;
	onEntry: (field: QuizField, entry: FieldEntry) => void;
}) {
	const inputs = fitInputs(screen.draft);
	const { invalid } = screen;
	const step = QUIZ_STEPS[screen.index];
	switch (step) {
		case "models":
			return (
				<ModelPicker
					inputs={inputs}
					invalid={invalid}
					onChange={onAnswer}
					onEntry={onEntry}
				/>
			);
		case "usage":
			return (
				<UsageField
					inputs={inputs}
					invalid={invalid}
					benchmarkName={benchmarkName}
					onChange={onAnswer}
					onEntry={onEntry}
				/>
			);
		case "budget":
			return (
				<BudgetField
					budget={inputs.budget}
					invalid={invalid}
					onEntry={onEntry}
				/>
			);
		default:
			return step satisfies never;
	}
}

function QuizNav({
	backLabel,
	nextLabel,
	onBack,
}: {
	backLabel: string | null;
	nextLabel: string;
	onBack: () => void;
}) {
	return (
		<div className="mt-7 flex items-center gap-5">
			<button
				type="submit"
				className="min-h-11 rounded-sm border border-fg/60 px-5 text-14md font-medium text-fg transition-colors hover:border-fg hover:bg-fg/5"
			>
				{nextLabel}
			</button>
			{backLabel && (
				<button
					type="button"
					onClick={onBack}
					className="min-h-11 text-13md text-muted hover:text-fg"
				>
					{backLabel}
				</button>
			)}
			<span aria-hidden="true" className="text-12md text-subtle max-lg:hidden">
				or press Enter
			</span>
		</div>
	);
}
