import type { OcrResult } from "../services/OcrService";
import { Substats, validateArtifact, type Artifact, type Substat, type SubstatKey } from "./Artifact";
import { ArtifactSlotOptions, ArtifactSlots, MainStatNames, type ArtifactFieldSelection, type ArtifactSlot, type MainStatKey } from "./ArtifactFields";
import { ArtifactSetNames, type ArtifactSetName } from "./ArtifactSets";
import type { Box } from "./Box";

const levelPattern = /^\+(?:\d|1\d|20)$/;
const startsWithNumber = /^\+?\d/;
const numberPattern = /^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
const pendingSuffix = /\(待激活\)$/;
const slotsByName = new Map<string, ArtifactSlot>(ArtifactSlotOptions.map(({ label, value }) => [label, value]));
const setsByName = new Map<string, ArtifactSetName>(ArtifactSetNames.map(name => [name, name]));

type ParseError = { error: string };
type ParseResult = { fields?: ArtifactFieldSelection } & ({ artifact: Artifact } | ParseError);
type SlotAnchor = { slot: ArtifactSlot; row: OcrResult };

// Alignment is measured in text heights, not screen pixels. Vertical gaps may vary by layout.
function sameColumn(a: Box, b: Box) {
	return Math.abs(a.x1 - b.x1) <= Math.max(a.y2 - a.y1, b.y2 - b.y1) * 1.5;
}

function findPanel(rows: readonly OcrResult[]): { slot?: SlotAnchor; level?: OcrResult } | ParseError {
	const levels = rows.filter(({ text }) => levelPattern.test(text));
	const slots: SlotAnchor[] = [];
	let panel: { slot: SlotAnchor; level: OcrResult } | undefined;
	for (const row of rows) {
		const value = slotsByName.get(row.text);
		if (!value) continue;
		const slot = { slot: value, row };
		slots.push(slot);
		const level = levels.find(level => level.box.y1 >= row.box.y2 && sameColumn(row.box, level.box));
		if (!level) continue;
		if (panel) return { error: "识别到多个圣遗物，请只截取其中一件" };
		panel = { slot, level };
	}
	if (panel) return panel;
	const level = levels.length === 1 ? levels[0] : undefined;
	return { level, slot: !level && slots.length === 1 ? slots[0] : undefined };
}

function findMainStat(rows: readonly OcrResult[], { slot, row }: SlotAnchor, level?: OcrResult) {
	const allowed = ArtifactSlots[slot].mainStats;
	if (allowed.length === 1) return allowed[0];
	if (!level) return undefined;
	let found: MainStatKey | undefined;
	for (const line of rows) {
		if (line.box.y1 >= level.box.y1) break;
		if (line.box.y1 < row.box.y2 || !sameColumn(line.box, row.box)) continue;
		const label = line.text.replace(/\+?\d[\d,.]*%?$/, "").replace(/%$/, "");
		const mainStat = allowed.find(stat => MainStatNames[stat].replace(/%$/, "") === label);
		if (!mainStat) continue;
		if (found && found !== mainStat) return undefined;
		found = mainStat;
	}
	return found;
}

function findSet(rows: readonly OcrResult[], below?: OcrResult, column?: OcrResult) {
	for (const row of rows) {
		if (below && row.box.y1 < below.box.y2) continue;
		if (column && !sameColumn(row.box, column.box)) continue;
		const marker = row.text.search(/[:(]/);
		const name = setsByName.get(marker < 0 ? row.text : row.text.slice(0, marker));
		if (name) return { name, row };
	}
}

function overlapsTextRow(label: Box, value: Box): boolean {
	const overlap = Math.min(label.y2, value.y2) - Math.max(label.y1, value.y1);
	return overlap > (label.y2 - label.y1) * 0.8;
}

function parseSubstat(label: string, rawValue: string): Substat | ParseError {
	const valueText = rawValue.replace(pendingSuffix, "");
	const percent = valueText.endsWith("%");
	const key = Substats.findIndex(stat => stat.name === label && stat.percent === percent);
	if (key === -1) return { error: `无法识别副词条「${label}」或其单位` };

	const digits = percent ? valueText.slice(0, -1) : valueText;
	const value = numberPattern.test(digits) ? Number(digits.replaceAll(",", "")) : NaN;
	return valueText === rawValue ? { key: key as SubstatKey, value } : { key: key as SubstatKey, value, pending: true };
}

export function parseArtifact(data: readonly OcrResult[]): ParseResult {
	const rows = data.map(({ box, text }) => ({ box, text: text.normalize("NFKC").replace(/\s+/gu, "") }))
		.sort((a, b) => a.box.y1 - b.box.y1);
	const panel = findPanel(rows);
	if ("error" in panel) return { error: panel.error };

	const { slot, level } = panel;
	const column = slot?.row ?? level;
	const set = findSet(rows, level ?? slot?.row, column);
	const fields = slot || set ? {
		setName: set?.name,
		slot: slot?.slot,
		mainStat: slot && findMainStat(rows, slot, level),
	} : undefined;
	if (!level) return { fields, error: "未能确定强化等级，请将一件圣遗物的 +等级 和副词条一起截入图片" };

	const first = rows.indexOf(level) + 1;
	const end = set ? rows.indexOf(set.row) : rows.length;
	return { fields, ...parseSubstats(rows, first, end, level) };
}

function parseSubstats(rows: readonly OcrResult[], first: number, end: number, level: OcrResult) {
	const used = new Set<OcrResult>();
	const substats: Substat[] = [];

	// 等级以上的行不参与解析；那里可能是主词条。
	for (let i = first; i < end; i++) {
		const row = rows[i];
		const { text } = row;
		if (used.has(row) || !text || startsWithNumber.test(text) || !sameColumn(row.box, level.box)) continue;

		const separator = text.indexOf("+");
		let stat: Substat | ParseError;
		if (separator > 0) {
			stat = parseSubstat(text.slice(0, separator).trim(), text.slice(separator + 1).trim());
		} else {
			let valueRow: OcrResult | undefined;
			for (let j = first; j < end; j++) {
				const candidate = rows[j];
				if (used.has(candidate) || candidate.box.x1 <= row.box.x1 || !startsWithNumber.test(candidate.text)) continue;
				if (overlapsTextRow(row.box, candidate.box) && (!valueRow || candidate.box.x1 < valueRow.box.x1)) {
					valueRow = candidate;
				}
			}
			if (!valueRow) {
				if (Substats.some(({ name }) => name === text)) return { error: `无法读取副词条「${text}」的数值` };
				continue;
			}
			used.add(valueRow);
			stat = parseSubstat(text, valueRow.text.trim());
		}

		if ("error" in stat) return stat;
		substats.push(stat);
	}

	return validateArtifact({ level: Number(level.text.slice(1)), substats });
}
