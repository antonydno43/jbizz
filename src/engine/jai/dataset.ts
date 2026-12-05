/**
 * Labeled evaluation dataset for the JAI quality gate. It is SYNTHETIC: generated from hand-written
 * command templates × name/amount/SKU fills × politeness variants (≥300 examples per language).
 * It must be complemented with real, consented organization feedback (engine_feedback) over time.
 */
import type { IntentName } from "./classifier";
import type { LabeledExample } from "./evaluate";
import type { Language } from "./language";

type T = [IntentName | "unknown", string];

const NAMES_EN = ["Rajesh", "Amit Sharma", "Priya", "Sunil Verma", "Neha", "Vikram", "Anita Singh", "Rohit", "Meera", "Karan"];
const NAMES_HI: [string, string][] = [["राजेश", "rajesh"], ["अमित शर्मा", "amit sharma"], ["प्रिया", "priya"], ["सुनील", "sunil"], ["नेहा", "neha"]];
const AMOUNTS_EN: [string, number][] = [["12,000", 1200000], ["12k", 1200000], ["25 thousand", 2500000], ["5000", 500000], ["1.5 lakh", 15000000], ["₹7,500", 750000]];
const AMOUNTS_HI: [string, number][] = [["12,000", 1200000], ["१२०००", 1200000], ["5000", 500000], ["पांच हज़ार", 500000], ["25 हज़ार", 2500000]];
const SKUS = ["ABC", "PEN-01", "XL200", "WIDGET"];
const QTYS = [5, 50, 120];
const DAYS_EN = ["tomorrow", "on Monday", "next Monday", "on 15th"];
const STAGES = ["proposal", "negotiation", "contacted", "lost"];

const EN: T[] = [
  ["create_invoice", "Create an invoice for {n} for {a}"], ["create_invoice", "make invoice for {n} of {a}"], ["create_invoice", "generate a new invoice for {n} worth {a}"], ["create_invoice", "Create an invoice for {a} and send it to {n}"],
  ["create_quote", "Create a quote for {n} for {a}"], ["create_quote", "prepare quotation for {n}"],
  ["record_payment", "Record payment of {a} from {n}"], ["record_payment", "I received {a} from {n}"], ["record_payment", "{n} has paid {a}"],
  ["add_contact", "Add a new contact {n}"], ["add_contact", "create customer {n}"], ["add_contact", "save {n} as a customer"],
  ["add_lead", "Add a new lead {n}"], ["add_lead", "create lead for {n} worth {a}"], ["add_lead", "log a lead from {n}"],
  ["move_lead_stage", "Move {n} lead to {st}"], ["move_lead_stage", "change lead stage of {n} to {st}"], ["move_lead_stage", "mark the lead of {n} as {st}"],
  ["schedule_followup", "Schedule a follow-up with {n} {d}"], ["schedule_followup", "I need to follow up with {n} {d}"], ["schedule_followup", "set follow-up for {n} {d}"],
  ["send_reminder", "Remind customers whose invoices are overdue"], ["send_reminder", "send payment reminders to {n}"], ["send_reminder", "send reminder to all customers with pending dues"],
  ["check_stock", "Check stock of product {s}"], ["check_stock", "how much stock of {s} is left"], ["check_stock", "show stock level for item {s}"],
  ["add_stock", "Add {q} units of product {s}"], ["add_stock", "received {q} pieces of item {s}"], ["add_stock", "increase stock of {s} by {q} units"],
  ["create_expense", "Add an expense of {a} for fuel"], ["create_expense", "record expense {a} for rent"], ["create_expense", "log new expense {a}"],
  ["show_report", "Show me today's sales"], ["show_report", "Show the GST report for this month"], ["show_report", "Open the expense report"], ["show_report", "give me the sales report for last month"],
  ["summarize_day", "Summarize my day"], ["summarize_day", "give me today's business summary"], ["summarize_day", "daily briefing"],
  ["find_customer", "Find customer {n}"], ["find_customer", "search for contact {n}"], ["find_customer", "show me the details of customer {n}"],
  ["find_invoice", "Find invoice number 1042"], ["find_invoice", "search invoices of {n}"],
  ["identify_overdue_payments", "Which customers have pending payments?"], ["identify_overdue_payments", "List overdue invoices"], ["identify_overdue_payments", "show all unpaid invoices"],
  ["analyze_revenue", "Analyze my revenue trend"], ["analyze_revenue", "compare this month sales with last month"], ["analyze_revenue", "how is my revenue growth"],
  ["forecast_cash_flow", "Forecast my cash flow for the next 30 days"], ["forecast_cash_flow", "predict next month collections"],
  ["suggest_reorder", "Suggest items to reorder"], ["suggest_reorder", "what should I reorder"], ["suggest_reorder", "which products need restock"],
  ["summarize_customer", "Summarize customer {n}"], ["summarize_customer", "give me a summary of customer {n}"],
  ["summarize_lead", "Summarize lead {n}"], ["summarize_lead", "give me an overview of the lead {n}"],
  ["generate_message", "Write a payment reminder message for {n}"], ["generate_message", "draft an email to {n}"], ["generate_message", "compose a whatsapp message for {n}"],
  ["create_task", "Create a task to call {n} {d}"], ["create_task", "add a new task: prepare quotation"], ["create_task", "remind me to call {n} {d}"],
  ["unknown", "hello"], ["unknown", "what is the weather today"], ["unknown", "tell me a joke"], ["unknown", "thank you"], ["unknown", "who won the cricket match"], ["unknown", "good morning"],
];

const HING: T[] = [
  ["create_invoice", "{n} ke liye {a} ka bill banao"], ["create_invoice", "{n} ka {a} ka invoice banao"], ["create_invoice", "{a} ka bill {n} ko banao"],
  ["create_quote", "{n} ke liye quotation banao"], ["create_quote", "{n} ko quote bhejo"],
  ["record_payment", "{n} se {a} payment mila"], ["record_payment", "payment mili {n} se {a}"], ["record_payment", "{n} ka {a} ka bhugtan mila"],
  ["add_contact", "naya contact {n} jodo"], ["add_contact", "{n} ko customer me add karo"],
  ["add_lead", "naya lead {n} jodo"], ["add_lead", "{n} ka lead add karo"],
  ["move_lead_stage", "lead {n} ko {st} stage me badlo"], ["move_lead_stage", "{n} ka lead {st} me badlo"],
  ["schedule_followup", "kal mujhe {n} ko follow-up bhejna hai"], ["schedule_followup", "{n} ka follow-up schedule karo"], ["schedule_followup", "agle hafte {n} se follow-up karna hai"],
  ["send_reminder", "overdue customers ko reminder bhejo"], ["send_reminder", "{n} ko payment reminder bhejo"], ["send_reminder", "baki payment ke liye yaad dilao"],
  ["check_stock", "{s} ka stock kitna hai"], ["check_stock", "{s} product ka stock dikhao"], ["check_stock", "stock check karo {s}"],
  ["add_stock", "{s} product me {q} units add karo"], ["add_stock", "{q} units {s} product ka stock add karo"], ["add_stock", "{s} ka {q} pcs maal aaya"],
  ["create_expense", "{a} ka kharcha darj karo"], ["create_expense", "naya kharcha {a} jodo"],
  ["show_report", "aaj ki bikri dikhao"], ["show_report", "is mahine ki sales report dikhao"], ["show_report", "gst report dikhao"],
  ["summarize_day", "aaj ka hisab batao"], ["summarize_day", "mere din ka saransh"],
  ["find_customer", "{n} customer ko dhundo"], ["find_customer", "customer {n} dhundo"],
  ["find_invoice", "invoice {n} dhundo"], ["find_invoice", "{n} ka bill dikhao"],
  ["identify_overdue_payments", "kaun se customers ka payment baki hai"], ["identify_overdue_payments", "baki payments dikhao"],
  ["analyze_revenue", "mera revenue trend analyze karo"], ["analyze_revenue", "bikri ka trend dikhao"],
  ["forecast_cash_flow", "agle mahine ka cash flow forecast batao"], ["forecast_cash_flow", "cash flow anumaan batao"],
  ["suggest_reorder", "kaunse items reorder karne hain"], ["suggest_reorder", "reorder suggest karo"],
  ["summarize_customer", "{n} customer ka saransh batao"], ["summarize_customer", "customer {n} ka summary batao"],
  ["summarize_lead", "{n} lead ka summary batao"], ["summarize_lead", "lead {n} ka saransh batao"],
  ["generate_message", "{n} ko payment reminder ka message likho"], ["generate_message", "{n} ko email likho"],
  ["create_task", "naya task banao {n} ko call karna"], ["create_task", "{n} ko call karne ka task banao"],
  ["unknown", "namaste"], ["unknown", "aaj mausam kaisa hai"], ["unknown", "dhanyawad"], ["unknown", "tum kaise ho"],
];

const HIN: T[] = [
  ["create_invoice", "{n} के लिए {a} का बिल बनाओ"], ["create_invoice", "{a} का इनवॉइस {n} को बनाओ"],
  ["create_quote", "{n} के लिए कोटेशन बनाओ"], ["create_quote", "{n} का कोटेशन बनाओ"],
  ["record_payment", "{n} से {a} का भुगतान मिला"], ["record_payment", "{a} का पेमेंट {n} से मिला"],
  ["add_contact", "नया संपर्क {n} जोड़ो"], ["add_contact", "ग्राहक {n} जोड़ो"],
  ["add_lead", "नया लीड {n} जोड़ो"], ["add_lead", "{n} का लीड जोड़ो"],
  ["move_lead_stage", "{n} का लीड बदलो"], ["move_lead_stage", "लीड {n} को आगे बदलो"],
  ["schedule_followup", "कल {n} को फॉलो-अप भेजना है"], ["schedule_followup", "{n} का फॉलो-अप शेड्यूल करो"],
  ["send_reminder", "{n} को रिमाइंडर भेजो"], ["send_reminder", "बकाया ग्राहकों को याद दिलाओ"],
  ["check_stock", "{s} का स्टॉक कितना है"], ["check_stock", "स्टॉक दिखाओ {s}"],
  ["add_stock", "{s} प्रोडक्ट में {q} यूनिट जोड़ो"], ["add_stock", "{s} प्रोडक्ट के {q} नग माल जोड़ो"],
  ["create_expense", "{a} का खर्चा दर्ज करो"], ["create_expense", "नया खर्चा {a} जोड़ो"],
  ["show_report", "आज की बिक्री दिखाओ"], ["show_report", "रिपोर्ट दिखाओ"],
  ["summarize_day", "आज का हिसाब बताओ"], ["summarize_day", "आज का सारांश बताओ"],
  ["find_customer", "ग्राहक {n} को ढूंढो"], ["find_customer", "{n} ग्राहक खोजो"],
  ["find_invoice", "बिल {n} ढूंढो"], ["find_invoice", "इनवॉइस {n} खोजो"],
  ["identify_overdue_payments", "कौन से ग्राहकों का भुगतान बाकी है"], ["identify_overdue_payments", "बकाया भुगतान दिखाओ"],
  ["analyze_revenue", "बिक्री का ट्रेंड बताओ"], ["analyze_revenue", "बिक्री का ट्रेंड दिखाओ"],
  ["forecast_cash_flow", "अगले महीने का कैशफ्लो अनुमान बताओ"], ["forecast_cash_flow", "कैशफ्लो का अनुमान दिखाओ"],
  ["suggest_reorder", "कौन से आइटम रीऑर्डर करने हैं"], ["suggest_reorder", "रीऑर्डर सुझाओ"],
  ["summarize_customer", "{n} ग्राहक का सारांश बताओ"], ["summarize_customer", "ग्राहक {n} का सारांश दिखाओ"],
  ["summarize_lead", "{n} लीड का सारांश बताओ"], ["summarize_lead", "लीड {n} का सारांश दिखाओ"],
  ["generate_message", "{n} को रिमाइंडर संदेश लिखो"], ["generate_message", "{n} को संदेश लिखो"],
  ["create_task", "नया टास्क बनाओ {n} को कॉल करना"], ["create_task", "{n} को कॉल करने का टास्क बनाओ"],
  ["unknown", "नमस्ते"], ["unknown", "मौसम कैसा है"], ["unknown", "धन्यवाद"], ["unknown", "आप कैसे हैं"],
];

const PREFIX: Record<Language, string[]> = { en: ["", "please ", "can you ", "jai, "], hinglish: ["", "please ", "jai ", "bhai "], hi: ["", "कृपया ", "जय ", ""] };
const SUFFIX = ["", " please", "?", "."];

function generate(language: Language, templates: T[], reps: number): LabeledExample[] {
  const out: LabeledExample[] = [];
  const seen = new Set<string>();
  const hi = language === "hi";
  templates.forEach(([intent, tpl], ti) => {
    for (let k = 0; k < reps; k++) {
      const nameIdx = (k * 3 + ti) % (hi ? NAMES_HI.length : NAMES_EN.length);
      const [name, nameExpect] = hi ? NAMES_HI[nameIdx] : [NAMES_EN[nameIdx], NAMES_EN[nameIdx]];
      const amts = hi ? AMOUNTS_HI : AMOUNTS_EN;
      const [amtText, amtMinor] = amts[(k + ti) % amts.length];
      const sku = SKUS[(k + ti) % SKUS.length];
      const qty = QTYS[(k + 2 * ti) % QTYS.length];
      const stage = STAGES[(k + ti) % STAGES.length];
      let text = tpl.replace("{n}", name).replace("{a}", amtText).replace("{s}", sku).replace("{q}", String(qty)).replace("{st}", stage).replace("{d}", DAYS_EN[k % DAYS_EN.length]);
      const prefixes = PREFIX[language];
      text = `${prefixes[k % prefixes.length]}${text}${SUFFIX[Math.floor(k / prefixes.length) % SUFFIX.length]}`.trim();
      if (seen.has(text)) continue;
      seen.add(text);
      const entities: NonNullable<LabeledExample["entities"]> = {};
      if (intent !== "unknown") {
        if (tpl.includes("{a}") && !["create_lead"].includes(intent)) entities.amountMinor = amtMinor;
        if (tpl.includes("{q}")) entities.quantity = qty;
        if (tpl.includes("{n}") && ["create_invoice", "record_payment", "add_contact", "add_lead", "schedule_followup", "find_customer", "summarize_customer", "summarize_lead", "create_quote", "move_lead_stage"].includes(intent)) entities.personQuery = nameExpect;
      }
      out.push({ text, intent, language, entities: Object.keys(entities).length ? entities : undefined });
    }
  });
  return out;
}

export function buildDataset(): Record<Language, LabeledExample[]> {
  return { en: generate("en", EN, 12), hinglish: generate("hinglish", HING, 12), hi: generate("hi", HIN, 12) };
}
