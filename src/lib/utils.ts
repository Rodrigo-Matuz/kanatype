import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names with `clsx`, then lets the later of any conflicting Tailwind classes win. */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}
