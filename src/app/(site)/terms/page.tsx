import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Terms of service" };

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-12 text-sm leading-7">
      <PageHeader title="Terms of service" description="Draft for legal review before commercial launch." />
      <div className="glass card space-y-3">
        <p>JBizz provides business-management software. You are responsible for the accuracy of the records you enter, your GST filings and compliance with applicable laws.</p>
        <p>Forecasts and recommendations produced by JAI are estimates intended to assist decisions; they are not financial, tax or legal advice.</p>
        <p>JBizz does not hold customer funds or take a share of your customers&apos; payments.</p>
        <p className="muted">This document is a template and must be reviewed by qualified counsel.</p>
      </div>
    </article>
  );
}
