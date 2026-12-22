import { Trash2 } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useState } from "react";
import ColorField from "@/components/settings/ColorField";
import { Group, Setting } from "@/components/settings/parts";
import ThemePreview from "@/components/settings/ThemePreview";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	ACCENT_PRESETS,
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
				detailed
			/>
		);
	};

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
				title={t("settings.appearance.corners.title")}
				description={<p>{t("settings.appearance.corners.description")}</p>}
				{...ids("corners")}
			>
				<select
					className="setting-select"
					aria-labelledby={`${id}-corners`}
					aria-describedby={`${id}-corners-text`}
					value={appearance.corners ?? "square"}
					onChange={(event) => {
						const corners = event.target.value as (typeof CORNERS)[number];
						setAppearance({
							...appearance,
							corners: corners === "square" ? undefined : corners,
						});
					}}
				>
					{CORNERS.map((value) => (
						<option key={value} value={value}>
							{t(`settings.appearance.corners.${value}`)}
						</option>
					))}
				</select>
			</Setting>
			<Setting
				title={t("settings.appearance.surfaces.title")}
				description={<p>{t("settings.appearance.surfaces.description")}</p>}
				stacked
				{...ids("surfaces")}
			>
				<div className="appearance-studio">
					<div className="appearance-columns">
						<div className="appearance-picks">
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
							{surface("background")}
							{surface("card")}
						</div>
						{/* The mode being edited may not be the one on screen. */}
						<ThemePreview appearance={appearance} mode={mode} />
					</div>
				</div>
			</Setting>
			<div className="appearance-reset">
				<Button
					type="button"
					variant="danger"
					disabled={Object.keys(appearance).length === 0}
					onClick={() => setAppearance({})}
				>
					<Trash2 aria-hidden="true" size={16} />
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
