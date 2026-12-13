import { Clipboard, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Group, Setting, SettingSwitch } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { TranslationKey } from "@/i18n/translation";
import { copyText } from "@/lib/clipboard";
import { mcpProgramPath } from "@/lib/mcp/client";
import { CLIENTS, type Client, type SetupPart, setupFor } from "@/lib/mcp/connect";
import { clearLog, type LogEntry, useMcpLog } from "@/lib/mcp/log";
import { mcpAlwaysAllow, mcpEnabled, usePreference } from "@/lib/preferences";

type Props = {
	notify: (message: string, tone?: "success" | "error") => void;
	/** Where the program to start is found; replaceable for tests. */
	loadProgram?: () => Promise<string | null>;
};

const PART_LABELS: Record<SetupPart["kind"], { label: TranslationKey; copy: TranslationKey }> = {
	json: { label: "settings.mcpConnect.config", copy: "settings.mcpConnect.copyConfig" },
	toml: { label: "settings.mcpConnect.toml", copy: "settings.mcpConnect.copyConfig" },
	command: { label: "settings.mcpConnect.command", copy: "settings.mcpConnect.copyCommand" },
	program: { label: "settings.mcpConnect.program", copy: "settings.mcpConnect.copy" },
	arguments: { label: "settings.mcpConnect.arguments", copy: "settings.mcpConnect.copy" },
};

function Snippet({ part, notify }: { part: SetupPart; notify: Props["notify"] }) {
	const { t } = useLanguage();
	const labels = PART_LABELS[part.kind];
	return (
		<div className="mcp-snippet">
			<p className="mcp-label">{t(labels.label)}</p>
			<pre className="mcp-code">{part.text}</pre>
			<Button
				type="button"
				variant="outline"
				onClick={() =>
					void copyText(part.text).then((ok) =>
						notify(
							t(ok ? "settings.mcpConnect.copied" : "settings.mcpConnect.copyFailed"),
							ok ? "success" : "error",
						),
					)
				}
			>
				<Clipboard aria-hidden="true" size={16} />
				{t(labels.copy)}
			</Button>
		</div>
	);
}

function LogRow({ entry }: { entry: LogEntry }) {
	const { language, t } = useLanguage();
	const tool = t(`mcp.log.tool.${entry.tool}` as TranslationKey);
	return (
		<li className="mcp-log-row" data-result={entry.result}>
			<time dateTime={new Date(entry.at).toISOString()}>
				{new Date(entry.at).toLocaleTimeString(language)}
			</time>
			<span>
				{tool}
				{entry.count !== null && ` (${entry.count.toLocaleString(language)})`}
			</span>
			<span className="mcp-log-result">{t(`mcp.log.${entry.result}` as TranslationKey)}</span>
		</li>
	);
}

const EXAMPLES = [1, 2, 3, 4] as const;
const CONTROLS = [1, 2, 3, 4] as const;

/** A short, plain explanation of MCP, folded away until someone asks for it. */
function Explainer() {
	const { t } = useLanguage();
	return (
		<details className="mcp-explainer">
			<summary>{t("settings.mcpExplain.summary")}</summary>
			<p>{t("settings.mcpExplain.intro")}</p>
			<h3>{t("settings.mcpExplain.examples")}</h3>
			<ul>
				{EXAMPLES.map((n) => (
					<li key={n}>{t(`settings.mcpExplain.example${n}` as TranslationKey)}</li>
				))}
			</ul>
			<h3>{t("settings.mcpExplain.control")}</h3>
			<ul>
				{CONTROLS.map((n) => (
					<li key={n}>{t(`settings.mcpExplain.control${n}` as TranslationKey)}</li>
				))}
			</ul>
			<p>{t("settings.mcpExplain.setup")}</p>
		</details>
	);
}

/** Settings > AI assistants: the switch, "Always allow", how to connect, and what was asked lately. */
export default function McpSettings({ notify, loadProgram = mcpProgramPath }: Props) {
	const { t } = useLanguage();
	const [enabled, setEnabled] = usePreference(mcpEnabled);
	const [always, setAlways] = usePreference(mcpAlwaysAllow);
	const log = useMcpLog();
	const [program, setProgram] = useState<string | null | undefined>(undefined);
	const [client, setClient] = useState<Client>(CLIENTS[0]);
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});

	useEffect(() => {
		if (!enabled) return;
		let current = true;
		void loadProgram().then((path) => {
			if (current) setProgram(path);
		});
		return () => {
			current = false;
		};
	}, [enabled, loadProgram]);

	return (
		<Group
			id="settings-ai"
			title={t("settings.group.ai.title")}
			description={t("settings.group.ai.description")}
		>
			<Explainer />

			<Setting
				title={t("settings.mcp.title")}
				description={<p>{t("settings.mcp.description")}</p>}
				{...ids("mcp")}
			>
				<SettingSwitch
					checked={enabled}
					onChange={(on) => {
						setEnabled(on);
						// Switching off also withdraws the permission to change cards unasked, so it
						// is never on again by surprise.
						if (!on) setAlways(false);
					}}
					{...ids("mcp")}
				/>
			</Setting>

			{enabled && (
				<Setting
					nested
					title={t("settings.mcpAlways.title")}
					description={<p>{t("settings.mcpAlways.description")}</p>}
					{...ids("always")}
				>
					<SettingSwitch checked={always} onChange={setAlways} {...ids("always")} />
				</Setting>
			)}

			{enabled && (
				<Setting
					nested
					title={t("settings.mcpConnect.title")}
					description={
						<>
							<p>{t("settings.mcpConnect.description")}</p>
							{program === undefined ? null : program === null ? (
								<p>{t("settings.mcpConnect.unknown")}</p>
							) : (
								<>
									<div className="mcp-client">
										<label className="mcp-label" htmlFor={`${id}-client`}>
											{t("settings.mcpConnect.client")}
										</label>
										<select
											id={`${id}-client`}
											className="setting-select"
											value={client}
											onChange={(event) =>
												setClient(event.target.value as Client)
											}
										>
											{CLIENTS.map((name) => (
												<option key={name} value={name}>
													{t(
														`settings.mcpConnect.client.${name}` as TranslationKey,
													)}
												</option>
											))}
										</select>
									</div>
									<p>
										{t(`settings.mcpConnect.where.${client}` as TranslationKey)}
									</p>
									{setupFor(client, program).map((part) => (
										<Snippet
											key={`${client}-${part.kind}`}
											part={part}
											notify={notify}
										/>
									))}
								</>
							)}
						</>
					}
					{...ids("connect")}
				>
					<span />
				</Setting>
			)}

			{enabled && (
				<Setting
					nested
					title={t("settings.mcpLog.title")}
					description={
						<>
							<p>{t("settings.mcpLog.description")}</p>
							{log.length === 0 ? (
								<p>{t("settings.mcpLog.empty")}</p>
							) : (
								<ul className="mcp-log">
									{log.map((entry) => (
										<LogRow key={entry.id} entry={entry} />
									))}
								</ul>
							)}
						</>
					}
					{...ids("log")}
				>
					<Button
						type="button"
						variant="outline"
						disabled={log.length === 0}
						onClick={clearLog}
					>
						<Trash2 aria-hidden="true" size={16} />
						{t("settings.mcpLog.clear")}
					</Button>
				</Setting>
			)}
		</Group>
	);
}
