import { animate, useMotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect } from "react";
import { useAllowed } from "@/components/motion/context";

/**
 * A figure that counts up from zero to `value` the first time it is shown (full motion only), and
 * to the new figure when it changes. `format` turns the running number into the text to show, so
 * the figure reads the way the rest of the page does (thousands separators, decimals).
 */
export function CountUp({
	value,
	format = String,
}: {
	value: number;
	format?: (value: number) => string;
}) {
	const lively = useAllowed("extra");
	const shown = useMotionValue(0);
	const text = useTransform(shown, (current) => format(current));
	useEffect(() => {
		if (!lively) return;
		const controls = animate(shown, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
		return () => controls.stop();
	}, [lively, value, shown]);
	if (!lively) return <>{format(value)}</>;
	return <m.span>{text}</m.span>;
}
