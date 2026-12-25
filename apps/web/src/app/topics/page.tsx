import type { Metadata } from "next";
import { TopicsDirectory } from "@/components/topics-directory";

export const metadata: Metadata = {
  title: "Topics",
  description: "Explore subjects attached to published FIELDNOTES reporting."
};

export default function TopicsPage() {
  return (
    <div className="topics-page">
      <header className="topics-heading">
        <span className="eyebrow"><span className="eyebrow-line" /> EXPLORE THE PUBLIC RECORD</span>
        <h1>Questions worth<br /><em>following.</em></h1>
        <p>Topics are attached to individual published stories by their authors. Choose a subject to see the work that has actually been filed under it.</p>
      </header>
      <TopicsDirectory />
    </div>
  );
}
