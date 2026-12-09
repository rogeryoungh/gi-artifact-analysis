import type { OcrResult } from "../services/OcrService";
import { Substats, type Artifact, type Substat, type SubstatKey } from "./Artifact";
import type { Box } from "./Box";

const levelPattern = /^\+(?:\d|1\d|20)$/;
const startsWithNumber = /^\+?\d/;
const numberPattern = /^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;

function overlapsTextRow(label: Box, value: Box): boolean {
	const overlap = Math.min(label.y2, value.y2) - Math.max(label.y1, value.y1);
	return overlap > (label.y2 - label.y1) * 0.8;
}

function parseSubstat(label: string, rawValue: string): Substat {
	const percent = rawValue.endsWith("%");
	const key = Substats.findIndex(stat => stat.name === label && stat.percent === percent);
	if (key === -1) throw new Error(`无法识别副词条「${label}」或其单位`);

	const digits = percent ? rawValue.slice(0, -1) : rawValue;
	const value = numberPattern.test(digits) ? Number(digits.replaceAll(",", "")) : NaN;
	if (!Number.isFinite(value) || value <= 0) throw new Error(`无法读取副词条「${label}」的数值`);
	return { key: key as SubstatKey, value };
}

export function parseArtifact(data: OcrResult[]): Artifact {
	const rows = data.sort((a, b) => a.box.y1 - b.box.y1);
	const levelIndex = rows.findIndex(({ text }) => levelPattern.test(text.trim()));
	if (levelIndex === -1) throw new Error("未能读取强化等级，请将 +等级 和副词条一起截入图片");
	const level = Number(rows[levelIndex].text.trim().slice(1));
	const first = levelIndex + 1;
	const used = new Set<OcrResult>();
	let substats: [Substat, ...Substat[]] | undefined;
	let seen = 0;

	// 等级以上的行不参与解析；那里可能是主词条。
	for (let i = first; i < rows.length; i++) {
		const row = rows[i];
		const text = row.text.trim();
		if (used.has(row) || !text || startsWithNumber.test(text)) continue;

		const separator = text.indexOf("+");
		let stat: Substat;
		if (separator > 0) {
			stat = parseSubstat(text.slice(0, separator).trim(), text.slice(separator + 1).trim());
		} else {
			let valueRow: OcrResult | undefined;
			for (let j = first; j < rows.length; j++) {
				const candidate = rows[j];
				if (j === i || used.has(candidate) || !startsWithNumber.test(candidate.text.trim())) continue;
				if (overlapsTextRow(row.box, candidate.box) && (!valueRow || candidate.box.x1 > valueRow.box.x1)) {
					valueRow = candidate;
				}
			}
			if (!valueRow) {
				if (Substats.some(({ name }) => name === text)) throw new Error(`无法读取副词条「${text}」的数值`);
				continue;
			}
			used.add(valueRow);
			stat = parseSubstat(text, valueRow.text.trim());
		}

		const bit = 1 << stat.key;
		if (seen & bit) throw new Error(`副词条「${Substats[stat.key].shortName}」重复，请检查截图`);
		seen |= bit;
		if (substats) substats.push(stat);
		else substats = [stat];
	}

	if (!substats || substats.length > 4) throw new Error("未能读取副词条，请重新截取完整词条区域");
	return { level, substats };
}
