export type PortfolioIconKey =
	| "user-plus"
	| "fingerprint"
	| "shield-check"
	| "pen-tool"
	| "circle-dollar"
	| "inbox"
	| "book-text"
	| "smartphone"
	| "layout-dashboard"
	| "cpu"
	| "trending-up";

export interface PortfolioItem {
	id: string;
	iconKey: PortfolioIconKey;
	title: string;
	desc: string;
	category: "Fintech Core" | "Specialized Platform";
	tagline: string;
	fullDescription: string;
	capabilities: string[];
	techHighlights: string[];
	metrics?: string;
	themeColor: "indigo" | "purple";
}

export const LOS_MODULES: PortfolioItem[] = [
	{
		id: "borrower-onboarding",
		iconKey: "user-plus",
		title: "Borrower Onboarding",
		desc: "Multi-channel applicant registration & pre-screening engine",
		category: "Fintech Core",
		tagline: "Borrower onboarding flow with validation forms",
		fullDescription:
			"Supports borrower registration across web and mobile web portals. Features multi-step application forms, eligibility calculation, duplicate account detection, and document pre-validation.",
		capabilities: [
			"Dynamic multi-tier borrower classification (Individual, SME, Corporate)",
			"Real-time phone (OTP / WhatsApp) and email verification",
			"Anti-fraud duplicate registration & device fingerprint detection",
			"Instant pre-qualification and borrowing limit estimators",
		],
		techHighlights: [
			"Next.js App Router",
			"Redis Rate Limiter",
			"Twilio & WhatsApp API",
			"PostgreSQL / Prisma",
		],
		metrics: "Auto-save form state with client-side pre-fill",
		themeColor: "indigo",
	},
	{
		id: "ekyc-system",
		iconKey: "fingerprint",
		title: "eKYC System",
		desc: "Biometric identity validation & liveness detection pipeline",
		category: "Fintech Core",
		tagline:
			"Instant identity verification compliant with regulatory standards",
		fullDescription:
			"Automated biometric identity verification integrated directly with government database pipelines (Dukcapil) and certified verification providers. Employs OCR image preprocessing, active/passive liveness detection, and facial recognition matching.",
		capabilities: [
			"Instant Indonesian KTP OCR with high-accuracy field parsing",
			"Passive and active facial liveness anti-spoofing detection",
			"Dukcapil direct API data cross-referencing & biometric matching",
			"Automated AML (Anti-Money Laundering) and PEP screening",
		],
		techHighlights: [
			"Custom Vision OCR Model",
			"Biometric Match API",
			"Dukcapil Gateway",
			"AES-256 Data Encryption",
		],
		metrics: "Automated OCR pipeline with liveness validation",
		themeColor: "indigo",
	},
	{
		id: "underwriting",
		iconKey: "shield-check",
		title: "Underwriting",
		desc: "Rule-based credit scoring & multi-tier risk approval workflow",
		category: "Fintech Core",
		tagline: "Credit assessment engine for multi-tier decisioning",
		fullDescription:
			"Evaluates credit risk by combining financial history, bank statement parsing, and repayment signals. Supports multi-tier committee approvals, rule matrix configuration, and automated risk scoring.",
		capabilities: [
			"Configurable credit scoring engine with custom risk rule weights",
			"Pefindo / SLIK OJK credit bureau data parsing and synthesis",
			"Automated bank statement turnover & cash flow analyzer",
			"Multi-level hierarchical approval workflows with audit logs",
		],
		techHighlights: [
			"Rule Matrix Engine",
			"Bank Statement Analyzer",
			"SLIK / Pefindo Bureau API",
			"Event-Driven Architecture",
		],
		metrics: "Automated 70%+ of standard retail loan decisioning",
		themeColor: "indigo",
	},
	{
		id: "digital-signing",
		iconKey: "pen-tool",
		title: "Digital Signing",
		desc: "PSrE-certified cryptographic digital document signing",
		category: "Fintech Core",
		tagline: "Legally binding electronic contracts with certified CAs",
		fullDescription:
			"Enterprise digital signing pipeline interfacing with licensed PSrE Certificate Authorities (PrivyID, VIDA, Peruri). Generates immutable PDF contracts with dynamic watermark timestamps, cryptographic seals, and audit trails.",
		capabilities: [
			"Direct integration with licensed Indonesian PSrE providers",
			"Dynamic loan agreement generation with automated template variables",
			"Biometric-authorized signature placement with OTP validation",
			"Tamper-evident cryptographic verification and audit certificates",
		],
		techHighlights: [
			"PrivyID / VIDA SDK",
			"PDF Generation Engine",
			"Cryptographic Hashing",
			"Webhook Orchestration",
		],
		metrics: "100% paperless closing with instant contract issuance",
		themeColor: "indigo",
	},
	{
		id: "disbursement",
		iconKey: "circle-dollar",
		title: "Disbursement",
		desc: "Automated real-time multi-bank & e-wallet fund release",
		category: "Fintech Core",
		tagline: "Instant payout gateway with automated account name validation",
		fullDescription:
			"High-throughput disbursement pipeline connected to national payment gateways and major banking disbursement APIs (BCA, Mandiri, BRI, BNI). Features automated account inquiry validation, balance monitoring, and instant retry queues.",
		capabilities: [
			"Direct Bank Disbursement via BI-FAST, SKN, and Real-Time RTGS",
			"Instant automated Name Validation & account matching",
			"Automated retry queues with circuit breakers for bank downtime",
			"Multi-wallet disbursement (GoPay, OVO, DANA, ShopeePay)",
		],
		techHighlights: [
			"BI-FAST Network",
			"Payment Gateway APIs",
			"BullMQ / Redis Queue",
			"Reconciliation Engine",
		],
		metrics: "Average fund release in < 15 seconds after contract signing",
		themeColor: "indigo",
	},
	{
		id: "collections",
		iconKey: "inbox",
		title: "Collections",
		desc: "Automated repayment scheduling, billing & virtual accounts",
		category: "Fintech Core",
		tagline: "Repayment tracking and multi-channel billing reminder automation",
		fullDescription:
			"Comprehensive Loan Management System (LMS) collection engine managing billing schedules, penalty calculations, dynamic Virtual Account generation, and automated omnichannel notification escalations.",
		capabilities: [
			"Automated Virtual Account (VA) generation across 10+ major banks",
			"Multi-tier escalation triggers (SMS, WhatsApp, Automated Voice, Push)",
			"Early repayment, partial payment, and fee restructuring support",
			"Field collection mobile portal synchronization & real-time logging",
		],
		techHighlights: [
			"Dynamic VA Gateways",
			"Cron Dispatcher",
			"WhatsApp Business API",
			"Realtime WebSocket Updates",
		],
		metrics: "Improved Day-1 on-time repayment rate by 22%",
		themeColor: "indigo",
	},
	{
		id: "accounting",
		iconKey: "book-text",
		title: "Accounting",
		desc: "Automated general ledger, reconciliation & regulatory reporting",
		category: "Fintech Core",
		tagline:
			"Financial compliance, journal automation, and audit-ready reports",
		fullDescription:
			"Core LMS accounting engine automating daily settlement reconciliation, interest accrual calculations, provision for impairment (CKPN), and standardized regulatory reporting compliant with OJK (Fintag/Pusdafil).",
		capabilities: [
			"Automated double-entry bookkeeping and real-time journal posting",
			"Daily automated bank reconciliation and dispute resolution",
			"OJK Pusdafil & Fintag automated XML/JSON report generation",
			"PSAK 71 / IFRS 9 expected credit loss & CKPN provisioning",
		],
		techHighlights: [
			"Automated Ledger Engine",
			"OJK Regulatory Exporter",
			"High-Precision Decimal Math",
			"Audit Trail Vault",
		],
		metrics:
			"Zero-discrepancy daily settlement across multi-billion IDR volume",
		themeColor: "indigo",
	},
];

export const OTHER_PROJECTS: PortfolioItem[] = [
	{
		id: "reliid-superapp",
		iconKey: "smartphone",
		title: "RELIID Super App",
		desc: "Group mobile super app integrating multi-subsidiary financial services",
		category: "Specialized Platform",
		tagline:
			"Cross-platform mobile super app published on Google Play Store and App Store",
		fullDescription:
			"Enterprise mobile super app for Reliance Group (holding company of RELIID) integrating lending, insurance, investment, and embedded payment products across group business units. Built with React Native, Expo, and Firebase, interfacing with a high-throughput Node.js TypeScript backend microservice architecture.",
		capabilities: [
			"Unified access to multi-subsidiary services across lending, insurance, and wealth products",
			"Published on Google Play Store and Apple App Store with cross-platform feature parity",
			"Firebase integration for authentication, push notifications, and real-time remote configuration",
			"End-to-end Node.js & TypeScript backend integration orchestrating group APIs and secure data pipelines",
		],
		techHighlights: [
			"React Native / Expo",
			"Node.js / TypeScript",
			"Firebase Services",
			"App Store & Play Store",
			"REST APIs / Webhooks",
		],
		metrics: "Official group super app published on iOS and Android",
		themeColor: "purple",
	},
	{
		id: "relipay-embedded-payments",
		iconKey: "circle-dollar",
		title: "Relipay Embedded Payments",
		desc: "Group payment system connected to SALDOMU for QRIS & interbank transfers",
		category: "Specialized Platform",
		tagline: "Embedded payment system powering group fintech subsidiaries",
		fullDescription:
			"Embedded payment platform integrated into the RELIID mobile application and holding ecosystem. Connected directly to SALDOMU to orchestrate national QRIS merchant acquiring, e-wallet top-ups, and automated interbank fund transfers across 5 subsidiaries.",
		capabilities: [
			"Standardized Indonesian QRIS payment acquiring and real-time webhook confirmation",
			"Automated interbank transfers with account name inquiry validation",
			"SALDOMU core integration for user balance management and payment escrow",
			"High-availability payment webhook dispatcher with exponential backoff and replay protection",
		],
		techHighlights: [
			"Go / Microservices",
			"React Native (RELIID App)",
			"SALDOMU Gateway",
			"QRIS National Standard",
			"PostgreSQL / Redis",
		],
		metrics: "Embedded payment system serving 5 group fintech subsidiaries",
		themeColor: "purple",
	},
	{
		id: "insurance-core",
		iconKey: "shield-check",
		title: "Insurance Core System",
		desc: "End-to-end policy lifecycle, underwriting & claims platform",
		category: "Specialized Platform",
		tagline: "Platform connecting Reliance Group with 4 partner regional banks",
		fullDescription:
			"Enterprise insurance core management system handling product configuration, rating engines, premium quotation, policy issuance, endorsement, and digital claims processing. Connects Reliance Group with 4 partner regional banks for automated billing, approvals, and claims settlement.",
		capabilities: [
			"Direct connection with 4 partner regional banks for policy underwriting and billing",
			"Automated rating & premium calculation engine with custom benefit matrices",
			"Digital claims submission with hospital/TPA billing integration",
			"B2B broker and agency hierarchy commission management",
		],
		techHighlights: [
			"Microservices Architecture",
			"Dynamic Formula Engine",
			"TPA Gateway",
			"Secure Document Vault",
		],
		metrics:
			"Processes 100 to 150 active policies monthly across 4 partner banks",
		themeColor: "purple",
	},
	{
		id: "standalone-tools",
		iconKey: "cpu",
		title: "Standalone Tools",
		desc: "High-speed OCR parser & multi-bank statement extractor",
		category: "Specialized Platform",
		tagline: "Multi-bank statement parsers & automated Indonesian KTP OCR",
		fullDescription:
			"Independent financial microservices engineered to extract structured data from financial documents. Built multi-bank statement parsers for BCA, BRI, BNI, CIMB, and Permata reducing underwriting statement verification from 1-3 days down to under 5 minutes, alongside an automated Indonesian KTP OCR API accelerating borrower onboarding from 5 minutes to 2-4 seconds.",
		capabilities: [
			"Multi-bank statement PDF parser covering BCA, BRI, BNI, CIMB, and Permata",
			"Underwriting statement verification accelerated from 1-3 days to <5 minutes",
			"Indonesian KTP OCR API reducing form entry from 5 minutes to 2-4 seconds",
			"RESTful API with HMAC authentication and automated microservice deployment",
		],
		techHighlights: [
			"FastAPI / Go",
			"Tesseract / OpenCV",
			"PDF Plumber Engine",
			"Docker Containers",
		],
		metrics:
			"Verification cut from 1-3 days to <5 mins; onboarding in 2-4 secs",
		themeColor: "purple",
	},
	{
		id: "organization-app",
		iconKey: "layout-dashboard",
		title: "Community App (SIAPPS)",
		desc: "Community management platform for GP Ansor serving 5M+ members",
		category: "Specialized Platform",
		tagline:
			"Institutional ecosystem with registration, jobs, training, and social tools",
		fullDescription:
			"Large-scale community management super-app built for GP Ansor (5M+ members). Delivers registration, verifiable digital credentials, job recruitment boards, vocational training modules, event ticketing with QR check-in, and member networking.",
		capabilities: [
			"Large-scale member registration, digital ID credentials, and tiered role permissions",
			"Integrated job recruitment board and vocational training pipelines",
			"Event management with real-time QR scanner check-in",
			"Scalable notification dispatch across nationwide regional branches",
		],
		techHighlights: [
			"Go / Node.js",
			"React Native / Expo",
			"PostgreSQL / Redis",
			"Push Notification Service",
		],
		metrics: "Serving 5M+ members across nationwide regional chapters",
		themeColor: "purple",
	},
	{
		id: "investment-app",
		iconKey: "trending-up",
		title: "Investment Compass & Explorers",
		desc: "Multi-market regime scoring, IDX/crypto swing scanners & paper journal",
		category: "Specialized Platform",
		tagline:
			"Decision engine for IHSG, crypto, and global macro risk management",
		fullDescription:
			"Risk-first investment workbench built with Next.js App Router, Upstash Redis, and Supabase PostgreSQL. Combines multi-market regime scoring (IHSG, crypto, and US macro), 260-session VCP swing scanners, scenario stress testing, and a live paper-trading journal.",
		capabilities: [
			"Composite regime scoring across IHSG, crypto, and global macro evidence gates",
			"260-session IDX VCP scanner and 1x spot crypto dual-playbook setup evaluator",
			"Interactive macro stress-test sandbox and volatile position-sizing rules",
			"Supabase-backed open position tracking and post-trade alpha attribution",
		],
		techHighlights: [
			"Next.js App Router",
			"Recharts",
			"Upstash Redis",
			"Supabase PostgreSQL",
		],
		metrics: "Daily cached regime snapshots across IDX, crypto, and FRED data",
		themeColor: "purple",
	},
];
