import { useTheme } from "next-themes";
import { useId, useState } from "react";
import ColorField from "@/components/settings/ColorField";
import { Group, Setting } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	ACCENT_PRESETS,
	type Appearance,
	appearanceVars,
	CORNERS,
	DEFAULTS,
	type Mode,
	SURFACE_PRESETS,
	surfaceFor,
} from "@/lib/appearance/theme";
import { appearancePreference, usePreference } from "@/lib/core/preferences";

/** Settings > Appearance: accent, background and card colours for each mode, and corners. */
export default function AppearanceSettings() {
	const { t } = useLanguage();
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});
	const [appearance, setAppearance] = usePreference(appearancePreference);

	const setSurface = (mode: Mode, part: "background" | "card", color: string | undefined) =>
		setAppearance({ ...appearance, [mode]: { ...appearance[mode], [part]: color } });

	const { resolvedTheme } = useTheme();
	// The tab starts on the mode on screen and stays where the learner puts it.
	const [picked, setPicked] = useState<Mode | null>(null);
	const onScreen = currentMode(resolvedTheme);
	const mode = picked ?? onScreen;
	const applied = appearanceVars(appearance);
	const surface = (part: "background" | "card") => {
		const value = appearance[mode]?.[part];
		return (
			<ColorField
				label={t(`settings.appearance.${part}`)}
				value={value}
				defaultColor={DEFAULTS[mode][part]}
				presets={SURFACE_PRESETS[mode].map((color) =>
					// The first swatch is the app's own colour, the background's or the card's.
					color === DEFAULTS[mode].background ? DEFAULTS[mode][part] : color,
				)}
				applied={value ? surfaceFor(mode, value) : DEFAULTS[mode][part]}
				onChange={(color) => setSurface(mode, part, color)}
			/>
		);
	};
	const shown = (name: string, fallback: string) => applied[mode][name] ?? fallback;

	return (
		<Group
			id="settings-appearance"
			title={t("settings.group.appearance.title")}
			description={t("settings.group.appearance.description")}
		>
			<Setting
				title={t("settings.appearance.accent.title")}
				description={<p>{t("settings.appearance.accent.description")}</p>}
				stacked
				{...ids("accent")}
			>
				<ColorField
					label={t("settings.appearance.colour")}
					value={appearance.accent}
					defaultColor={DEFAULTS.accent}
					presets={ACCENT_PRESETS}
					// As it looks in the mode on screen.
					applied={applied[onScreen]["--accent-fill"] ?? DEFAULTS.accent}
					onChange={(accent) => setAppearance({ ...appearance, accent })}
				/>
			</Setting>
			<Setting
				title={t("settings.appearance.surfaces.title")}
				description={<p>{t("settings.appearance.surfaces.description")}</p>}
				stacked
				{...ids("surfaces")}
			>
				<SegmentedControl
					className="setting-segmented appearance-tabs"
					legend={t("settings.appearance.surfaces.title")}
					legendClassName="sr-only"
					value={mode}
					onChange={(next) => setPicked(next as Mode)}
					options={(["light", "dark"] as const).map((value) => ({
						value,
						label: t(`settings.appearance.${value}`),
					}))}
				/>
				{/* The mode being edited may not be the one on screen. */}
				<div
					className="appearance-preview"
					aria-hidden="true"
					style={{
						background: shown("--background", DEFAULTS[mode].background),
						color: DEFAULTS[mode].text,
					}}
				>
					<div style={{ background: shown("--card", DEFAULTS[mode].card) }}>
						<span lang="ja">あア字</span>
						<span style={{ color: shown("--muted-foreground", DEFAULTS[mode].muted) }}>
							Aa 123
						</span>
						<span
							className="appearance-preview-accent"
							style={{
								background: shown("--accent-fill", DEFAULTS.accent),
								color: shown("--accent-on-fill", "#ffffff"),
							}}
						>
							Aa
						</span>
					</div>
				</div>
				<div className="color-fields">
					{surface("background")}
					{surface("card")}
				</div>
			</Setting>
			<Setting
				title={t("settings.appearance.corners.title")}
				description={<p>{t("settings.appearance.corners.description")}</p>}
				{...ids("corners")}
			>
				<SegmentedControl
					className="setting-segmented"
					legend={t("settings.appearance.corners.title")}
					legendClassName="sr-only"
					value={appearance.corners ?? "square"}
					onChange={(corners) =>
						setAppearance({
							...appearance,
							corners:
								corners === "square"
									? undefined
									: (corners as Appearance["corners"]),
						})
					}
					options={CORNERS.map((value) => ({
						value,
						label: t(`settings.appearance.corners.${value}`),
					}))}
				/>
			</Setting>
			<div className="appearance-reset">
				<Button
					type="button"
					variant="outline"
					disabled={Object.keys(appearance).length === 0}
					onClick={() => setAppearance({})}
				>
					{t("settings.appearance.reset")}
				</Button>
			</div>
		</Group>
	);
}

/** The mode on screen, read from the page's class like the variables are. */
function currentMode(resolved: string | undefined): Mode {
	const root = globalThis.document?.documentElement;
	return root?.classList.contains("dark") || resolved === "dark" ? "dark" : "light";
}
