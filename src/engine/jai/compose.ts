/**
 * JAI message composer: a controlled template grammar (greeting + body + closing) by tone and language.
 * Output is always a DRAFT that a user must approve; JAI never sends messages on its own.
 */
export type Tone = "friendly" | "professional" | "formal" | "polite" | "firm";
export type MessageKind = "payment_reminder" | "followup" | "thanks" | "quote_followup";
export type ComposeLang = "en" | "hi";
export const TONES: Tone[] = ["friendly", "professional", "formal", "polite", "firm"];

export type ComposeInput = {
  kind: MessageKind;
  tone: Tone;
  language: ComposeLang;
  customerName: string;
  businessName: string;
  invoiceNumber?: string;
  amountText?: string;
  dueDate?: string;
  daysOverdue?: number;
};

const GREETING: Record<ComposeLang, Record<Tone, string>> = {
  en: { friendly: "Hi {name},", professional: "Hello {name},", formal: "Dear {name},", polite: "Dear {name}, I hope you are well.", firm: "Hello {name}," },
  hi: { friendly: "नमस्ते {name} जी,", professional: "नमस्कार {name} जी,", formal: "आदरणीय {name} जी,", polite: "नमस्ते {name} जी, आशा है आप स्वस्थ होंगे।", firm: "नमस्कार {name} जी," },
};
const CLOSING: Record<ComposeLang, Record<Tone, string>> = {
  en: { friendly: "Thanks a lot!\n{biz}", professional: "Regards,\n{biz}", formal: "Yours sincerely,\n{biz}", polite: "Thank you for your time and support.\n{biz}", firm: "Please treat this as a priority.\n{biz}" },
  hi: { friendly: "बहुत धन्यवाद!\n{biz}", professional: "सादर,\n{biz}", formal: "भवदीय,\n{biz}", polite: "आपके समय और सहयोग के लिए धन्यवाद।\n{biz}", firm: "कृपया इसे प्राथमिकता से देखें।\n{biz}", },
};

function body(i: ComposeInput): string {
  const inv = i.invoiceNumber ?? "your invoice";
  const amt = i.amountText ?? "the pending amount";
  const due = i.dueDate ? ` (due on ${i.dueDate})` : "";
  if (i.language === "hi") {
    switch (i.kind) {
      case "payment_reminder":
        return i.tone === "firm"
          ? `इनवॉइस ${inv} की ${amt} की राशि${due} अभी तक प्राप्त नहीं हुई है। कृपया आज ही भुगतान करें।`
          : `यह इनवॉइस ${inv} की ${amt} की राशि${due} के बारे में एक विनम्र अनुस्मारक है। कृपया भुगतान कर दें।`;
      case "followup":
        return "हमारी पिछली बातचीत के सिलसिले में मैं संपर्क कर रहा/रही हूँ। क्या आप अगले कदम पर चर्चा के लिए उपलब्ध हैं?";
      case "thanks":
        return "आपके भुगतान और सहयोग के लिए धन्यवाद।";
      case "quote_followup":
        return "हमने जो कोटेशन भेजा था, उस पर आपकी राय जानना चाहेंगे।";
    }
  }
  switch (i.kind) {
    case "payment_reminder": {
      const late = i.daysOverdue && i.daysOverdue > 0 ? ` It is now ${i.daysOverdue} day(s) overdue.` : "";
      if (i.tone === "firm") return `Payment of ${amt} against invoice ${inv}${due} is still outstanding.${late} Please arrange payment today.`;
      if (i.tone === "friendly") return `Just a quick reminder about ${inv} — ${amt}${due} is still pending.${late} Could you take a look when you get a moment?`;
      return `This is a reminder that ${amt} against invoice ${inv}${due} is pending.${late} Kindly arrange the payment at your earliest convenience.`;
    }
    case "followup":
      return i.tone === "friendly" ? "Just checking in on our last conversation. Is now a good time to talk about next steps?" : "I am following up on our previous discussion. Please let me know a convenient time to discuss the next steps.";
    case "thanks":
      return "Thank you for your payment and continued support — we truly appreciate it.";
    case "quote_followup":
      return "I wanted to follow up on the quotation we shared. Please let me know if you have any questions or would like changes.";
  }
}

export function composeMessage(i: ComposeInput): string {
  const fill = (s: string) => s.replace("{name}", i.customerName).replace("{biz}", i.businessName);
  return [fill(GREETING[i.language][i.tone]), "", body(i), "", fill(CLOSING[i.language][i.tone])].join("\n");
}
