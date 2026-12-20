import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/Reveal";

/**
 * One tile of the Results page: a label, then either a figure with a line under it, or (when there
 * is too little data for a figure) just the line saying how much more is needed. It belongs inside
 * a `<dl className="results-tiles">`.
 */
export function ResultTile(
	props: { label: ReactNode } & (
		| { value: ReactNode; sub: ReactNode; thin?: never }
		| { thin: ReactNode; value?: never; sub?: never }
	),
) {
	return (
		<Reveal inView lift className="results-tile">
			<dt>{props.label}</dt>
			{props.thin !== undefined ? (
				<dd className="results-sub results-thin">{props.thin}</dd>
			) : (
				<>
					<dd className="results-value">{props.value}</dd>
					<dd className="results-sub">{props.sub}</dd>
				</>
			)}
		</Reveal>
	);
}
