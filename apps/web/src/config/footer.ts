export type FooterLink = {
  label: string;
  href: string;
  availability: "available" | "draft";
};

export type FooterGroup = {
  title: string;
  links: FooterLink[];
};

export const footerGroups: FooterGroup[] = [
  {
    title: "Product",
    links: [
      { label: "Overview", href: "/platform", availability: "available" },
      { label: "Features", href: "/features", availability: "available" },
      { label: "Publications", href: "/publications", availability: "available" },
      { label: "Research workspace", href: "/research-workspaces", availability: "available" },
      { label: "Investigations", href: "/investigations", availability: "available" }
    ]
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", href: "/developers", availability: "available" },
      { label: "API & developers", href: "/developers/api", availability: "available" },
      { label: "Engineering", href: "/engineering", availability: "available" },
      { label: "Editorial standards", href: "/journalism/standards", availability: "available" },
      { label: "Getting started", href: "/getting-started", availability: "available" }
    ]
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about", availability: "available" },
      { label: "Our mission", href: "/our-mission", availability: "available" },
      { label: "Our approach", href: "/our-approach", availability: "available" },
      { label: "Contact", href: "/contact", availability: "available" }
    ]
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/legal/privacy", availability: "draft" },
      { label: "Terms", href: "/legal/terms", availability: "draft" },
      { label: "Cookies", href: "/legal/cookies", availability: "draft" },
      { label: "Content policy", href: "/legal/content-policy", availability: "draft" }
    ]
  }
];
