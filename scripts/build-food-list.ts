// Builds src/lib/server/food-list.json (the searchable food list) from two official
// FSANZ spreadsheets, using only Node's own built-in tools (no extra packages).
//
// Run:  node scripts/build-food-list.ts <afcd.xlsx> <ausnut-measures.xlsx>
//   <afcd.xlsx>            "AFCD Release 3 – Nutrient profiles" (Excel) from foodstandards.gov.au
//   <ausnut-measures.xlsx> "AUSNUT 2023 – Food measures" (Excel) from foodstandards.gov.au
//
// Licence: both files are © Food Standards Australia New Zealand, CC BY 4.0
// (https://www.foodstandards.gov.au/legal-policies/copyright). The app must show that attribution.
//
// Safety: the spreadsheets are downloaded files, so they are treated as untrusted DATA.
// This script never runs anything from them. It only pulls out plain text and numbers,
// checks every size and position it reads, and refuses anything that looks odd.
//
// How an .xlsx works (in plain English): it is a zip file full of XML text files.
//   - xl/sharedStrings.xml holds every piece of text once; cells point at it by number.
//   - xl/worksheets/sheetN.xml holds the rows and cells of each tab.
//   - xl/workbook.xml lists the tab names, and xl/_rels/workbook.xml.rels says which file is which tab.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';

// ---- Where the data came from (shown in the app next to every figure) ----

const READ_ON = '2026-12-10';
const AFCD_URL =
	'https://www.foodstandards.gov.au/sites/default/files/2025-12/AFCD%20Release%203%20-%20Nutrient%20profiles.xlsx';
const MEASURES_URL =
	'https://www.foodstandards.gov.au/sites/default/files/2025-08/AUSNUT%202023%20-%20Food%20measures.xlsx?v=20250829';

// The nutrient file has classification codes but no group names. These names come from
// FSANZ's own AFCD "Food group" browser (food-groups pages on foodstandards.gov.au,
// read 10 Dec 2026), matched to the first two digits of each food's classification code.
// Note: FSANZ's browser lists "Cheese substitute" (code 20301) under Milk products;
// we follow the code itself, so all 20xxx foods are "Dairy and meat substitutes".
const GROUP_BY_CODE: Record<string, string> = {
	'11': 'Non-alcoholic beverages',
	'12': 'Cereals and cereal products',
	'13': 'Cereal based products and dishes',
	'14': 'Fats and oils',
	'15': 'Fish and seafood products and dishes',
	'16': 'Fruit products and dishes',
	'17': 'Egg products and dishes',
	'18': 'Meat, poultry and game products and dishes',
	'19': 'Milk products and dishes',
	'20': 'Dairy and meat substitutes',
	'21': 'Soup',
	'22': 'Seed and nut products and dishes',
	'23': 'Savoury sauces and condiments',
	'24': 'Vegetable products and dishes',
	'25': 'Legume and pulse products and dishes',
	'26': 'Snack foods',
	'27': 'Sugar products and dishes',
	'28': 'Confectionery and cereal, nut, fruit and seed bars',
	'29': 'Alcoholic beverages',
	'31': 'Miscellaneous',
	'32': 'Infant formulae and foods',
	'33': 'Reptiles, amphibia and insects'
};

// ---- Part 1: reading the zip file ----

const MAX_UNZIPPED_BYTES = 200 * 1024 * 1024; // no single part of a real sheet is anywhere near this

/** Reads the zip's table of contents and returns a function that unzips one file by name. */
function openZip(buf: Buffer): (name: string) => string {
	// The "end of central directory" record sits at the very end of every zip (signature PK\5\6).
	let end = -1;
	for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			end = i;
			break;
		}
	}
	if (end < 0) throw new Error('Not a zip/xlsx file (no end record found).');

	const count = buf.readUInt16LE(end + 10);
	let pos = buf.readUInt32LE(end + 16); // where the table of contents starts
	const entries = new Map<string, { method: number; size: number; offset: number }>();

	for (let n = 0; n < count; n++) {
		if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
			throw new Error('Zip table of contents is damaged.');
		}
		const method = buf.readUInt16LE(pos + 10); // 0 = stored as-is, 8 = compressed
		const size = buf.readUInt32LE(pos + 20); // compressed size
		const nameLen = buf.readUInt16LE(pos + 28);
		const extraLen = buf.readUInt16LE(pos + 30);
		const commentLen = buf.readUInt16LE(pos + 32);
		const offset = buf.readUInt32LE(pos + 42); // where this file's own header starts
		const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
		entries.set(name, { method, size, offset });
		pos += 46 + nameLen + extraLen + commentLen;
	}

	return (name: string) => {
		const e = entries.get(name);
		if (!e) throw new Error(`The spreadsheet is missing ${name}.`);
		if (e.offset + 30 > buf.length || buf.readUInt32LE(e.offset) !== 0x04034b50) {
			throw new Error(`Zip entry ${name} is damaged.`);
		}
		const start = e.offset + 30 + buf.readUInt16LE(e.offset + 26) + buf.readUInt16LE(e.offset + 28);
		if (start + e.size > buf.length) throw new Error(`Zip entry ${name} runs past the end of the file.`);
		const raw = buf.subarray(start, start + e.size);
		if (e.method === 0) return raw.toString('utf8');
		if (e.method !== 8) throw new Error(`Zip entry ${name} uses an unsupported compression method.`);
		return inflateRawSync(raw, { maxOutputLength: MAX_UNZIPPED_BYTES }).toString('utf8');
	};
}

// ---- Part 2: reading the spreadsheet XML ----

/** Turns XML escapes like &amp; and &#8211; back into normal characters. */
function unescapeXml(s: string): string {
	return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, code: string) => {
		const c = code.toLowerCase();
		if (c === 'amp') return '&';
		if (c === 'lt') return '<';
		if (c === 'gt') return '>';
		if (c === 'quot') return '"';
		if (c === 'apos') return "'";
		const n = c.startsWith('#x') ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
		return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
	});
}

/** Joins all the <t>…</t> text pieces inside a bit of XML (text can be split into styled runs). */
function textOf(xml: string): string {
	let out = '';
	for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) out += m[1];
	return unescapeXml(out);
}

/** Column letters to a number: A=0, B=1, …, Z=25, AA=26. */
function columnIndex(letters: string): number {
	let n = 0;
	for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
	return n - 1;
}

/** Reads one tab (by its visible name) into a list of rows, each a list of cell texts. */
function readSheet(unzip: (name: string) => string, tabName: string): string[][] {
	// Shared text (optional in some files).
	let shared: string[] = [];
	try {
		shared = [...unzip('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
	} catch {
		shared = [];
	}

	// Find which XML file holds the tab with this name.
	const workbook = unzip('xl/workbook.xml');
	const rels = unzip('xl/_rels/workbook.xml.rels');
	let relId = '';
	for (const m of workbook.matchAll(/<sheet\b([^>]*)\/>/g)) {
		const name = unescapeXml(m[1].match(/\bname="([^"]*)"/)?.[1] ?? '');
		if (name === tabName) relId = m[1].match(/\br:id="([^"]*)"/)?.[1] ?? '';
	}
	if (!relId) throw new Error(`The spreadsheet has no tab called "${tabName}".`);
	let target = '';
	for (const m of rels.matchAll(/<Relationship\b([^>]*)\/>/g)) {
		if (m[1].match(/\bId="([^"]*)"/)?.[1] === relId) target = m[1].match(/\bTarget="([^"]*)"/)?.[1] ?? '';
	}
	// Only accept a plain worksheet path inside the zip.
	const path = target.replace(/^\/?xl\//, '');
	if (!/^worksheets\/sheet\d+\.xml$/.test(path)) throw new Error(`Unexpected sheet location "${target}".`);
	const xml = unzip('xl/' + path);

	const rows: string[][] = [];
	for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
		const row: string[] = [];
		for (const c of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
			const attrs = c[1];
			const body = c[2] ?? '';
			const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
			if (!ref) continue;
			const type = attrs.match(/\bt="([^"]*)"/)?.[1] ?? 'n';
			const v = body.match(/<v>([^<]*)<\/v>/)?.[1] ?? '';
			let value: string;
			if (type === 's') value = shared[Number(v)] ?? '';
			else if (type === 'inlineStr') value = textOf(body);
			else value = unescapeXml(v);
			row[columnIndex(ref)] = value;
		}
		rows.push(Array.from(row, (x) => x ?? ''));
	}
	return rows;
}

/** Squashes a header like "Protein \n(g)" into "protein (g)" so we can match columns by name. */
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Finds the header row (the one containing `firstHeader`) and returns column positions by name. */
function headerMap(rows: string[][], firstHeader: string): { at: number; col: (name: string) => number } {
	const at = rows.findIndex((r) => r.some((c) => tidy(c) === tidy(firstHeader)));
	if (at < 0) throw new Error(`Could not find the "${firstHeader}" header row.`);
	const headers = rows[at].map(tidy);
	return {
		at,
		col: (name: string) => {
			const i = headers.indexOf(tidy(name));
			if (i < 0) throw new Error(`Column "${name}" is missing; the file layout may have changed.`);
			return i;
		}
	};
}

/** A cell's number, or null when blank or not a plain number. */
function num(s: string | undefined): number | null {
	const t = (s ?? '').trim();
	if (!/^-?\d+(\.\d+)?(E-?\d+)?$/i.test(t)) return null;
	const n = Number(t);
	return Number.isFinite(n) ? n : null;
}

const whole = (n: number) => Math.round(n);
const oneDp = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

// ---- Part 3: picking one sensible serving per food ----

type Measure = { d: string[]; g: number; order: number };

/** Lower score = better everyday serving. Brand names (capital letters) are pushed to the back. */
function measureScore(m: Measure): number {
	const [unit, ...extra] = m.d;
	const words = m.d.join(' ');
	let score: number;
	if (/\bmedium\b/.test(words)) score = 1;
	else if (/\bregular\b/.test(words)) score = 2;
	else if (/\bserve\b/.test(words)) score = 3;
	else if (unit === 'cup' && extra.length === 0) score = 4;
	else if (unit === 'slice') score = 5;
	else if (unit === 'piece' || /\bpiece\b/.test(words)) score = 6;
	else if (extra.length === 0) score = 7;
	else score = 8;
	if (/[A-Z]/.test(words)) score += 10; // e.g. "Cadbury", "Devondale"
	return score;
}

function servingName(m: Measure): string {
	const [unit, ...extra] = m.d;
	return extra.length ? `1 ${unit} (${extra.join(', ')})` : `1 ${unit}`;
}

// ---- Part 4: putting it together ----

function main() {
	const [afcdPath, measuresPath] = process.argv.slice(2);
	if (!afcdPath || !measuresPath) {
		console.error('Usage: node scripts/build-food-list.ts <afcd.xlsx> <ausnut-measures.xlsx>');
		process.exit(1);
	}

	// Nutrients per 100 g (the "All solids & liquids per 100 g" tab).
	const afcd = readSheet(openZip(readFileSync(afcdPath)), 'All solids & liquids per 100 g');
	const h = headerMap(afcd, 'Public Food Key');
	const col = {
		key: h.col('Public Food Key'),
		code: h.col('Classification'),
		name: h.col('Food Name'),
		// FSANZ gives energy in kJ only, with and without dietary fibre. We use "with dietary
		// fibre", which is how energy is worked out for Australian nutrition labels.
		kj: h.col('Energy with dietary fibre, equated (kJ)'),
		protein: h.col('Protein (g)'),
		fat: h.col('Fat, total (g)'),
		carbs: h.col('Available carbohydrate, with sugar alcohols (g)'),
		sugars: h.col('Total sugars (g)')
	};
	// kcal is only used if the file has its own kcal column (Release 3 does not).
	let kcalCol = -1;
	try {
		kcalCol = h.col('Energy with dietary fibre, equated (kcal)');
	} catch {
		kcalCol = -1;
	}
	const kcalComputed = kcalCol < 0;

	// Household measures (the "AUSNUT 2023" tab), grouped by food key.
	const ms = readSheet(openZip(readFileSync(measuresPath)), 'AUSNUT 2023');
	const mh = headerMap(ms, 'Public food key');
	const mcol = {
		key: mh.col('Public food key'),
		d: [mh.col('Descriptor 1'), mh.col('Descriptor 2'), mh.col('Descriptor 3'), mh.col('Descriptor 4')],
		g: mh.col('Gram amount')
	};
	const measures = new Map<string, Measure[]>();
	ms.slice(mh.at + 1).forEach((r, order) => {
		const key = (r[mcol.key] ?? '').trim();
		const g = num(r[mcol.g]);
		const d = mcol.d.map((i) => (r[i] ?? '').trim()).filter(Boolean);
		// "density" and "millilitres" rows are conversion factors, not servings.
		if (!/^F\d{6}$/.test(key) || g === null || g <= 0 || d.length === 0) return;
		if (d[0] === 'density' || d[0] === 'millilitres') return;
		const list = measures.get(key) ?? [];
		list.push({ d, g, order });
		measures.set(key, list);
	});

	const foods = [];
	let skippedNoEnergy = 0;
	const unknownCodes = new Set<string>();
	for (const r of afcd.slice(h.at + 1)) {
		const key = (r[col.key] ?? '').trim();
		if (!/^F\d{6}$/.test(key)) continue; // blank or note rows
		const kjRaw = num(r[col.kj]);
		if (kjRaw === null) {
			skippedNoEnergy++;
			continue;
		}
		const code = (r[col.code] ?? '').trim();
		const group = GROUP_BY_CODE[code.slice(0, 2)];
		if (!group) unknownCodes.add(code);

		const kcalRaw = kcalComputed ? kjRaw / 4.184 : num(r[kcalCol]);
		const best = (measures.get(key) ?? []).sort((a, b) => measureScore(a) - measureScore(b) || a.order - b.order)[0];

		foods.push({
			key,
			name: (r[col.name] ?? '').replace(/\s+/g, ' ').trim(),
			group: group ?? 'Other',
			kcal: kcalRaw === null ? null : whole(kcalRaw),
			kj: whole(kjRaw),
			protein: oneDp(num(r[col.protein])),
			fat: oneDp(num(r[col.fat])),
			carbs: oneDp(num(r[col.carbs])),
			sugars: oneDp(num(r[col.sugars])),
			serving: best ? { name: servingName(best), g: oneDp(best.g) } : null
		});
	}
	foods.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

	const out = {
		source: {
			afcd: {
				name: 'Australian Food Composition Database – Release 3, Nutrient profiles (per 100 g)',
				url: AFCD_URL,
				release: 'Release 3',
				readOn: READ_ON
			},
			measures: { name: 'AUSNUT 2023 – Food measures', url: MEASURES_URL, readOn: READ_ON },
			licence: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
			attribution: '© Food Standards Australia New Zealand',
			energy: 'Energy with dietary fibre, equated (kJ)',
			carbs: 'Available carbohydrate, with sugar alcohols',
			groups: 'FSANZ AFCD food groups, by the first two digits of the classification code'
		},
		kcalComputed,
		foods
	};

	const target = resolve(import.meta.dirname, '../src/lib/server/food-list.json');
	const json = JSON.stringify(out);
	writeFileSync(target, json);

	const withServing = foods.filter((f) => f.serving).length;
	console.log(`Wrote ${target}`);
	console.log(`${foods.length} foods, ${new Set(foods.map((f) => f.group)).size} groups, ${withServing} with a serving.`);
	console.log(`Skipped (no energy value): ${skippedNoEnergy}. kcal ${kcalComputed ? 'computed as kJ / 4.184' : 'from the file'}.`);
	console.log(`Size: ${(Buffer.byteLength(json) / 1024).toFixed(0)} KB.`);
	if (unknownCodes.size) console.log(`Codes with no known group (shown as "Other"): ${[...unknownCodes].join(', ')}`);
}

main();
