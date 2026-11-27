// Minimaler Leser für MARC21-XML-Datensätze der DNB (ohne DOM, läuft überall)

export interface MarcField {
  tag: string;
  ind1: string;
  ind2: string;
  /** Unterfelder in Originalreihenfolge */
  subfields: [code: string, value: string][];
}

export interface MarcRecord {
  /** Datensatzkopf; Position 6 = Art des Inhalts (a = Text, i = Tonaufnahme …) */
  leader: string;
  /** Steuerfelder (001–009); manche wie 007 kommen mehrfach vor */
  controlFields: Record<string, string[]>;
  fields: MarcField[];
}

/**
 * Entfernt XML-Entities und die MARC-Nichtsortierzeichen (U+0098/U+009C), z. B. «&#152;Der&#156; Hobbit».
 * Wandelt zerlegte Umlaute (die DNB liefert «u» + Trema) in die übliche Form «ü» (Unicode NFC),
 * sonst stimmen nachgeschlagene und getippte Texte nicht überein.
 */
export function decodeMarcText(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[\u0098\u009c]/g, '')
    .normalize('NFC')
    .trim();
}

/** Liest alle Datensätze aus einer SRU-Antwort */
export function parseMarcRecords(xml: string): MarcRecord[] {
  const records = xml.match(/<record xmlns="http:\/\/www\.loc\.gov\/MARC21\/slim"[\s\S]*?<\/record>/g) ?? [];
  return records.map((rec) => {
    const leader = rec.match(/<leader>([^<]*)<\/leader>/)?.[1] ?? '';
    const controlFields: Record<string, string[]> = {};
    for (const m of rec.matchAll(/<controlfield tag="(\d+)">([^<]*)<\/controlfield>/g)) {
      (controlFields[m[1]!] ??= []).push(decodeMarcText(m[2]!));
    }
    const fields: MarcField[] = [];
    for (const m of rec.matchAll(/<datafield tag="(\d+)" ind1="(.)" ind2="(.)">([\s\S]*?)<\/datafield>/g)) {
      const subfields = [...m[4]!.matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)].map(
        (s) => [s[1]!, decodeMarcText(s[2]!)] as [string, string],
      );
      fields.push({ tag: m[1]!, ind1: m[2]!, ind2: m[3]!, subfields });
    }
    return { leader, controlFields, fields };
  });
}

/** Erstes Unterfeld mit diesem Code oder leerer Text */
export function sub(field: MarcField | undefined, code: string): string {
  return field?.subfields.find(([c]) => c === code)?.[1] ?? '';
}

export function fieldsOf(record: MarcRecord, tag: string): MarcField[] {
  return record.fields.filter((f) => f.tag === tag);
}
