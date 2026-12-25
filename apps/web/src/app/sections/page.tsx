import type { Metadata } from "next";
import { SectionDirectory } from "@/components/section-directory";

export const metadata: Metadata = {
  title: "Editorial sections",
  description: "Browse published reporting by its editorial section."
};

export default function SectionsPage() {
  return (
    <div className="topics-page">
      <header className="topics-heading">
        <span className="eyebrow"><span className="eyebrow-line" /> THE PUBLIC RECORD</span>
        <h1>Reporting, in<br /><em>its proper place.</em></h1>
        <p>Every published story belongs to a defined editorial section. These archives draw from the same publication record.</p>
      </header>
      <SectionDirectory />
    </div>
  );
}
