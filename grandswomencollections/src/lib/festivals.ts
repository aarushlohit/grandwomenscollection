export type FestivalId =
  | "new-year"
  | "pongal"
  | "republic-day"
  | "holi"
  | "tamil-puthandu"
  | "independence-day"
  | "onam"
  | "navaratri"
  | "diwali"
  | "christmas";

export type FestivalMode = "auto" | "none" | FestivalId;

export type FestivalMotif = "confetti" | "toran" | "diya" | "stars" | "tricolor" | "petals" | "kasavu";

export interface FestivalTheme {
  id: FestivalId;
  name: string;
  greeting: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  secondaryHex: string;
  ribbonBg: string;
  ribbonBorder: string;
  ribbonText: string;
  motif: FestivalMotif;
  dateHint: string;
}

interface FestivalWindow {
  id: FestivalId;
  /** Exact IST [startMonthDay, endMonthDay] ranges keyed by year when movable. */
  byYear?: Record<number, [string, string]>;
  /** Fixed annual IST range [MM-DD, MM-DD]; supports year wrap (e.g. 12-30 to 01-05). */
  fixed?: [string, string];
}

const FESTIVAL_WINDOWS: FestivalWindow[] = [
  { id: "new-year", fixed: ["12-30", "01-05"] },
  { id: "pongal", fixed: ["01-13", "01-17"] },
  { id: "republic-day", fixed: ["01-25", "01-27"] },
  {
    id: "holi",
    byYear: {
      2026: ["03-03", "03-05"],
      2027: ["03-21", "03-23"],
      2028: ["03-10", "03-12"],
      2029: ["02-28", "03-02"],
      2030: ["03-19", "03-21"],
    },
  },
  { id: "tamil-puthandu", fixed: ["04-13", "04-15"] },
  { id: "independence-day", fixed: ["08-14", "08-16"] },
  {
    id: "onam",
    byYear: {
      2026: ["08-24", "08-28"],
      2027: ["09-10", "09-14"],
      2028: ["08-30", "09-03"],
      2029: ["08-20", "08-24"],
      2030: ["09-08", "09-12"],
    },
  },
  {
    id: "navaratri",
    byYear: {
      2026: ["10-11", "10-21"],
      2027: ["09-30", "10-10"],
      2028: ["09-19", "09-28"],
      2029: ["10-08", "10-17"],
      2030: ["09-27", "10-07"],
    },
  },
  {
    id: "diwali",
    byYear: {
      2026: ["11-06", "11-11"],
      2027: ["10-27", "11-01"],
      2028: ["10-15", "10-20"],
      2029: ["11-03", "11-08"],
      2030: ["10-24", "10-29"],
    },
  },
  { id: "christmas", fixed: ["12-20", "12-29"] },
];

export const FESTIVAL_IDS: FestivalId[] = [
  "new-year",
  "pongal",
  "republic-day",
  "holi",
  "tamil-puthandu",
  "independence-day",
  "onam",
  "navaratri",
  "diwali",
  "christmas",
];

function getIstParts(date: Date): { year: number; monthDay: string } {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  const [yearStr, monthStr, dayStr] = formatted.split("-");
  return {
    year: Number(yearStr),
    monthDay: `${monthStr}-${dayStr}`,
  };
}

function isWithinRange(monthDay: string, start: string, end: string): boolean {
  if (start <= end) {
    return monthDay >= start && monthDay <= end;
  }
  // Wraps across year boundary (e.g. 12-30 -> 01-05).
  return monthDay >= start || monthDay <= end;
}

export function buildFestivalTheme(id: FestivalId, year: number): FestivalTheme {
  switch (id) {
    case "new-year":
      return {
        id,
        name: "New Year",
        greeting: `Happy New Year ${year}`,
        subtitle: "Timeless weaves for a radiant year ahead",
        badge: `${year} Festive Edit`,
        accentHex: "#d4a853",
        secondaryHex: "#f3dfb0",
        ribbonBg: "linear-gradient(90deg, rgba(24,18,12,0.92), rgba(45,32,16,0.92), rgba(24,18,12,0.92))",
        ribbonBorder: "rgba(229,194,122,0.5)",
        ribbonText: "#f6e5bd",
        motif: "confetti",
        dateHint: "Dec 30 – Jan 5",
      };
    case "pongal":
      return {
        id,
        name: "Pongal & Sankranti",
        greeting: "Happy Pongal",
        subtitle: "Golden Kanchi silks for harvest & gratitude",
        badge: "Pongal Special",
        accentHex: "#d9921e",
        secondaryHex: "#4d7c4f",
        ribbonBg: "linear-gradient(90deg, rgba(58,34,12,0.93), rgba(82,50,14,0.93), rgba(38,61,38,0.93))",
        ribbonBorder: "rgba(232,182,78,0.55)",
        ribbonText: "#fae8b8",
        motif: "toran",
        dateHint: "Jan 13 – Jan 17",
      };
    case "republic-day":
      return {
        id,
        name: "Republic Day",
        greeting: "Happy Republic Day",
        subtitle: "Celebrating India's timeless handloom legacy",
        badge: "Heritage India",
        accentHex: "#d9772c",
        secondaryHex: "#2d6a4f",
        ribbonBg: "linear-gradient(90deg, rgba(164,84,26,0.92), rgba(24,20,16,0.92), rgba(29,77,54,0.92))",
        ribbonBorder: "rgba(244,238,225,0.4)",
        ribbonText: "#faf6ee",
        motif: "tricolor",
        dateHint: "Jan 25 – Jan 27",
      };
    case "holi":
      return {
        id,
        name: "Holi",
        greeting: "Happy Holi",
        subtitle: "Jewel-toned silks & joyful hues",
        badge: "Festival of Colours",
        accentHex: "#c94c7a",
        secondaryHex: "#e6a635",
        ribbonBg: "linear-gradient(90deg, rgba(112,32,68,0.92), rgba(140,68,28,0.92), rgba(36,88,92,0.92))",
        ribbonBorder: "rgba(245,198,214,0.45)",
        ribbonText: "#fff3f7",
        motif: "petals",
        dateHint: "March (lunar)",
      };
    case "tamil-puthandu":
      return {
        id,
        name: "Tamil Puthandu / Ugadi / Vishu",
        greeting: "Iniya Puthandu Nalvazhthukkal",
        subtitle: "New beginnings draped in pure mulberry silk",
        badge: "New Year Edit",
        accentHex: "#d89b28",
        secondaryHex: "#557a46",
        ribbonBg: "linear-gradient(90deg, rgba(46,30,12,0.93), rgba(74,48,14,0.93), rgba(40,60,34,0.93))",
        ribbonBorder: "rgba(233,190,88,0.55)",
        ribbonText: "#f9e9be",
        motif: "toran",
        dateHint: "Apr 13 – Apr 15",
      };
    case "independence-day":
      return {
        id,
        name: "Independence Day",
        greeting: "Happy Independence Day",
        subtitle: "Honouring Indian craft & master weavers",
        badge: "Handloom Pride",
        accentHex: "#d9772c",
        secondaryHex: "#2d6a4f",
        ribbonBg: "linear-gradient(90deg, rgba(164,84,26,0.92), rgba(24,20,16,0.92), rgba(29,77,54,0.92))",
        ribbonBorder: "rgba(244,238,225,0.4)",
        ribbonText: "#faf6ee",
        motif: "tricolor",
        dateHint: "Aug 14 – Aug 16",
      };
    case "onam":
      return {
        id,
        name: "Onam",
        greeting: "Happy Onam",
        subtitle: "Ivory kasavu elegance & antique gold borders",
        badge: "Onam Edit",
        accentHex: "#c99a32",
        secondaryHex: "#f4ede0",
        ribbonBg: "linear-gradient(90deg, rgba(36,28,16,0.93), rgba(76,56,22,0.93), rgba(36,28,16,0.93))",
        ribbonBorder: "rgba(230,196,112,0.6)",
        ribbonText: "#fbf1d6",
        motif: "kasavu",
        dateHint: "Aug–Sep (lunar)",
      };
    case "navaratri":
      return {
        id,
        name: "Navaratri & Dussehra",
        greeting: "Shubh Navaratri",
        subtitle: "Nine nights of heritage silk & temple jewellery",
        badge: "Festive Nine",
        accentHex: "#b8433e",
        secondaryHex: "#e5b856",
        ribbonBg: "linear-gradient(90deg, rgba(78,22,22,0.93), rgba(46,20,16,0.93), rgba(86,56,18,0.93))",
        ribbonBorder: "rgba(234,190,100,0.5)",
        ribbonText: "#fae8c8",
        motif: "toran",
        dateHint: "Sep–Oct (lunar)",
      };
    case "diwali":
      return {
        id,
        name: "Deepavali / Diwali",
        greeting: "Happy Deepavali",
        subtitle: "Luminous zari weaves & festive splendour",
        badge: "Festival of Lights",
        accentHex: "#e0a532",
        secondaryHex: "#f8d98b",
        ribbonBg: "linear-gradient(90deg, rgba(30,16,12,0.94), rgba(68,38,14,0.94), rgba(30,16,12,0.94))",
        ribbonBorder: "rgba(244,198,98,0.6)",
        ribbonText: "#fce9b5",
        motif: "diya",
        dateHint: "Oct–Nov (lunar)",
      };
    case "christmas":
      return {
        id,
        name: "Christmas",
        greeting: "Season's Greetings",
        subtitle: "Heirloom silk gifting for warm celebrations",
        badge: "Holiday Edit",
        accentHex: "#c99b3b",
        secondaryHex: "#8c2f39",
        ribbonBg: "linear-gradient(90deg, rgba(72,20,26,0.93), rgba(22,42,32,0.93), rgba(72,20,26,0.93))",
        ribbonBorder: "rgba(229,194,122,0.5)",
        ribbonText: "#f9ecd0",
        motif: "stars",
        dateHint: "Dec 20 – Dec 29",
      };
  }
}

export const FESTIVAL_OPTIONS: Array<{ value: FestivalMode; label: string; hint: string }> = [
  { value: "auto", label: "Automatic (by festival date)", hint: "Decorates itself automatically in IST" },
  { value: "none", label: "Off (no decorations)", hint: "Keep standard year-round styling" },
  ...FESTIVAL_IDS.map((id) => {
    const theme = buildFestivalTheme(id, 2027);
    return { value: id, label: theme.name, hint: theme.dateHint };
  }),
];

/**
 * Resolves the active festival theme for the given date (in IST / Asia/Kolkata)
 * or respects an explicit admin override (`"auto" | "none" | FestivalId`).
 */
export function getActiveFestival(
  date: Date = new Date(),
  mode: FestivalMode = "auto",
): FestivalTheme | null {
  const { year, monthDay } = getIstParts(date);
  const displayYear = monthDay >= "12-28" ? year + 1 : year;

  if (mode === "none") return null;
  if (mode !== "auto" && FESTIVAL_IDS.includes(mode)) {
    return buildFestivalTheme(mode, displayYear);
  }

  for (const win of FESTIVAL_WINDOWS) {
    if (win.fixed) {
      if (isWithinRange(monthDay, win.fixed[0], win.fixed[1])) {
        return buildFestivalTheme(win.id, win.id === "new-year" ? displayYear : year);
      }
      continue;
    }
    const range = win.byYear?.[year];
    if (range && isWithinRange(monthDay, range[0], range[1])) {
      return buildFestivalTheme(win.id, year);
    }
  }

  return null;
}
