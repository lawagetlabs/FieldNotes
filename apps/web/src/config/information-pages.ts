export type InformationPage = {
  eyebrow: string;
  title: string;
  lede: string;
  sections: { title: string; body: string }[];
  status?: "coming-soon" | "draft";
};

const makePage = (
  eyebrow: string,
  title: string,
  lede: string,
  sections: InformationPage["sections"],
  status?: InformationPage["status"]
): InformationPage => ({ eyebrow, title, lede, sections, status });

export const informationPages: Record<string, InformationPage> = {
  "/about": makePage("ABOUT FIELDNOTES", "Independent journalism deserves a considered home.", "FIELDNOTES connects the private work of reporting with the public record of publication.", [
    { title: "A place for the work behind the story", body: "Journalists can organize investigations, preserve source details and notes privately, then develop articles from that research. Private workspaces remain separate from publications unless material is deliberately shared." },
    { title: "A publication built around accountability", body: "Publications provide a home for published reporting, selected references, editorial review and visible corrections. The aim is to make the reporting process easier to follow without exposing confidential working material." }
  ]),
  "/our-mission": makePage("OUR MISSION", "Make rigorous reporting easier to do.", "We are building practical tools for people who follow evidence, ask difficult questions and make their findings understandable.", [
    { title: "Research before reach", body: "The platform is designed around the work that precedes publication: collecting sources, recording context and keeping research connected to a developing story." },
    { title: "Transparency with boundaries", body: "A public reference is an intentional editorial choice. A private source, note or investigation does not become public simply because an article is published." }
  ]),
  "/our-approach": makePage("OUR APPROACH", "Useful tools, clear boundaries.", "FIELDNOTES joins a private research studio to a public publishing workflow while keeping each environment distinct.", [
    { title: "Keep the record connected", body: "Investigations, notes, source records and drafts are organized together so writers can return to the evidence behind their work." },
    { title: "Publish deliberately", body: "Articles move through submission and editorial review before publication. Authors choose which source references readers can see." }
  ]),
  "/platform": makePage("PLATFORM", "One workflow, from first lead to published story.", "FIELDNOTES brings private investigation workspaces and public editorial publications together without making them the same thing.", [
    { title: "Private research", body: "Create investigations, add sources, write notes and keep a timeline. Access is controlled by investigation membership, not publication membership." },
    { title: "Editorial publishing", body: "Create publications, draft stories, submit them for review and publish approved work with selected public references and a correction record." },
    { title: "Built on a clear boundary", body: "Publication editors receive the article and its review context; private investigation notes and unselected source material are not automatically shared." }
  ]),
  "/features": makePage("FEATURES", "Tools for careful reporting.", "The current product focuses on the connected steps journalists and editors use to research, write, review and publish.", [
    { title: "Investigations and source records", body: "Keep source details, research notes and timeline events organized inside private investigations. Uploads use the configured private storage path." },
    { title: "Drafting and references", body: "Write and revise article drafts, preserve versions and attach specific sources as public references when they are appropriate for readers." },
    { title: "Review and corrections", body: "Submit articles to publication editors, track editorial decisions, publish approved work and attach corrections to a public article." }
  ]),
  "/investigations": makePage("INVESTIGATIONS", "A private workspace for the work behind the story.", "Organize leads, source records, working notes and dated events in one investigation. The research workspace is available after signing in.", [
    { title: "Keep research in context", body: "An investigation can hold source records, private notes and timeline entries. Access is checked against its members and does not follow automatically from publication membership." },
    { title: "Move a story forward", body: "Draft articles alongside research and explicitly choose whether a source should appear as a public reference. Start an investigation from your research studio." }
  ]),
  "/research-workspaces": makePage("RESEARCH WORKSPACES", "Private by default. Shared with intention.", "Each investigation is a working space for source material, notes and timeline events—not a public page.", [
    { title: "Access follows membership", body: "Only authorized investigation members can retrieve its private materials. A publication editor does not gain access to an investigation merely by reviewing a submitted article." },
    { title: "Confidentiality is not anonymity", body: "The product encrypts designated private fields and uploaded file contents at rest. This is not end-to-end encryption and does not, by itself, guarantee anonymity or protection from every threat." }
  ]),
  "/source-library": makePage("SOURCE LIBRARY", "Keep source records close to the reporting.", "Record source titles, links, notes and files in the context of an investigation, then select what belongs in a published article's references.", [
    { title: "Private research records", body: "Source records are stored for authorized research use. The public article endpoint only returns references explicitly associated with a published story." },
    { title: "Uploads and storage", body: "The API supports source-file uploads through its configured local or Azure Blob Storage backend. Private files are served through an access-checked application route rather than a public listing." }
  ]),
  "/editorial-workflow": makePage("EDITORIAL WORKFLOW", "A clear path from draft to publication.", "Authors can submit drafts to a publication; authorized editors can review, request revisions, approve or reject a submission.", [
    { title: "Review with context", body: "Editors receive article content and review comments. Private investigations, notes and sources remain outside the editorial submission unless an author shares content in the article." },
    { title: "Publish after approval", body: "Only approved articles can be published by a publication owner or editor. The product records article versions and published corrections." }
  ]),
  "/corrections": makePage("CORRECTIONS", "Make changes visible in the public record.", "Published articles can carry a dated correction or update so readers can understand how the record changed.", [
    { title: "Clear correction history", body: "Correction entries include a category, description and timestamp. When revised article text is saved, the previous article version is retained." },
    { title: "Editorial responsibility", body: "A correction feature supports accountability; it does not replace a publication's own standards, fact-checking or legal review." }
  ]),
  "/developers": makePage("DEVELOPER RESOURCES", "An honest guide to the current API.", "The FIELDNOTES API is versioned under /api/v1. These pages describe routes present in the application today; endpoints that do not exist are not presented as available.", [
    { title: "Start with the implemented surface", body: "Public discovery, authentication, publication, article, investigation, file, editorial review and correction routes are implemented. See the API overview for route groups and access requirements." },
    { title: "No published SDKs or webhook guarantees", body: "There are currently no official SDKs or webhook delivery endpoints. Those capabilities are marked as planned rather than documented as available." }
  ]),
  "/developers/api": makePage("API OVERVIEW", "The current API, by route group.", "Base path: /api/v1. JSON endpoints use standard HTTP status codes. Authenticated routes use the FIELDNOTES session cookie; public discovery routes do not require a session.", [
    { title: "Public routes", body: "GET /public/articles (optional q search, up to 30 results); GET /public/publications (up to 50); GET /public/publications/:slug; GET /public/articles/:publicationSlug/:articleSlug; GET /public/authors/:username." },
    { title: "Authentication", body: "POST /auth/register creates an unverified account and emails a link; GET /auth/verify-email?token=... verifies it; POST /auth/resend-verification can resend the link. POST /auth/login creates a session after verification; POST /auth/logout clears it; GET /auth/me returns the current account. POST /auth/request-password-reset and POST /auth/reset-password recover a password. Google OAuth is available at GET /auth/google and GET /auth/google/callback when configured. Production signup is disabled unless enabled; password signup requires both ALLOW_PUBLIC_SIGNUP=true and ALLOW_PASSWORD_SIGNUP=true. Auth limits use Redis, including per-IP and per-email limits on sensitive actions." },
    { title: "Research, articles and editorial", body: "Authenticated routes include GET/POST /investigations, GET/PATCH /investigations/:id, source/note/timeline creation under an investigation, POST /files/:sourceId, GET /files/:fileId/content, article create/read/update/submit/reference/publish routes, publication create/list, editorial submission list/review, and article corrections. Investigation and publication roles are checked by the API." },
    { title: "Current limitations", body: "Public article search is a simple title/excerpt match, the listing endpoints use fixed result caps, and cursor pagination, webhooks and public SDKs are not implemented. Errors use a JSON { error } response; protected routes return 401 when a session is missing and authorization failures do not disclose private records." }
  ]),
  "/developers/authentication": makePage("API AUTHENTICATION", "Email-verified sessions for the web application.", "The API uses an HttpOnly session cookie for its browser-based authentication flow. Passwords use bcrypt; verification and reset tokens are single-use, expire after 30 minutes, and are stored as hashes.", [
    { title: "Sign in and registration", body: "Register with an email address, name and password of at least 12 characters. Verify the emailed link before signing in. Password-reset requests use a generic response; resetting a password invalidates prior sessions. Google OAuth is also available when configured." },
    { title: "Recovery endpoints", body: "POST /auth/resend-verification resends verification instructions; POST /auth/request-password-reset starts password recovery; POST /auth/reset-password consumes the emailed token and sets a new password. Email delivery uses the API's server-only SMTP settings." },
    { title: "Request access", body: "Browser API requests include credentials. Do not copy a user's session cookie into logs, client-side storage or shared examples. Protected endpoints enforce authentication and role checks." },
    { title: "Google OAuth callback", body: "The default local callback is http://localhost:4000/api/v1/auth/google/callback. In production, use https://fieldnotes-snowy.vercel.app/api/v1/auth/google/callback and proxy /api/* to https://fieldnotes-api.vercel.app. Configure the exact same URL in Google Cloud Console and in GOOGLE_REDIRECT_URI." }
  ]),
  "/developers/webhooks": makePage("DEVELOPER ROADMAP", "Webhooks are not available yet.", "The current API does not deliver webhook events. Do not rely on webhook behavior for integrations.", [
    { title: "Current alternative", body: "Use the documented HTTP routes and their current response behavior. There is no event signing secret, retry policy or delivery guarantee to configure at this time." }
  ], "coming-soon"),
  "/developers/changelog": makePage("DEVELOPER ROADMAP", "A public changelog is not available yet.", "A maintained public API changelog has not been published. Route availability is described in the API overview.", [
    { title: "Current API version", body: "The application mounts its API at /api/v1. Breaking-change policy and version support windows have not yet been published." }
  ], "coming-soon"),
  "/developers/status": makePage("SERVICE STATUS", "No public status feed is configured.", "FIELDNOTES does not currently publish a hosted service-status page or uptime history.", [
    { title: "Self-hosted deployments", body: "For a local deployment, inspect Docker Compose health for the API, PostgreSQL and Redis services. The API health route is /health on the API host." }
  ], "coming-soon"),
  "/use-cases/independent-journalists": makePage("FOR JOURNALISTS", "A working home for independent reporting.", "Keep investigations, sources and notes organized, then publish stories through an editorial workflow when you are ready.", [
    { title: "From lead to article", body: "A private investigation can hold source details and working notes. Drafts can be connected to a publication and submitted for editorial review." },
    { title: "Keep the boundary clear", body: "Private research does not become public by default. Authors choose which source references are shown on a published article." }
  ]),
  "/use-cases/investigative-writers": makePage("FOR WRITERS", "Make long investigations easier to manage.", "Bring source records, notes and a developing draft together while keeping the article's evidence traceable.", [
    { title: "Organize research", body: "Use investigation records and timeline events to preserve context as the reporting develops. Keep notes private to the investigation." },
    { title: "Publish with references", body: "Select source records for public reference when the story is ready. Publication editors review article submissions without automatic access to the underlying workspace." }
  ]),
  "/use-cases/editorial-organizations": makePage("FOR EDITORIAL TEAMS", "A defined review path for publication work.", "Publications can bring contributors and editors into a structured submission and approval process.", [
    { title: "Publication roles", body: "Publication owners and editors can review submissions and publish approved articles. Contributor access is limited to authorized publication actions." },
    { title: "Respect research boundaries", body: "Editorial review concerns the submitted article and review comments. Investigation membership remains separately controlled." }
  ]),
  "/use-cases/independent-publications": makePage("FOR PUBLICATIONS", "Give independent reporting a lasting public home.", "Create a publication, invite readers to its public work and maintain a visible record of published stories and corrections.", [
    { title: "Publication pages", body: "Public pages list published articles, publication details and author attribution. Drafts and submissions are excluded from public discovery." },
    { title: "Editorial process", body: "Submissions move through review and require approval before publication. Correction records remain attached to the article." }
  ]),
  "/use-cases/long-form-journalism": makePage("FOR LONG-FORM REPORTING", "Take the time to get the details right.", "Keep source context and drafts connected across a reporting process that may span many weeks.", [
    { title: "Keep notes and sources together", body: "Private notes and source records live in the investigation workspace. Dated timeline entries help retain the sequence of research." },
    { title: "A readable public story", body: "Published articles have a dedicated reading page with author information and any source references explicitly selected for readers." }
  ]),
  "/engineering": makePage("ENGINEERING", "Technology should support the reporting.", "FIELDNOTES is built as a web application with separate public publishing and private research workflows.", [
    { title: "Practical architecture", body: "The current application uses a Next.js web client, an Express API, PostgreSQL, Redis and a background worker. Files can use local encrypted storage or configured Azure Blob Storage." },
    { title: "A precise security posture", body: "Design descriptions should match the implemented controls. Encryption at rest for selected data is not end-to-end encryption, and no anonymity guarantee is made." }
  ]),
  "/engineering/architecture": makePage("PLATFORM ARCHITECTURE", "A web application with separate research and publishing boundaries.", "The current stack uses Next.js and TypeScript for the web experience, Express for the API, Prisma with PostgreSQL for persistence, and Redis/BullMQ for background work.", [
    { title: "Application services", body: "The web application serves public pages and authenticated research views. The API owns validation, access checks and data operations; the worker handles queued notification jobs." },
    { title: "Data and file storage", body: "PostgreSQL stores application records. Redis supports BullMQ. Source files are encrypted before storage and use the configured local or Azure Blob backend." }
  ]),
  "/engineering/security": makePage("SECURITY PRINCIPLES", "Describe protections precisely; keep improving them.", "FIELDNOTES applies server-side access checks, secure session handling, input validation, rate limits and encryption for selected private data.", [
    { title: "Implemented protections", body: "Session cookies are HttpOnly; passwords are hashed; private investigation and publication access are checked on the API; selected private fields and uploaded files are encrypted at rest." },
    { title: "What is not promised", body: "The product does not provide end-to-end encryption, anonymity, or a complete whistleblower protection system. Production operators must still configure secrets, TLS, backups, storage permissions and monitoring." }
  ]),
  "/engineering/accessibility": makePage("ACCESSIBILITY", "Readable, navigable, and usable by more people.", "FIELDNOTES is being built with semantic page structure, keyboard-accessible controls, visible focus states and responsive layouts.", [
    { title: "Current experience", body: "The public navigation and footer support keyboard interaction; forms and application controls should expose labels and error feedback. Accessibility is an ongoing quality requirement, not a certification claim." },
    { title: "Report a barrier", body: "If a page or workflow prevents you from completing a task, use the contact route to describe the page and the assistive technology or input method involved." }
  ]),
  "/journalism/standards": makePage("JOURNALISM", "Standards belong to the publication.", "FIELDNOTES provides editorial review and correction records; it does not replace a newsroom's independent standards or verification.", [
    { title: "Evidence and context", body: "Writers should verify claims against reliable records, represent uncertainty honestly and preserve enough context for editors to assess the work." },
    { title: "Editorial responsibility", body: "Each publication remains responsible for its commissioning, fact-checking, right-of-reply practices, legal review and decisions about publication." }
  ]),
  "/journalism/source-transparency": makePage("SOURCE TRANSPARENCY", "Show readers what supports a story—by choice.", "Article references are selected by the author for public display; private source material is not automatically exposed.", [
    { title: "A deliberate public reference", body: "When attaching a source to an article, the author can provide a public label and note. Only explicitly attached references are returned on public article pages." },
    { title: "Protect confidential details", body: "Do not include confidential source identities or private notes in a public label or note. FIELDNOTES does not claim to provide an anonymous-source protection service." }
  ]),
  "/journalism/corrections": makePage("JOURNALISM", "Corrections should be visible and specific.", "The product supports dated correction entries on published articles and retained article versions when revised text is submitted.", [
    { title: "A record readers can find", body: "Corrections appear with the published story and include a category, description and date. Publications should explain the substance and significance of a correction clearly." },
    { title: "A tool, not a standard", body: "A technical correction log does not define a newsroom's correction thresholds or replace its editorial judgment." }
  ]),
  "/getting-started": makePage("GETTING STARTED", "Start with a publication or a private investigation.", "Create an account, establish your publication, or open the research studio to begin organizing an investigation.", [
    { title: "For a writer", body: "Register, open the research studio, create an investigation and add source records, notes or timeline events. Draft an article when you are ready." },
    { title: "For an editor", body: "Create a publication, then use the editorial review area to review submissions from authorized contributors. Publish only after approval." }
  ]),
  "/journalist-guide": makePage("JOURNALIST GUIDE", "A practical guide to the research studio.", "Use investigations for private reporting work and articles for the story you intend to submit or publish.", [
    { title: "Organize an investigation", body: "Add sources, notes and timeline entries to the investigation that owns the research. Keep confidential details out of public article references." },
    { title: "Draft and submit", body: "Write in the article editor, select a publication and explicitly attach appropriate public references. Submitting shares the article with its publication's editorial workflow." }
  ]),
  "/editor-guide": makePage("EDITOR GUIDE", "Review the article, not the journalist's private workspace.", "Editors review submissions available to their publication and can record a decision and editorial comment.", [
    { title: "Review actions", body: "An authorized editor can mark a submission in review, request a revision, approve it or reject it. The article author can revise requested changes." },
    { title: "Publication", body: "Only an owner or editor can publish an approved article. Publication membership alone does not grant investigation access." }
  ]),
  "/publication-guide": makePage("PUBLICATION GUIDE", "Set up an editorial home for your work.", "A publication has a public identity, editorial policy text and a membership-based review workflow.", [
    { title: "Create and govern", body: "The creator becomes the publication owner. Assign publication roles thoughtfully; owners and editors have review and publishing privileges." },
    { title: "Publish transparently", body: "Approved articles appear on the public publication page. Maintain editorial standards and explain corrections clearly." }
  ]),
  "/help": makePage("HELP CENTRE", "Guided support is coming soon.", "A staffed help centre and support ticket system are not yet available.", [
    { title: "Find current guidance", body: "Use the Getting Started, Journalist Guide and Editor Guide pages for the current product workflows. For a product issue, use the contact page." }
  ], "coming-soon"),
  "/contact": makePage("CONTACT", "Get in touch with the FIELDNOTES team.", "A public support inbox is not configured in this deployment. This page does not send or store a contact message.", [
    { title: "For local development", body: "Use the repository issue tracker or your project team's established contact channel. Do not include credentials or confidential source information in a support request." }
  ], "coming-soon"),
  "/updates": makePage("UPDATES", "Product updates will be published here.", "A public release-notes feed is not yet available.", [
    { title: "Current changes", body: "The application's API version and available endpoint groups are summarized in the developer API overview." }
  ], "coming-soon"),
  "/press": makePage("PRESS & MEDIA", "Press resources are not yet available.", "FIELDNOTES has not published a press kit, media contact or approved brand asset package.", [
    { title: "Use the product accurately", body: "For current product capabilities and limitations, refer to the platform overview and developer documentation." }
  ], "coming-soon"),
  "/legal/terms": makePage("LEGAL / DRAFT", "Terms of service", "DRAFT FOR LEGAL REVIEW — this page is not an agreement and is not legal advice.", [
    { title: "Review required before launch", body: "Counsel must prepare and approve terms covering account eligibility, acceptable use, user content, publication responsibilities, termination, liability, governing law and dispute resolution for the operating jurisdictions." },
    { title: "No contractual effect", body: "This notice is an implementation placeholder. Do not rely on it as a contract or publish the service for production users until the final terms have been reviewed and adopted." }
  ], "draft"),
  "/legal/privacy": makePage("LEGAL / DRAFT", "Privacy policy", "DRAFT FOR PRIVACY AND LEGAL REVIEW — this page is not a privacy notice and is not legal advice.", [
    { title: "Review required before launch", body: "The final notice must describe actual data collection, purposes, legal bases where relevant, service providers, retention, user rights, international transfers, security practices and contact channels." },
    { title: "Sensitive research", body: "Operators must map every data flow and storage location, including logs, backups and uploads. Do not treat this placeholder as a complete disclosure or guarantee of source protection." }
  ], "draft"),
  "/legal/cookies": makePage("LEGAL / DRAFT", "Cookie policy", "DRAFT FOR LEGAL REVIEW — confirm the deployed application's cookie and storage behavior before publication.", [
    { title: "Review required before launch", body: "Document the session and OAuth cookies, any analytics or third-party cookies actually enabled, their purposes, lifetimes and user controls. The implementation should not claim cookies that are not used." }
  ], "draft"),
  "/legal/acceptable-use": makePage("LEGAL / DRAFT", "Acceptable use policy", "DRAFT FOR LEGAL REVIEW — this page is not an enforceable policy.", [
    { title: "Review required before launch", body: "Define prohibited conduct, reporting and moderation procedures, account enforcement, appeals and emergency handling. Ensure the policy reflects the platform's actual operational capacity." }
  ], "draft"),
  "/legal/content-policy": makePage("LEGAL / DRAFT", "Content policy", "DRAFT FOR LEGAL AND EDITORIAL REVIEW — this page does not determine publication eligibility.", [
    { title: "Review required before launch", body: "Set clear standards for lawful content, harassment, privacy, defamation risks, moderation, removal requests and the responsibilities retained by each publication." }
  ], "draft"),
  "/legal/copyright": makePage("LEGAL / DRAFT", "Copyright policy", "DRAFT FOR LEGAL REVIEW — this page is not legal advice or a takedown procedure.", [
    { title: "Review required before launch", body: "Counsel should define rights in user content, permitted platform use, notice-and-response procedures, repeat infringement handling and the responsible contact." }
  ], "draft"),
  "/legal/editorial-standards": makePage("EDITORIAL POLICY / DRAFT", "Editorial standards", "DRAFT FOR PUBLICATION REVIEW — FIELDNOTES provides workflow tools but does not set standards for every publication.", [
    { title: "Review required before adoption", body: "A final standard should describe verification, sourcing, conflicts of interest, corrections, right of reply, sensitive material and the independent editorial accountability of each publication." }
  ], "draft"),
  "/legal/corrections": makePage("EDITORIAL POLICY / DRAFT", "Corrections policy", "DRAFT FOR EDITORIAL AND LEGAL REVIEW — publications should adopt and disclose their own correction standards.", [
    { title: "Review required before adoption", body: "Define how readers can report errors, who evaluates them, how material corrections are labeled, how updated text is recorded and how retractions are handled." }
  ], "draft")
};
