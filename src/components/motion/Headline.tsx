import * as m from "motion/react-m";
import { useAllowed } from "@/components/motion/context";

/**
 * A page's `<h1>`. At full motion its words rise into place one after another; otherwise it is a
 * plain heading. The words stay ordinary text in one heading, separated by spaces, so reading it
 * aloud or selecting it works as it does for any heading.
 */
export function Headline({ children, className }: { children: string; className?: string }) {
	const lively = useAllowed("extra");
	if (!lively) return <h1 className={className}>{children}</h1>;
	const words = children.split(" ");
	return (
		<m.h1
			className={className}
			initial="hidden"
			animate="shown"
			variants={{
				hidden: {},
				shown: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
			}}
		>
			{words.map((word, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: the words of one fixed title
				<span key={index}>
					<m.span
						style={{ display: "inline-block" }}
						variants={{
							hidden: { opacity: 0, y: "0.45em" },
							shown: {
								opacity: 1,
								y: 0,
								transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
							},
						}}
					>
						{word}
					</m.span>
					{index < words.length - 1 ? " " : null}
				</span>
			))}
		</m.h1>
	);
}
