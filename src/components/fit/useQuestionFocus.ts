import { useEffect, useRef, useState } from "react";
import type { QuizStep } from "#/lib/fitQuiz";

/**
 * Moves focus into the question when the visitor moves to another one: the
 * amount or budget field, selected so typing replaces it, or the heading, so a
 * screen reader reads it out. Not on the first render, which would pull the
 * page to the section on load; `stepped` says the visitor has moved, so only
 * then does a question animate in.
 */
export function useQuestionFocus(step: QuizStep, index: number) {
	const fieldsetRef = useRef<HTMLFieldSetElement>(null);
	const legendRef = useRef<HTMLLegendElement>(null);
	const shown = useRef(index);
	const [first] = useState(index);
	const [stepped, setStepped] = useState(false);
	// Known while rendering, so the next question mounts with its transition.
	if (!stepped && index !== first) setStepped(true);
	useEffect(() => {
		if (shown.current === index) return;
		shown.current = index;
		// The models' share fields are a follow-up, not the question.
		const field =
			step === "models" ? null : fieldsetRef.current?.querySelector("input");
		const target = field ?? legendRef.current;
		target?.focus({ preventScroll: true });
		field?.select();
	}, [step, index]);
	return { fieldsetRef, legendRef, stepped };
}
