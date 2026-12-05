/**
 * JAI language layer: normalisation, tokenisation, English/Hindi/Hinglish lexicon and light transliteration.
 * Everything is rule/dictionary based and deterministic — no external model.
 */
export type Language = "en" | "hi" | "hinglish";

const DEV_DIGITS = "०१२३४५६७८९";
export function normalizeDigits(s: string): string {
  return s.replace(/[०-९]/g, (ch) => String(DEV_DIGITS.indexOf(ch)));
}

const nfc = (s: string) => s.normalize("NFC");

/** Hindi / Hinglish word → canonical English token. */
const RAW_LEXICON: Record<string, string> = {
  // verbs
  banao: "create", banana: "create", banado: "create", banaiye: "create", bana: "create",
  jodo: "add", jodna: "add", daalo: "add", dalo: "add", daal: "add", daalna: "add",
  dikhao: "show", dikha: "show", dikhana: "show", batao: "show", bata: "show", batana: "show", dikhaiye: "show",
  bhejo: "send", bhejna: "send", bhej: "send", bhejiye: "send",
  dhundo: "find", khojo: "find", dhoondo: "find",
  likho: "write", likhna: "write", darj: "record", badlo: "move", badal: "move", jaanch: "check",
  // nouns
  bill: "invoice", chalan: "invoice", kotation: "quote", grahak: "customer", sampark: "contact",
  maal: "stock", bhugtan: "payment", kharcha: "expense", kharch: "expense", kharche: "expense",
  bikri: "sales", saransh: "summary", hisab: "summary", hisaab: "summary", kaam: "task",
  sandesh: "message", din: "day", anumaan: "forecast", purvanuman: "forecast",
  mila: "received", mili: "received", mile: "received", aaya: "received", aayi: "received", prapt: "received",
  baki: "pending", baaki: "pending", bakaya: "pending",
  aaj: "today", kal: "tomorrow", parso: "dayaftertomorrow",
  kaun: "which", kaunse: "which", kaunsa: "which", kon: "which", kitna: "how", kitne: "how",
  naya: "new", nayi: "new", naye: "new", rupaye: "rupees", rupay: "rupees",
  somvar: "monday", mangalvar: "tuesday", budhvar: "wednesday", guruvar: "thursday", veervar: "thursday", shukravar: "friday", shanivar: "saturday", ravivar: "sunday",
  // number words
  ek: "one", teen: "three", char: "four", paanch: "five", panch: "five", chhe: "six", saat: "seven", aath: "eight", nau: "nine", das: "ten",
  bees: "twenty", pachees: "twentyfive", tees: "thirty", chalis: "forty", pachas: "fifty", sau: "hundred", hazaar: "thousand", hazar: "thousand", lac: "lakh",
  // Devanagari
  बनाओ: "create", बनाना: "create", बनाइए: "create", बनाएं: "create",
  जोड़ो: "add", जोड़ना: "add", डालो: "add", जोड़ें: "add", जोड़िए: "add",
  दिखाओ: "show", दिखाना: "show", बताओ: "show", बताइए: "show", दिखाइए: "show",
  भेजो: "send", भेजना: "send", भेजें: "send", ढूंढो: "find", खोजो: "find", ढूँढो: "find",
  लिखो: "write", दर्ज: "record", बदलो: "move", जांच: "check",
  बिल: "invoice", चालान: "invoice", इनवॉइस: "invoice", कोटेशन: "quote",
  ग्राहक: "customer", ग्राहकों: "customer", संपर्क: "contact", लीड: "lead", रिपोर्ट: "report",
  माल: "stock", स्टॉक: "stock", भुगतान: "payment", पेमेंट: "payment",
  मिला: "received", मिली: "received", मिले: "received",
  खर्चा: "expense", खर्च: "expense", एक्सपेंस: "expense", बाकी: "pending", बकाया: "pending",
  बिक्री: "sales", आज: "today", कल: "tomorrow", परसों: "dayaftertomorrow",
  सारांश: "summary", हिसाब: "summary", काम: "task", टास्क: "task", अनुमान: "forecast",
  कौन: "which", कौनसे: "which", कितना: "how", कितने: "how", संदेश: "message", मैसेज: "message",
  रिमाइंडर: "reminder", नया: "new", नई: "new", नए: "new", रुपये: "rupees", रुपए: "rupees",
  ट्रेंड: "trend", कैशफ्लो: "cashflow", रीऑर्डर: "reorder", आइटम: "item", प्रोडक्ट: "product", यूनिट: "units", नग: "units",
  एक: "one", पांच: "five", पाँच: "five", दस: "ten", बीस: "twenty", पचास: "fifty", सौ: "hundred", हज़ार: "thousand", हजार: "thousand", लाख: "lakh",
  स्टेज: "stage", दिन: "day",
  सोमवार: "monday", मंगलवार: "tuesday", बुधवार: "wednesday", गुरुवार: "thursday", शुक्रवार: "friday", शनिवार: "saturday", रविवार: "sunday",
};
export const LEXICON: Record<string, string> = Object.fromEntries(Object.entries(RAW_LEXICON).map(([k, v]) => [nfc(k), v]));

const RAW_FILLERS = [
  "mujhe", "mera", "meri", "mere", "hai", "hain", "hoga", "chahiye", "karo", "kar", "karna", "karne", "kijiye", "ko", "ka", "ke", "ki", "se", "ne", "mein", "par", "aur", "bhai", "ji",
  "jai", "please", "pls", "plz", "kindly", "hey", "hi", "can", "could", "you", "jaldi", "zara", "yeh", "ye", "woh",
  "मुझे", "मेरा", "मेरी", "है", "हैं", "चाहिए", "करो", "कीजिए", "कृपया", "को", "का", "के", "की", "से", "में", "पर", "और", "जय", "कर", "करना", "करने",
];
export const FILLERS = new Set(RAW_FILLERS.map(nfc));

/** Multi-word phrases collapsed before tokenisation. */
const PHRASES: [RegExp, string][] = [
  [/follow[\s-]?up/g, " followup "],
  [/फॉलो[\s-]?अप/g, " followup "],
  [/cash[\s-]?flow/g, " cashflow "],
  [/yaad\s+dila\w*/g, " remind "],
  [/याद\s+दिला\w*/g, " remind "],
  [/agle\s+hafte/g, " next week "],
  [/अगले\s+हफ्ते/g, " next week "],
  [/is\s+hafte/g, " this week "],
  [/इस\s+हफ्ते/g, " this week "],
  [/pichle\s+hafte/g, " last week "],
  [/is\s+mahine|isi\s+mahine/g, " this month "],
  [/इस\s+महीने/g, " this month "],
  [/pichle\s+mahine/g, " last month "],
  [/पिछले\s+महीने/g, " last month "],
  [/agle\s+mahine/g, " next month "],
  [/अगले\s+महीने/g, " next month "],
  [/ke\s+liye/g, " for "],
  [/के\s+लिए/g, " for "],
  [/day\s+after\s+tomorrow/g, " dayaftertomorrow "],
];

export function canonicalize(raw: string): string[] {
  let s = nfc(normalizeDigits(raw)).toLowerCase();
  s = s.replace(/₹/g, " rs ").replace(/(\d),(?=\d)/g, "$1").replace(/'s\b/g, "");
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  s = s.replace(/(\d)([a-z]+)/g, "$1 $2");
  const raw2 = s.match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? [];
  const out: string[] = [];
  for (const tok of raw2) {
    if (FILLERS.has(tok)) continue;
    out.push(LEXICON[tok] ?? tok);
  }
  return out;
}

export function detectLanguage(raw: string): Language {
  if (/[\u0900-\u097F]/.test(raw)) return "hi";
  const toks = nfc(raw).toLowerCase().match(/[a-z]+/g) ?? [];
  const markers = toks.filter((t) => t in LEXICON && /^[a-z]+$/.test(t) && !["bill", "sales"].includes(t)).length + toks.filter((t) => FILLERS.has(t) && ["ko", "ka", "ke", "ki", "se", "hai", "karo", "mujhe", "chahiye", "mein"].includes(t)).length;
  return markers > 0 ? "hinglish" : "en";
}

/* ───── Devanagari → Latin transliteration (names, business terms) ───── */
const CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", च: "ch", छ: "chh", ज: "j", झ: "jh", ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n", प: "p", फ: "f", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const INDEP: Record<string, string> = { अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऋ: "ri" };
const MATRA: Record<string, string> = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri" };
const VIRAMA = "्";

export function transliterate(text: string): string {
  const chars = [...nfc(text)];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    if (CONS[c]) {
      out += CONS[c];
      if (next === undefined || next === VIRAMA || MATRA[next] !== undefined || next === " ") continue;
      out += "a";
    } else if (MATRA[c]) out += MATRA[c];
    else if (INDEP[c]) out += INDEP[c];
    else if (c === "ं" || c === "ँ") out += "n";
    else if (c === "ः") out += "h";
    else if (c === VIRAMA || c === "़") continue;
    else out += c;
  }
  return out;
}

export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);
