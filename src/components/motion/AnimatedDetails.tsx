import * as m from "motion/react-m";
import { type ReactNode, useState } from "react";
import { useAllowed } from "@/components/motion/context";

/**
 * A `<details>` that opens and closes by growing and shrinking in height, at full motion. At the
 * other levels it is the plain native element (opens and closes at once). Either way it is a real
 * `<details>` with a `<summary>`, so the keyboard and screen readers work as they do for any other.
 */
export function AnimatedDetails({
	className,
	summary,
	children,
}: {
	className?: string;
	summary: ReactNode;
	children: ReactNode;
}) {
	const lively = useAllowed("extra");
	// `wanted` is what the reader asked for; `shown` is the native `open` attribute, which stays on
	// until the closing animation has finished so the content is still there while it shrinks.
	const [wanted, setWanted] = useState(false);
	const [shown, setShown] = useState(false);

	if (!lively) {
		return (
			<details className={className}>
				<summary>{summary}</summary>
				{children}
			</details>
		);
	}
	return (
		<details className={className} open={shown}>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: a <summary> is natively interactive; the click only holds back the native toggle so the height can animate first */}
			<summary
				onClick={(event) => {
					event.preventDefault();
					if (wanted) {
						setWanted(false);
					} else {
						setShown(true);
						setWanted(true);
					}
				}}
			>
				{summary}
			</summary>
			<m.div
				initial={false}
				animate={wanted ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
				transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
				style={{ overflow: "hidden" }}
				onAnimationComplete={() => {
					if (!wanted) setShown(false);
				}}
			>
				{children}
			</m.div>
		</details>
	);
}
