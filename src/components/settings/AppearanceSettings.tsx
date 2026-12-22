import { useId } from "react";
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

	const surfaces = (part: "background" | "card") => (
		<div className="color-fields">
			{(["light", "dark"] as const).map((mode) => {
				const value = appearance[mode]?.[part];
				return (
					<ColorField
						key={mode}
						label={t(`settings.appearance.${mode}`)}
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
			})}
		</div>
	);

	return (
		<Group
			id="settings-appearance"
			title={t("settings.group.appearance.title")}
			description={t("settings.group.appearance.description")}
		>
			<Setting
				title={t("settings.appearance.accent.title")}
				description={<p>{t("settings.appearance.accent.description")}</p>}
				{...ids("accent")}
			>
				<div className="color-fields">
					<ColorField
						label={t("settings.appearance.accent.title")}
						value={appearance.accent}
						defaultColor={DEFAULTS.accent}
						presets={ACCENT_PRESETS}
						applied={
							appearance.accent
								? // As it looks in the mode on screen.
									(appearanceVars(appearance)[currentMode()]["--accent-fill"] ??
									appearance.accent)
								: DEFAULTS.accent
						}
						onChange={(accent) => setAppearance({ ...appearance, accent })}
					/>
				</div>
			</Setting>
			<Setting
				title={t("settings.appearance.background.title")}
				description={<p>{t("settings.appearance.background.description")}</p>}
				{...ids("background")}
			>
				{surfaces("background")}
			</Setting>
			<Setting
				title={t("settings.appearance.card.title")}
				description={<p>{t("settings.appearance.card.description")}</p>}
				{...ids("card")}
			>
				{surfaces("card")}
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
function currentMode(): Mode {
	return globalThis.document?.documentElement.classList.contains("dark") ? "dark" : "light";
}
