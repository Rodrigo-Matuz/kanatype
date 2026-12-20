import * as m from "motion/react-m";
import type { SVGProps } from "react";
import { useAllowed } from "@/components/motion/context";

/** A chart line that draws itself from its start to its end when it first appears (full motion only). */
export function DrawnLine(props: SVGProps<SVGPolylineElement>) {
	const lively = useAllowed("extra");
	if (!lively) return <polyline {...props} />;
	const { points, className, fill } = props;
	return (
		<m.polyline
			points={points}
			className={className}
			fill={fill}
			initial={{ pathLength: 0, opacity: 0 }}
			animate={{ pathLength: 1, opacity: 1 }}
			transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
		/>
	);
}
