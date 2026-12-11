import type { ReactNode } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";

/**
 * The numbers behind a chart as a table, closed until asked for: every chart has one, so nothing
 * is available only to those who can see the picture.
 */
export default function ChartTable({
	caption,
	columns,
	rows,
}: {
	caption: string;
	columns: readonly string[];
	rows: readonly (readonly ReactNode[])[];
}) {
	const { t } = useLanguage();
	return (
		<details className="results-table">
			<summary>{t("results.table.show")}</summary>
			<div className="results-table-scroll">
				<table>
					<caption>{caption}</caption>
					<thead>
						<tr>
							{columns.map((column) => (
								<th key={column} scope="col">
									{column}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => (
							<tr key={String(row[0])}>
								{row.map((cell, index) => (
									// biome-ignore lint/suspicious/noArrayIndexKey: columns never reorder
									<td key={index}>{cell}</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</details>
	);
}
