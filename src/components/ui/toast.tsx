import { useCallback, useEffect, useRef, useState } from "react";
import { Leaving, Presence } from "@/components/motion/Reveal";

/**
 * What `Toast` shows: the current message and its tone, or null when none is showing. `id` is
 * new for every message, so a repeated message appears again.
 */
export type ToastState = { id: number; message: string; tone: "success" | "error" } | null;

/** Shows a short message (see `useToast`); a page hands this to the components that need to say something. */
export type Notify = (message: string, tone?: "success" | "error") => void;

/** One short-lived message at a time; a new message replaces the current one. */
export function useToast(duration = 1800) {
	const [toast, setToast] = useState<ToastState>(null);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const nextId = useRef(0);

	const show = useCallback(
		(message: string, tone: "success" | "error" = "success") => {
			if (timer.current !== null) clearTimeout(timer.current);
			nextId.current += 1;
			setToast({ id: nextId.current, message, tone });
			timer.current = setTimeout(() => {
				timer.current = null;
				setToast(null);
			}, duration);
		},
		[duration],
	);

	useEffect(
		() => () => {
			if (timer.current !== null) clearTimeout(timer.current);
		},
		[],
	);

	return { toast, show };
}

/**
 * The live region is always mounted so screen readers announce each message; the visual
 * toast sits above the bottom safe area on phones and never blocks taps underneath. A message
 * rises in and fades out again (a main animation: it is how the app answers an action).
 */
export function Toast({ toast }: { toast: ToastState }) {
	return (
		<output className="toast-region" aria-live="polite">
			<Presence mode="popLayout">
				{toast && (
					<Leaving key={toast.id} as="span" className="toast" data-tone={toast.tone}>
						{toast.message}
					</Leaving>
				)}
			</Presence>
		</output>
	);
}
