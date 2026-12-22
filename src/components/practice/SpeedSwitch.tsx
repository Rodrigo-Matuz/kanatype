import { SettingSwitch } from "@/components/settings/parts";
import { InfoButton, InfoPanel, useInfo } from "@/components/ui/info";
import { useLanguage } from "@/i18n/LanguageProvider";

/**
 * Speed tracking on the practice page: one line with an (i), its name and the switch, in a box as
 * tall as the choices beside it. The (i) says what it does and that it is always off at launch.
 */
export default function SpeedSwitch({
	checked,
	onChange,
}: {
	checked: boolean;
	onChange: (value: boolean) => void;
}) {
	const { t } = useLanguage();
	const info = useInfo();
	return (
		<div className="speed-track">
			<div className="speed-track-line">
				<InfoButton
					label={t("settings.info.label", { title: t("practice.speed.label") })}
					open={info.open}
					panelId={info.panelId}
					onToggle={info.toggle}
					onClose={info.close}
				/>
				<span id="speed-track-title">{t("practice.speed.label")}</span>
				<SettingSwitch
					checked={checked}
					onChange={onChange}
					titleId="speed-track-title"
					descriptionId="speed-track-text"
				/>
				{/* What the switch says to a screen reader, without opening the (i). */}
				<span id="speed-track-text" className="sr-only">
					{t("practice.speed.description")}
				</span>
			</div>
			<div className="speed-track-about">
				<InfoPanel id={info.panelId} open={info.open}>
					<p>{t("practice.speed.info")}</p>
				</InfoPanel>
			</div>
		</div>
	);
}
