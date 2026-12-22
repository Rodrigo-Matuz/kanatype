/**
 * The learner's own colours and corners. The picks are stored as chosen; what is applied is
 * adjusted where needed so text stays readable: a light background stays light, a dark one dark,
 * and accent and error text are moved until they reach 4.5:1. With nothing chosen nothing is
 * applied, so the stylesheet's own look is untouched.
 */

export type Mode = "light" | "dark";
export type Corners = "square" | "soft" | "round";
export type Surfaces = { background?: string; card?: string };
export type Appearance = {
	accent?: string;
	light?: Surfaces;
	dark?: Surfaces;
	corners?: Exclude<Corners, "square">;
};
/** The CSS variables to set on the page, for each of the two modes. */
export type AppearanceVars = Record<Mode, Record<string, string>>;

export const CORNERS = ["square", "soft", "round"] as const;
const CORNER_SIZE = { soft: "6px", round: "12px" } as const;

/** The stylesheet's own colours, for showing and for working out readable text. */
export const DEFAULTS = {
	accent: "#9c1616",
	light: {
		background: "#e0e0e0",
		card: "#d9d9d9",
		text: "#0d0d0d",
		muted: "#4d4d4d",
		border: "#1a1a1a",
	},
	dark: {
		background: "#151515",
		card: "#1d1d1d",
		text: "#ebebeb",
		muted: "#989898",
		border: "#505050",
	},
} as const;
const DANGER_TEXT = { light: "#9c1616", dark: "#f66e61" } as const;

export const ACCENT_PRESETS = [
	"#9c1616",
	"#c2410c",
	"#15803d",
	"#0f766e",
	"#1d4ed8",
	"#6d28d9",
	"#be185d",
];
export const SURFACE_PRESETS: Record<Mode, string[]> = {
	light: ["#e0e0e0", "#f5f5f5", "#ffffff", "#f4ecd8", "#e3ecf5", "#e6efe2", "#f3e6ec"],
	dark: ["#151515", "#000000", "#141826", "#1e1916", "#121d17", "#1d1524", "#22252a"],
};

/** The luminance a surface must keep in each mode. */
const LIGHT_MIN = 0.53;
const DARK_MAX = 0.025;
/** How far an accent fill must stand out from the surfaces around it. */
const FILL_CONTRAST = 1.8;
const TEXT_CONTRAST = 4.5;

const HEX = /^#[0-9a-f]{6}$/;

/** `#rgb` or `#rrggbb`, with or without the `#`, as lower-case `#rrggbb`; null for anything else. */
export function normalizeHex(value: unknown): string | null {
	if (typeof value !== "string") return null;
	let hex = value.trim().toLowerCase().replace(/^#/, "");
	if (/^[0-9a-f]{3}$/.test(hex)) hex = [...hex].map((c) => c + c).join("");
	return HEX.test(`#${hex}`) ? `#${hex}` : null;
}

const channels = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) =>
	`#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** Relative luminance, 0 (black) to 1 (white), as WCAG defines it. */
export function luminance(hex: string): number {
	const [r, g, b] = channels(hex).map((c) => {
		const v = c / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
	const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (high + 0.05) / (low + 0.05);
}

/** `amount` (0 to 1) of the way from one colour to another. */
export function mix(from: string, to: string, amount: number): string {
	const target = channels(to);
	return toHex(channels(from).map((c, i) => c + (target[i] - c) * amount));
}

/** The colour nearest `color`, going towards `target`, that passes `ok`. */
function nudge(color: string, target: string, ok: (hex: string) => boolean): string {
	for (let step = 0; step <= 100; step++) {
		const hex = mix(color, target, step / 100);
		if (ok(hex)) return hex;
	}
	return target;
}

/** A picked background or card colour, kept light in light mode and dark in dark mode. */
export function surfaceFor(mode: Mode, color: string): string {
	return mode === "light"
		? nudge(color, "#ffffff", (hex) => luminance(hex) >= LIGHT_MIN)
		: nudge(color, "#000000", (hex) => luminance(hex) <= DARK_MAX);
}

/** `color` moved towards black (light) or white (dark) until it reaches `ratio` on every surface. */
function against(mode: Mode, color: string, surfaces: string[], ratio: number): string {
	return nudge(color, mode === "light" ? "#000000" : "#ffffff", (hex) =>
		surfaces.every((surface) => contrast(hex, surface) >= ratio),
	);
}

function modeVars(mode: Mode, appearance: Appearance): Record<string, string> {
	const picked = appearance[mode] ?? {};
	const { accent } = appearance;
	const vars: Record<string, string> = {};
	if (!picked.background && !picked.card && !accent) return vars;
	const defaults = DEFAULTS[mode];
	const background = picked.background
		? surfaceFor(mode, picked.background)
		: defaults.background;
	const card = picked.card ? surfaceFor(mode, picked.card) : defaults.card;
	const surfaces = [background, card];
	if (picked.background) vars["--background"] = background;
	if (picked.card) {
		for (const name of ["--card", "--popover", "--sidebar"]) vars[name] = card;
	}
	if (picked.background || picked.card) {
		vars["--muted"] = mix(card, defaults.text, 0.07);
		vars["--input"] = mix(card, defaults.text, 0.04);
		vars["--muted-foreground"] = against(mode, defaults.muted, surfaces, TEXT_CONTRAST);
		vars["--danger-text"] = against(mode, DANGER_TEXT[mode], surfaces, TEXT_CONTRAST);
	}
	const base = accent ?? DEFAULTS.accent;
	const textBase = accent ?? DANGER_TEXT[mode];
	vars["--accent-text"] = against(mode, textBase, surfaces, TEXT_CONTRAST);
	if (accent) {
		const fill = against(mode === "light" ? "light" : "dark", base, surfaces, FILL_CONTRAST);
		vars["--accent-fill"] = fill;
		vars["--accent-on-fill"] =
			contrast("#ffffff", fill) >= contrast("#000000", fill) ? "#ffffff" : "#000000";
	}
	return vars;
}

/** Everything to set on the page for these picks. */
export function appearanceVars(appearance: Appearance): AppearanceVars {
	const corners: Record<string, string> = {};
	if (appearance.corners) {
		corners["--corner"] = CORNER_SIZE[appearance.corners];
		corners["--radius"] = CORNER_SIZE[appearance.corners];
	}
	return {
		light: { ...modeVars("light", appearance), ...corners },
		dark: { ...modeVars("dark", appearance), ...corners },
	};
}

/** Every colour of one mode, chosen or not, for painting a preview of it. */
export function previewVars(appearance: Appearance, mode: Mode): Record<string, string> {
	const base = DEFAULTS[mode];
	return {
		"--background": base.background,
		"--card": base.card,
		"--foreground": base.text,
		"--muted-foreground": base.muted,
		"--border": base.border,
		"--accent-fill": DEFAULTS.accent,
		"--accent-on-fill": "#ffffff",
		"--accent-text": DANGER_TEXT[mode],
		"--danger-text": DANGER_TEXT[mode],
		...appearanceVars(appearance)[mode],
	};
}

/** Reads the stored text; anything malformed is left out. */
export function parseAppearance(raw: string | null): Appearance {
	if (raw === null) return {};
	try {
		const value = JSON.parse(raw) as Record<string, unknown>;
		const result: Appearance = {};
		const accent = normalizeHex(value.accent);
		if (accent) result.accent = accent;
		for (const mode of ["light", "dark"] as const) {
			const stored = (value[mode] ?? {}) as Record<string, unknown>;
			const background = normalizeHex(stored.background);
			const card = normalizeHex(stored.card);
			if (background || card) {
				result[mode] = { ...(background && { background }), ...(card && { card }) };
			}
		}
		if (value.corners === "soft" || value.corners === "round") result.corners = value.corners;
		return result;
	} catch {
		return {};
	}
}

/** The stored text for these picks; null when nothing is chosen. */
export function serializeAppearance(appearance: Appearance): string | null {
	const clean = parseAppearance(JSON.stringify(appearance));
	return Object.keys(clean).length > 0 ? JSON.stringify(clean) : null;
}
