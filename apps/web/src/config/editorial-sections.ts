export const editorialSections = [
  {
    value: "NEWS_REPORTING",
    slug: "news-reporting",
    title: "News & Reporting",
    description: "News reports, analysis, developing stories, and live coverage."
  },
  {
    value: "INVESTIGATIONS",
    slug: "investigations",
    title: "Investigations",
    description: "Document-led investigations and public-interest accountability reporting."
  },
  {
    value: "TECHNOLOGY",
    slug: "technology",
    title: "Technology",
    description: "Reporting on software, digital infrastructure, security, and technology policy."
  },
  {
    value: "ENGINEERING",
    slug: "engineering",
    title: "Engineering",
    description: "Technical reporting on systems, infrastructure, and software engineering."
  },
  {
    value: "RESEARCH_ANALYSIS",
    slug: "research-analysis",
    title: "Research & Analysis",
    description: "Evidence-based research, analysis, and document examination."
  },
  {
    value: "ENVIRONMENT_SOCIETY",
    slug: "environment-society",
    title: "Environment & Society",
    description: "Reporting on the environment, governance, rights, infrastructure, and society."
  },
  {
    value: "OPINION_COMMENTARY",
    slug: "opinion-commentary",
    title: "Opinion & Commentary",
    description: "Clearly identified editorials, essays, and expert commentary."
  }
] as const;

export type EditorialSection = (typeof editorialSections)[number]["value"];

export const articleFormats = [
  { value: "ARTICLE", title: "Article" },
  { value: "NEWS_REPORT", title: "News report" },
  { value: "NEWS_ANALYSIS", title: "News analysis" },
  { value: "INVESTIGATION", title: "Investigation" },
  { value: "INVESTIGATIVE_SERIES", title: "Investigative series" },
  { value: "TECHNICAL_EXPLAINER", title: "Technical explainer" },
  { value: "RESEARCH_REPORT", title: "Research report" },
  { value: "OPINION", title: "Opinion" }
] as const;

export function sectionBySlug(slug: string) {
  return editorialSections.find((section) => section.slug === slug);
}
