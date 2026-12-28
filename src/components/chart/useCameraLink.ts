import { useEffect, useEffectEvent, useState } from "react";
import { soon } from "#/components/week/useWeekFit";
import { type Angles, cameraAngles, cameraParam } from "./projection";

/** The camera angle a link holds, and how to rewrite it. */
export type CameraLink = {
	linked: string | undefined;
	write: (camera: string | undefined) => void;
};

/** A turn made on the page, and whether it has been sent to the URL. */
type Turn = { angles: Angles; written: boolean };

/** The turn made on the page, dropped once the link moves on from it. */
function useTurn(linked: string | undefined) {
	const [turn, setTurn] = useState<Turn | null>(null);
	const [seen, setSeen] = useState(linked);
	if (linked !== seen) {
		setSeen(linked);
		// A turn not yet written stays. A written one goes when the link differs.
		if (turn?.written && cameraParam(turn.angles) !== linked) setTurn(null);
	}
	return [turn, setTurn] as const;
}

/**
 * The camera angle on screen: the link's, with the visitor's turns on top. The
 * URL takes a turn once it rests, and keeps it only to the degree, so the
 * angle on screen stays as turned.
 */
export function useCameraLink({ linked, write }: CameraLink) {
	const [turn, setTurn] = useTurn(linked);
	const send = useEffectEvent((angles: Angles) => {
		setTurn({ angles, written: true });
		write(cameraParam(angles));
	});
	useEffect(() => {
		if (!turn || turn.written) return undefined;
		return soon(() => send(turn.angles));
	}, [turn]);
	return {
		angles: turn?.angles ?? cameraAngles(linked),
		turnTo: (angles: Angles) => setTurn({ angles, written: false }),
	};
}
