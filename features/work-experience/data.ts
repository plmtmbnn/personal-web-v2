export type ExperienceIconKey = "cpu" | "shield" | "layout" | "graduation";

export interface Position {
	title: string;
	period: string;
	responsibilities: string[];
	skills?: string[];
	highlights?: string[];
}

export interface Experience {
	company: string;
	legalName?: string;
	location: string;
	industry: string;
	positions: Position[];
	fullOverview?: string;
	color: string;
	iconKey: ExperienceIconKey;
	impact?: string;
}

export interface Honor {
	title: string;
	subtitle: string;
	featured?: boolean;
}

export const LEADERSHIP_TAGS = [
	"Engineering Strategy",
	"LOS & LMS",
	"Embedded Payments (QRIS)",
	"Multi-Bank Integrations",
	"KTP OCR & Parsers",
	"Go & TypeScript",
	"Kubernetes & ArgoCD",
	"OJK Compliance",
] as const;

export const HONORS: Honor[] = [
	{
		title: "World CIO 200 Summit 2024",
		subtitle: "Winner: Indonesia Next Gen Category",
		featured: true,
	},
	{
		title: "Best Mentor Award 2021",
		subtitle: "Pinjam Modal Engineering Team",
	},
	{
		title: "Best Employee Award 2020",
		subtitle: "Pinjam Modal Core Platform",
	},
];

export const EXPERIENCES: Experience[] = [
	{
		company: "RELIID",
		legalName: "PT Relianceintegrasi Dunia Anda",
		location: "Indonesia (Remote)",
		industry: "Fintech & Enterprise Tech",
		fullOverview:
			"Fintech arm of Reliance Group operating lending, insurance, and investment products across five subsidiaries.",
		color: "bg-blue-50 border-blue-200 text-blue-700",
		iconKey: "cpu",
		impact:
			"Directed 25 engineers scaling core lending processing IDR 50B to 70B monthly",
		positions: [
			{
				title: "Head of Engineering",
				period: "Oct 2024 - Present",
				responsibilities: [
					"Direct 25 engineers across application development, technical architecture, DevOps, and security governance for group fintech initiatives.",
					"Maintain core loan origination and loan management systems (LOS and LMS) processing 200 to 300 loans and IDR 50B to 70B monthly across five subsidiaries.",
					"Oversee architecture and releases for the RELIID mobile application (React Native) alongside Relipay, an embedded payment system connected to SALDOMU for QRIS and interbank transfers.",
				],
				highlights: [
					"Cut underwriting statement verification from 1-3 days down to <5 minutes via multi-bank statement parsers (BCA, BRI, BNI, CIMB, Permata)",
					"Accelerated user onboarding from 5 minutes manual entry to 2-4 seconds via automated Indonesian KTP OCR API",
				],
				skills: [
					"Go",
					"TypeScript",
					"React Native",
					"Kubernetes",
					"ArgoCD",
					"HashiCorp Vault",
					"PostgreSQL",
					"Redis",
				],
			},
		],
	},
	{
		company: "Finsoft",
		legalName: "PT Solutif Teknologi Indonesia",
		location: "Indonesia (Remote)",
		industry: "Fintech & Enterprise Tech",
		fullOverview:
			"B2B fintech and enterprise platform solutions provider delivering digital lending, insurance infrastructure, and community management platforms.",
		color: "bg-purple-50 border-purple-200 text-purple-700",
		iconKey: "shield",
		impact:
			"Delivered digital lending, regional bank insurance platform, and SIAPPS for 5M+ members",
		positions: [
			{
				title: "Chief Technology Officer",
				period: "Apr 2023 - Oct 2024",
				responsibilities: [
					"Owned technology roadmap, cloud infrastructure, and engineering execution across all B2B fintech and enterprise platforms.",
					"Delivered digital lending systems covering borrower onboarding, eKYC, underwriting, digital contract signing, disbursement, collections, and multi-bank integrations.",
					"Led technical architecture for SIAPPS, a community management platform with registration, jobs, training, and social features for GP Ansor (5M+ members).",
				],
				highlights: [
					"Winner: World CIO 200 Summit 2024 (Indonesia Edition, Next-Gen Category)",
					"Launched insurance platform connecting Reliance Group with 4 partner regional banks (100 to 150 active policies monthly)",
				],
				skills: [
					"Go",
					"Node.js",
					"Python",
					"PostgreSQL",
					"REST APIs",
					"Docker",
					"LOS / LMS",
					"InsurTech",
				],
			},
		],
	},
	{
		company: "Pinjam Modal",
		legalName: "PT Finansial Integrasi Teknologi",
		location: "Tangerang, Indonesia (Remote)",
		industry: "P2P Lending & Fintech (OJK Licensed)",
		fullOverview:
			"Licensed Indonesian P2P lending platform regulated by OJK, connecting SMEs and borrowers with automated credit scoring, approvals, and disbursement.",
		color: "bg-emerald-50 border-emerald-200 text-emerald-700",
		iconKey: "layout",
		impact:
			"Scaled from Full Stack Developer to Engineering Manager, cutting loan approvals to 5-10 seconds",
		positions: [
			{
				title: "Software Engineering Manager",
				period: "Jan 2022 - Apr 2023",
				responsibilities: [
					"Managed seven engineers building lending services across automated credit scoring, approvals, disbursement, and repayment.",
					"Led technical architecture reviews, code quality governance, and engineering mentorship across backend and frontend teams.",
				],
				highlights: [
					"Accelerated release frequency from monthly deployments to bi-weekly releases (1-2 weeks) via sprint planning and risk reviews",
					"Recipient of Best Mentor Award 2021",
				],
				skills: [
					"Engineering Management",
					"Agile / Scrum",
					"Architecture Reviews",
					"Risk Governance",
					"Sprint Planning",
				],
			},
			{
				title: "Senior Full Stack Developer",
				period: "Oct 2020 - Jan 2022",
				responsibilities: [
					"Developed modular lending microservices for KYC verification, credit scoring, and payment gateways with automated CI/CD deployment pipelines.",
					"Maintained high-throughput transaction pipelines ensuring reliability and zero-data loss during peak disbursement hours.",
				],
				highlights: [
					"Cut loan processing completion time from 30-60 minutes down to 5-10 seconds for automated approvals via asynchronous RabbitMQ pipeline",
					"Reduced loan submission API latency from 5 seconds to 1 second through PostgreSQL query indexing and service refactoring",
				],
				skills: [
					"RabbitMQ",
					"PostgreSQL",
					"Node.js",
					"Microservices",
					"CI/CD Pipelines",
					"Credit Scoring",
				],
			},
			{
				title: "Full Stack Developer",
				period: "Sep 2018 - Oct 2020",
				responsibilities: [
					"Implemented the company's first-generation core loan management system using Node.js, React, and PostgreSQL.",
					"Developed internal operational dashboards for real-time loan tracking, user permission management, and daily financial reporting.",
				],
				highlights: [
					"Recipient of Best Employee Award 2020",
					"Architected operational reporting dashboards with real-time portfolio health monitoring",
				],
				skills: [
					"Node.js",
					"React",
					"PostgreSQL",
					"REST APIs",
					"Financial Reporting",
				],
			},
		],
	},
	{
		company: "Cooderu",
		legalName: "PT Cakrawala Optimal Deru Edukasi",
		location: "Remote, Indonesia",
		industry: "EdTech & Software Engineering",
		fullOverview:
			"Remote coding academy delivering intensive three-month backend and frontend software engineering bootcamps.",
		color: "bg-amber-50 border-amber-200 text-amber-700",
		iconKey: "graduation",
		impact: "Trained 20 graduates in full-stack web and cloud architectures",
		positions: [
			{
				title: "Co-founder & Lead Instructor (Part-time)",
				period: "Jan 2022 - Dec 2023",
				responsibilities: [
					"Co-founded remote coding academy delivering intensive three-month backend and frontend software engineering bootcamps.",
					"Designed full curriculum and trained 20 graduates in JavaScript, Node.js, React, relational databases, REST APIs, and cloud deployment.",
				],
				skills: [
					"JavaScript",
					"Node.js",
					"React",
					"PostgreSQL",
					"REST APIs",
					"Cloud Deployment",
				],
			},
		],
	},
];
