import { Substats, validateArtifact, type Artifact, type Substat, type SubstatKey } from './Artifact';
import { ArtifactSlotOptions, ArtifactSlots, MainStatNames, type ArtifactFieldSelection, type ArtifactSlot, type MainStatKey } from './ArtifactFields';
import { ArtifactSetNames } from './ArtifactSets';
import type { Box } from './Box';

const slotsByName = new Map<string, ArtifactSlot>(ArtifactSlotOptions.map(({ label, value }) => [label, value]));
const setsByName = new Map(ArtifactSetNames.map(name => [name as string, name]));
const startsWithNumber = /^\+?\d/;
const numberPattern = /^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
export type OcrLine = { box: Box; text: string };
export type ParseResult = { fields?: ArtifactFieldSelection } & ({ artifact: Artifact } | { error: string });
// Alignment is measured in text heights, not screen pixels.
function sameColumn(a: Box, b: Box) {
	return Math.abs(a.x1 - b.x1) <= Math.max(a.y2 - a.y1, b.y2 - b.y1) * 1.5;
}

function mainStat(rows: readonly OcrLine[], slot: ArtifactSlot, anchor: Box, level?: OcrLine) {
	const allowed = ArtifactSlots[slot].mainStats;
	if (allowed.length === 1) return allowed[0];
	if (!level) return;
	let match: MainStatKey | undefined;
	for (const { box, text } of rows) {
		if (box.y1 >= level.box.y1) break;
		if (box.y1 < anchor.y2 || !sameColumn(box, anchor)) continue;
		const label = text.replace(/\+?\d[\d,.]*%?$/, '').replace(/%$/, '');
		const stat = allowed.find(key => MainStatNames[key].replace(/%$/, '') === label);
		if (!stat) continue;
		if (match && match !== stat) return;
		match = stat;
	}
	return match;
}

export function parseArtifact(data: readonly OcrLine[]): ParseResult {
	const rows = data.map(({ box, text }) => ({ box, text: text.normalize('NFKC').replace(/\s+/gu, '') }))
		.sort((a, b) => a.box.y1 - b.box.y1);
	const levels = rows.filter(({ text }) => /^\+(?:\d|1\d|20)$/.test(text));
	const slots = rows.filter(({ text }) => slotsByName.has(text));
	let level = levels.length === 1 ? levels[0] : undefined;
	let slotRow: OcrLine | undefined;
	for (const row of slots) {
		const below = levels.find(({ box }) => box.y1 >= row.box.y2 && sameColumn(row.box, box));
		if (!below) continue;
		if (slotRow) return { error: '识别到多个圣遗物，请只截取其中一件' };
		slotRow = row;
		level = below;
	}

	if (!level && slots.length === 1) slotRow = slots[0];
	const anchor = level ?? slotRow;
	const column = slotRow ?? level;
	let end = rows.length;
	let setName: ArtifactFieldSelection['setName'];
	for (let i = 0; i < rows.length; i++) {
		const { box, text } = rows[i];
		if (anchor && box.y1 < anchor.box.y2 || column && !sameColumn(box, column.box)) continue;
		const marker = text.search(/[:(]/);
		setName = setsByName.get(marker < 0 ? text : text.slice(0, marker));
		if (setName) { end = i; break; }
	}
	const slot = slotRow && slotsByName.get(slotRow.text)!;
	const fields = slot || setName ? { slot, setName, mainStat: slot && mainStat(rows, slot, slotRow!.box, level) } : undefined;
	if (!level) return { fields, error: '未能确定强化等级，请将一件圣遗物的 +等级 和副词条一起截入图片' };

	const first = rows.indexOf(level) + 1;
	const used = new Set<OcrLine>();
	const substats: Substat[] = [];
	for (let i = first; i < end; i++) {
		const { box, text } = rows[i];
		if (!text || startsWithNumber.test(text) || !sameColumn(box, level.box)) continue;
		const separator = text.indexOf('+');
		const label = separator > 0 ? text.slice(0, separator) : text;
		let raw = text.slice(separator + 1);
		if (separator < 1) {
			let closest: OcrLine | undefined;
			for (let j = first; j < end; j++) {
				const candidate = rows[j], value = candidate.box;
				if (value.x1 <= box.x1 || closest && value.x1 >= closest.box.x1 || used.has(candidate) || !startsWithNumber.test(candidate.text)) continue;
				const overlap = Math.min(box.y2, value.y2) - Math.max(box.y1, value.y1);
				if (overlap > (box.y2 - box.y1) * 0.8) closest = candidate;
			}
			if (!closest) {
				if (Substats.some(stat => stat.name === label)) return { fields, error: `无法读取副词条「${label}」的数值` };
				continue;
			}
			used.add(closest);
			raw = closest.text;
		}
		const content = raw.replace(/\(待激活\)$/, '');
		const percent = content.endsWith('%');
		const key = Substats.findIndex(stat => stat.name === label && stat.percent === percent) as SubstatKey;
		if (key < 0) return { fields, error: `无法识别副词条「${label}」或其单位` };
		const digits = percent ? content.slice(0, -1) : content;
		const value = numberPattern.test(digits) ? Number(digits.replaceAll(',', '')) : NaN;
		substats.push(content === raw ? { key, value } : { key, value, pending: true });
	}
	return { fields, ...validateArtifact({ level: Number(level.text.slice(1)), substats }) };
}
