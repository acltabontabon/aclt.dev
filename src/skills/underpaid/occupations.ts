/**
 * The occupations /underpaid knows about: a human name, the ISCO-08 unit
 * group it is anchored to (the international classification most national
 * ones descend from), and the words people search for it by.
 *
 * This list is a vocabulary, not a promise: an occupation is offered only
 * when at least one market's data maps to it (see data/*.json). Each
 * market's own code for it, and how good the match is, lives with that
 * market's records, never here. Seniority is not an occupation: no source
 * used here publishes it, so "senior" and "lead" are only search words that
 * find the occupation and say so.
 *
 * Node reads this file directly (type stripping), so: erasable syntax only.
 */

export interface Occupation {
  id: string;
  name: string;
  /** ISCO-08 unit group. */
  isco: string;
  /** Other names it is searched by, lower case. A word here that names a narrower job is said as such when it matches. */
  aliases: string[];
  /** Aliases that name something narrower or different than this occupation (seniority, a specialisation). */
  approximate?: string[];
}

export const OCCUPATIONS: Occupation[] = [
  {
    id: "software-developer",
    name: "Software developer",
    isco: "2512",
    aliases: ["software engineer", "programmer", "developer", "backend developer", "frontend developer", "full stack developer", "application developer", "mobile developer", "app developer", "coder", "software programmer", "backend engineer", "frontend engineer", "full stack engineer"],
    approximate: ["senior software engineer", "senior software developer", "sr software engineer", "sr software developer", "junior software engineer", "senior developer", "senior programmer", "lead software engineer", "tech lead", "technical lead", "software architect", "staff engineer", "principal engineer"],
  },
  { id: "web-developer", name: "Web developer", isco: "2513", aliases: ["web programmer", "web engineer"] },
  { id: "qa-tester", name: "Software tester", isco: "2519", aliases: ["qa engineer", "quality assurance engineer", "test engineer", "qa analyst", "software qa", "qa tester", "quality assurance tester", "software quality assurance", "software test engineer", "test analyst", "sdet", "automation tester"], approximate: ["qa automation engineer", "manual tester", "test automation engineer", "automation engineer", "qa lead", "test lead"] },
  {
    id: "systems-administrator",
    name: "Systems administrator",
    isco: "2522",
    aliases: ["sysadmin", "system administrator", "infrastructure engineer"],
    approximate: ["devops engineer", "dev ops engineer", "site reliability engineer", "sre", "cloud engineer", "platform engineer"],
  },
  { id: "database-administrator", name: "Database administrator", isco: "2521", aliases: ["dba", "database engineer"], approximate: ["data engineer", "data engineering", "etl developer"] },
  { id: "network-engineer", name: "Network engineer", isco: "2523", aliases: ["network administrator", "network professional"] },
  { id: "security-analyst", name: "Information security analyst", isco: "2529", aliases: ["cybersecurity analyst", "security engineer", "infosec", "cyber security"] },
  { id: "data-scientist", name: "Data scientist", isco: "2120", aliases: ["machine learning engineer", "ml engineer"] },
  { id: "data-analyst", name: "Data analyst", isco: "2511", aliases: ["business intelligence analyst", "bi analyst", "analytics", "reporting analyst"] },
  { id: "systems-analyst", name: "Systems analyst", isco: "2511", aliases: ["it analyst", "business systems analyst"], approximate: ["business analyst", "business process analyst", "requirements analyst", "ba"] },
  { id: "it-support", name: "IT support technician", isco: "3512", aliases: ["help desk", "helpdesk", "technical support", "desktop support", "it technician"] },
  { id: "ux-designer", name: "UX/UI designer", isco: "2166", aliases: ["ux designer", "ui designer", "product designer", "interaction designer", "web designer"] },
  { id: "graphic-designer", name: "Graphic designer", isco: "2166", aliases: ["multimedia designer", "visual designer"] },
  { id: "it-manager", name: "IT manager", isco: "1330", aliases: ["engineering manager", "it director", "cto", "head of engineering", "technology manager"] },
  { id: "project-manager", name: "Project manager", isco: "1219", aliases: ["project management", "pm"], approximate: ["pmo", "program manager", "scrum master", "it project manager"] },
  { id: "product-manager", name: "Product manager", isco: "1221", aliases: ["product owner"] },
  { id: "accountant", name: "Accountant", isco: "2411", aliases: ["cpa", "auditor", "chartered accountant", "certified public accountant"] },
  { id: "bookkeeper", name: "Bookkeeper", isco: "4311", aliases: ["accounting clerk", "accounts clerk", "payroll clerk", "accounting assistant"] },
  { id: "financial-analyst", name: "Financial analyst", isco: "2413", aliases: ["investment analyst", "finance analyst"] },
  { id: "hr-specialist", name: "HR specialist", isco: "2423", aliases: ["human resources", "recruiter", "talent acquisition", "hr officer", "hr generalist"] },
  { id: "marketing-specialist", name: "Marketing specialist", isco: "2431", aliases: ["digital marketer", "marketing officer", "seo specialist", "social media manager"] },
  { id: "sales-representative", name: "Sales representative", isco: "3322", aliases: ["account executive", "sales executive", "sales agent", "business development"] },
  { id: "customer-service", name: "Customer service representative", isco: "4222", aliases: ["call center agent", "call centre agent", "csr", "bpo agent", "contact center agent", "customer support", "customer service agent", "customer care representative", "call center representative", "chat support", "technical support representative"] },
  { id: "administrative-assistant", name: "Administrative assistant", isco: "4120", aliases: ["secretary", "admin assistant", "executive assistant", "office assistant", "virtual assistant", "va"] },
  { id: "office-clerk", name: "Office clerk", isco: "4110", aliases: ["general office clerk", "clerk", "office staff", "clerical staff"] },
  { id: "receptionist", name: "Receptionist", isco: "4226", aliases: ["front desk", "front office"] },
  { id: "registered-nurse", name: "Registered nurse", isco: "2221", aliases: ["nurse", "staff nurse", "rn"] },
  { id: "doctor", name: "General practitioner", isco: "2211", aliases: ["doctor", "physician", "family doctor", "gp", "medical doctor"] },
  { id: "pharmacist", name: "Pharmacist", isco: "2262", aliases: [] },
  { id: "medical-technologist", name: "Medical technologist", isco: "3212", aliases: ["medtech", "medical laboratory scientist", "lab technician", "laboratory technologist"] },
  { id: "physical-therapist", name: "Physical therapist", isco: "2264", aliases: ["physiotherapist", "pt"] },
  { id: "caregiver", name: "Caregiver", isco: "5322", aliases: ["personal care worker", "home care worker", "care worker", "nursing aide"] },
  { id: "secondary-teacher", name: "Secondary school teacher", isco: "2330", aliases: ["high school teacher", "teacher"] },
  { id: "primary-teacher", name: "Primary school teacher", isco: "2341", aliases: ["elementary teacher", "grade school teacher"] },
  { id: "university-lecturer", name: "University lecturer", isco: "2310", aliases: ["professor", "college instructor", "faculty"] },
  { id: "civil-engineer", name: "Civil engineer", isco: "2142", aliases: ["structural engineer"] },
  { id: "mechanical-engineer", name: "Mechanical engineer", isco: "2144", aliases: [] },
  { id: "electrical-engineer", name: "Electrical engineer", isco: "2151", aliases: [] },
  { id: "electronics-engineer", name: "Electronics engineer", isco: "2152", aliases: ["ece"] },
  { id: "architect", name: "Architect", isco: "2161", aliases: ["building architect"] },
  { id: "lawyer", name: "Lawyer", isco: "2611", aliases: ["attorney", "solicitor", "legal counsel", "abogado"] },
  { id: "electrician", name: "Electrician", isco: "7411", aliases: ["electrical installer"] },
  { id: "plumber", name: "Plumber", isco: "7126", aliases: ["pipe fitter"] },
  { id: "welder", name: "Welder", isco: "7212", aliases: [] },
  { id: "carpenter", name: "Carpenter", isco: "7115", aliases: ["joiner"] },
  { id: "motor-mechanic", name: "Motor vehicle mechanic", isco: "7231", aliases: ["mechanic", "auto mechanic", "car mechanic"] },
  { id: "truck-driver", name: "Truck driver", isco: "8332", aliases: ["lorry driver", "heavy truck driver"], approximate: ["delivery driver"] },
  { id: "cook", name: "Cook", isco: "5120", aliases: ["chef", "kitchen staff", "line cook"] },
  { id: "waiter", name: "Waiter", isco: "5131", aliases: ["waitress", "server", "food server"], approximate: ["service crew", "restaurant crew", "food attendant", "dining attendant"] },
  { id: "cashier", name: "Cashier", isco: "5230", aliases: ["checkout operator"], approximate: ["bank teller", "teller"] },
  { id: "shop-salesperson", name: "Shop salesperson", isco: "5223", aliases: ["sales clerk", "retail sales", "sales associate", "saleslady", "sales lady", "salesman", "seller", "store clerk"] },
  { id: "security-guard", name: "Security guard", isco: "5414", aliases: ["guard", "security officer"] },
  { id: "cleaner", name: "Cleaner", isco: "9112", aliases: ["janitor", "housekeeper", "utility worker"] },
];

export function occupation(id: string): Occupation | undefined {
  return OCCUPATIONS.find((o) => o.id === id);
}
