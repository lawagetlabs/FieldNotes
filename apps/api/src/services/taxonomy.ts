import { EditorialSection } from "../generated/prisma/client";

export const editorialSections = [
  {
    value: EditorialSection.NEWS_REPORTING,
    slug: "news-reporting",
    title: "News & Reporting",
    description: "News reports, analysis, developing stories, and live coverage."
  },
  {
    value: EditorialSection.INVESTIGATIONS,
    slug: "investigations",
    title: "Investigations",
    description: "Document-led investigations and public-interest accountability reporting."
  },
  {
    value: EditorialSection.TECHNOLOGY,
    slug: "technology",
    title: "Technology",
    description: "Reporting on software, digital infrastructure, security, and technology policy."
  },
  {
    value: EditorialSection.ENGINEERING,
    slug: "engineering",
    title: "Engineering",
    description: "Technical reporting on systems, infrastructure, and software engineering."
  },
  {
    value: EditorialSection.RESEARCH_ANALYSIS,
    slug: "research-analysis",
    title: "Research & Analysis",
    description: "Evidence-based research, analysis, and document examination."
  },
  {
    value: EditorialSection.ENVIRONMENT_SOCIETY,
    slug: "environment-society",
    title: "Environment & Society",
    description: "Reporting on the environment, governance, rights, infrastructure, and society."
  },
  {
    value: EditorialSection.OPINION_COMMENTARY,
    slug: "opinion-commentary",
    title: "Opinion & Commentary",
    description: "Clearly identified editorials, essays, and expert commentary."
  }
];

export function editorialSectionFromSlug(slug: string): EditorialSection | undefined {
  return editorialSections.find((section) => section.slug === slug)?.value;
}
