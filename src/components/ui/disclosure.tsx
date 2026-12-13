import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A closed-by-default section the reader opens with its title. A triangle (a chevron) turns from
 * pointing right to pointing down when it is open. Built on the native `<details>`, so the
 * keyboard, the screen reader and the browser's own find-in-page work without extra code.
 */
export function Disclosure({
	title,
	icon,
	className,
	children,
}: {
	title: ReactNode;
	icon?: ReactNode;
	className?: string;
	children: ReactNode;
}) {
	return (
		<details className={cn("disclosure", className)}>
			<summary>
				<ChevronRight className="disclosure-chevron" aria-hidden="true" size={18} />
				{icon}
				<span>{title}</span>
			</summary>
			<div className="disclosure-body">{children}</div>
		</details>
	);
}
