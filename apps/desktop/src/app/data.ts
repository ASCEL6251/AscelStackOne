// Prototype mock data. Currency values are integer paise (1 INR = 100 paise) — never floats.
import type { Member, Role } from './store';

export const previewMembers: Member[] = [
  { id: 'm-ceo', name: 'Aarav Mehta', email: 'ceo@ascelstack.example', role: 'CEO', title: 'Chief Executive Officer' },
  { id: 'm-cto', name: 'Diya Shah', email: 'cto@ascelstack.example', role: 'CTO', title: 'Chief Technology Officer' },
  { id: 'm-cfo', name: 'Rohan Iyer', email: 'cfo@ascelstack.example', role: 'CFO', title: 'Chief Financial Officer' },
  { id: 'm-coo', name: 'Anika Rao', email: 'coo@ascelstack.example', role: 'COO', title: 'Chief Operating Officer' },
  { id: 'm-cmo', name: 'Kabir Sen', email: 'cmo@ascelstack.example', role: 'CMO', title: 'Chief Marketing Officer' },
  { id: 'm-staff', name: 'Priya Das', email: 'priya.das@ascelstack.example', role: 'Staff', title: 'Sales Executive' },
];

export const founderOf = (role: Role) => previewMembers.find((m) => m.role === role)!;

export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const revenueSeries = months.map((month, i) => ({
  month,
  revenue: [612, 588, 705, 742, 698, 811, 846, 902, 875, 968, 1024, 1086][i] * 100_000,
  expenses: [402, 415, 438, 447, 452, 470, 488, 502, 498, 521, 540, 556][i] * 100_000,
  target: (650 + i * 40) * 100_000,
}));

export type Staff = {
  id: string; name: string; email: string; department: string; designation: string; manager: string;
  status: 'Active' | 'On leave' | 'Suspended' | 'Invited'; joined: string; discountLimit: number; target: number; achieved: number;
  devices: number; employeeId: string; salary: number;
};

export const staff: Staff[] = [
  { id: 's1', employeeId: 'ASC-E014', name: 'Priya Das', email: 'priya.das@ascelstack.example', department: 'Sales', designation: 'Sales Executive', manager: 'Anika Rao', status: 'Active', joined: '2025-03-10', discountLimit: 10, target: 1_200_000_00, achieved: 948_000_00, devices: 1, salary: 48_000_00 },
  { id: 's2', employeeId: 'ASC-E009', name: 'Arjun Nair', email: 'arjun.nair@ascelstack.example', department: 'Engineering', designation: 'Senior Developer', manager: 'Diya Shah', status: 'Active', joined: '2024-08-01', discountLimit: 0, target: 0, achieved: 0, devices: 2, salary: 92_000_00 },
  { id: 's3', employeeId: 'ASC-E011', name: 'Meera Pillai', email: 'meera.pillai@ascelstack.example', department: 'Marketing', designation: 'Content Strategist', manager: 'Kabir Sen', status: 'Active', joined: '2024-11-18', discountLimit: 5, target: 400_000_00, achieved: 412_000_00, devices: 1, salary: 52_000_00 },
  { id: 's4', employeeId: 'ASC-E016', name: 'Vikram Joshi', email: 'vikram.joshi@ascelstack.example', department: 'Sales', designation: 'Business Development', manager: 'Anika Rao', status: 'On leave', joined: '2025-06-02', discountLimit: 8, target: 900_000_00, achieved: 512_000_00, devices: 1, salary: 45_000_00 },
  { id: 's5', employeeId: 'ASC-E012', name: 'Sneha Kulkarni', email: 'sneha.k@ascelstack.example', department: 'Engineering', designation: 'UI Engineer', manager: 'Diya Shah', status: 'Active', joined: '2025-01-06', discountLimit: 0, target: 0, achieved: 0, devices: 1, salary: 68_000_00 },
  { id: 's6', employeeId: 'ASC-E017', name: 'Rahul Verma', email: 'rahul.verma@ascelstack.example', department: 'Operations', designation: 'Project Coordinator', manager: 'Anika Rao', status: 'Active', joined: '2025-07-21', discountLimit: 0, target: 0, achieved: 0, devices: 1, salary: 42_000_00 },
  { id: 's7', employeeId: 'ASC-E018', name: 'Kavya Menon', email: 'kavya.menon@ascelstack.example', department: 'Finance', designation: 'Accounts Associate', manager: 'Rohan Iyer', status: 'Active', joined: '2025-09-01', discountLimit: 0, target: 0, achieved: 0, devices: 1, salary: 40_000_00 },
  { id: 's8', employeeId: '—', name: 'Ishaan Gupta', email: 'ishaan.gupta@gmail.com', department: 'Sales', designation: 'Sales Intern', manager: 'Priya Das', status: 'Invited', joined: '2026-12-08', discountLimit: 0, target: 200_000_00, achieved: 0, devices: 0, salary: 15_000_00 },
  { id: 's9', employeeId: 'ASC-E010', name: 'Nikhil Bose', email: 'nikhil.bose@ascelstack.example', department: 'Marketing', designation: 'Ads Specialist', manager: 'Kabir Sen', status: 'Suspended', joined: '2024-10-14', discountLimit: 0, target: 0, achieved: 0, devices: 0, salary: 50_000_00 },
];

export const stages = ['New Lead', 'Contacted', 'Interested', 'Meeting Scheduled', 'Quotation Sent', 'Negotiation', 'Agreement Signed', 'Payment Received', 'Converted'] as const;
export type Stage = (typeof stages)[number] | 'Lost';

export type Lead = {
  id: string; company: string; contact: string; phone: string; email: string; city: string; source: string;
  service: string; value: number; score: number; stage: Stage; owner: string; nextFollowUp: string; created: string; lostReason?: string;
};

const leadSeed: [string, string, string, string, string, number, number, Stage, string, string][] = [
  ['Spice Route Restaurants', 'Farhan Qureshi', 'Kolkata', 'Instagram', 'Restaurant management software', 185_000_00, 82, 'Negotiation', 'Priya Das', '2026-12-07'],
  ['Greenleaf Organics', 'Lata Banerjee', 'Pune', 'Referral', 'Website development', 95_000_00, 74, 'Quotation Sent', 'Priya Das', '2026-12-06'],
  ['Northwind Logistics', 'Sameer Khan', 'Mumbai', 'Website form', 'Business management solution', 420_000_00, 88, 'Meeting Scheduled', 'Aarav Mehta', '2026-12-09'],
  ['Café Mocha House', 'Ritu Sharma', 'Kolkata', 'Walk-in', 'QR table ordering', 48_000_00, 61, 'Interested', 'Vikram Joshi', '2026-12-08'],
  ['Brightpath Academy', 'Dr. Anand Rao', 'Bengaluru', 'Google Ads', 'Software development', 640_000_00, 70, 'Contacted', 'Anika Rao', '2026-12-10'],
  ['Urban Threads', 'Neha Arora', 'Delhi', 'Meta Ads', 'Social media management', 36_000_00, 55, 'New Lead', 'Priya Das', '2026-12-06'],
  ['Sunrise Dental Clinic', 'Dr. Kavita Shah', 'Ahmedabad', 'Referral', 'Google review QR', 12_000_00, 67, 'Agreement Signed', 'Kabir Sen', '2026-12-12'],
  ['Mehta Hardware', 'Jayesh Mehta', 'Surat', 'Cold call', 'Billing software', 58_000_00, 48, 'New Lead', 'Vikram Joshi', '2026-12-07'],
  ['Lotus Wellness Spa', 'Ananya Ghosh', 'Kolkata', 'Instagram', 'WhatsApp automation', 42_000_00, 72, 'Payment Received', 'Priya Das', '2026-12-11'],
  ['Pinnacle Realty', 'Harsh Vardhan', 'Gurugram', 'LinkedIn', 'AI automation', 280_000_00, 79, 'Negotiation', 'Diya Shah', '2026-12-08'],
  ['Tandoor Express', 'Gurpreet Singh', 'Chandigarh', 'Website form', 'Restaurant management software', 150_000_00, 58, 'Interested', 'Priya Das', '2026-12-09'],
  ['Kiran Textiles', 'Kiran Patel', 'Surat', 'Trade show', 'Business management solution', 360_000_00, 64, 'Contacted', 'Rohan Iyer', '2026-12-13'],
  ['Bloom Florists', 'Sara Fernandes', 'Goa', 'Meta Ads', 'Website development', 65_000_00, 40, 'Lost', 'Vikram Joshi', '—'],
  ['Apex Fitness Studio', 'Rohit Malhotra', 'Delhi', 'Google Ads', 'SEO services', 72_000_00, 69, 'Converted', 'Kabir Sen', '—'],
  ['Heritage Hotels', 'Maya Rathore', 'Jaipur', 'Referral', 'Software development', 820_000_00, 91, 'Meeting Scheduled', 'Aarav Mehta', '2026-12-08'],
  ['QuickMart Grocers', 'Deepak Yadav', 'Lucknow', 'Walk-in', 'Billing software', 54_000_00, 52, 'Quotation Sent', 'Priya Das', '2026-12-10'],
];

export const leads: Lead[] = leadSeed.map(([company, contact, city, source, service, value, score, stage, owner, next], i) => ({
  id: 'L-' + (1040 + i), company, contact, city, source, service, value, score, stage, owner, nextFollowUp: next,
  phone: '+91 9' + String(812345670 + i * 7919).slice(0, 9), email: contact.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '') + '@example.com',
  created: `2026-${String(9 + (i % 3)).padStart(2, '0')}-${String(3 + i).padStart(2, '0')}`,
  lostReason: stage === 'Lost' ? 'Budget constraints' : undefined,
}));

export type Customer = { id: string; name: string; contact: string; email: string; phone: string; gstin: string; city: string; services: string[]; lifetime: number; outstanding: number; since: string; status: 'Active' | 'Onboarding' | 'Inactive' };
export const customers: Customer[] = [
  { id: 'C-201', name: 'Apex Fitness Studio', contact: 'Rohit Malhotra', email: 'rohit@apexfit.example', phone: '+91 98110 22341', gstin: '07AAKCA1234F1Z5', city: 'Delhi', services: ['SEO', 'Social media'], lifetime: 312_000_00, outstanding: 0, since: '2025-04-12', status: 'Active' },
  { id: 'C-202', name: 'Lotus Wellness Spa', contact: 'Ananya Ghosh', email: 'ananya@lotus.example', phone: '+91 98300 11872', gstin: '19AAGCL5521K1Z2', city: 'Kolkata', services: ['WhatsApp automation'], lifetime: 42_000_00, outstanding: 21_000_00, since: '2026-11-28', status: 'Onboarding' },
  { id: 'C-203', name: 'Sunrise Dental Clinic', contact: 'Dr. Kavita Shah', email: 'kavita@sunrise.example', phone: '+91 97250 66210', gstin: '24AADCS7781M1Z9', city: 'Ahmedabad', services: ['Google review QR', 'Website'], lifetime: 118_000_00, outstanding: 12_000_00, since: '2025-09-02', status: 'Active' },
  { id: 'C-204', name: 'The Bengal Kitchen', contact: 'Sourav Dutta', email: 'sourav@bengalkitchen.example', phone: '+91 98310 44521', gstin: '19AAFCB2210Q1Z1', city: 'Kolkata', services: ['Restaurant software', 'QR ordering'], lifetime: 486_000_00, outstanding: 64_000_00, since: '2024-12-15', status: 'Active' },
  { id: 'C-205', name: 'Vertex Consulting', contact: 'Aditi Kapoor', email: 'aditi@vertex.example', phone: '+91 99100 33218', gstin: '06AAHCV9912R1Z4', city: 'Gurugram', services: ['Software development', 'AMC'], lifetime: 1_240_000_00, outstanding: 180_000_00, since: '2024-06-20', status: 'Active' },
  { id: 'C-206', name: 'Coastal Cafés', contact: 'Ryan D’Souza', email: 'ryan@coastal.example', phone: '+91 98220 77120', gstin: '30AAJCC4410P1Z7', city: 'Goa', services: ['Website'], lifetime: 58_000_00, outstanding: 0, since: '2025-02-01', status: 'Inactive' },
  { id: 'C-207', name: 'Medline Pharmacies', contact: 'Suresh Iyer', email: 'suresh@medline.example', phone: '+91 94440 55123', gstin: '33AACCM6620L1Z3', city: 'Chennai', services: ['Billing software', 'AMC'], lifetime: 264_000_00, outstanding: 32_000_00, since: '2025-05-11', status: 'Active' },
];

export type Service = { id: string; name: string; category: string; billing: 'One-time' | 'Monthly' | 'Annual'; price: number; minPrice: number; tax: number; version: string; active: boolean; deliverables: string[] };
export const services: Service[] = [
  { id: 'SV-01', name: 'Business website (up to 8 pages)', category: 'Website development', billing: 'One-time', price: 45_000_00, minPrice: 38_000_00, tax: 18, version: 'v3', active: true, deliverables: ['Responsive design', 'CMS setup', 'Basic SEO', '1 month support'] },
  { id: 'SV-02', name: 'E-commerce website', category: 'Website development', billing: 'One-time', price: 95_000_00, minPrice: 82_000_00, tax: 18, version: 'v2', active: true, deliverables: ['Catalogue', 'Payment gateway', 'Order management'] },
  { id: 'SV-03', name: 'Custom software development (per sprint)', category: 'Software development', billing: 'One-time', price: 160_000_00, minPrice: 140_000_00, tax: 18, version: 'v1', active: true, deliverables: ['2-week sprint', 'QA', 'Deployment'] },
  { id: 'SV-04', name: 'AscelBill billing software', category: 'Billing software', billing: 'Annual', price: 18_000_00, minPrice: 15_000_00, tax: 18, version: 'v4', active: true, deliverables: ['GST invoicing', 'Inventory', 'Reports'] },
  { id: 'SV-05', name: 'Restaurant management suite', category: 'Restaurant management software', billing: 'Monthly', price: 3_499_00, minPrice: 2_999_00, tax: 18, version: 'v2', active: true, deliverables: ['POS', 'KOT', 'Inventory', 'Analytics'] },
  { id: 'SV-06', name: 'QR table ordering', category: 'QR table ordering', billing: 'Monthly', price: 1_499_00, minPrice: 1_199_00, tax: 18, version: 'v2', active: true, deliverables: ['Table QR codes', 'Digital menu', 'Order routing'] },
  { id: 'SV-07', name: 'Google review QR stand', category: 'Google review QR products', billing: 'One-time', price: 2_499_00, minPrice: 1_999_00, tax: 18, version: 'v1', active: true, deliverables: ['Acrylic stand', 'NFC + QR', 'Setup'] },
  { id: 'SV-08', name: 'Social media management', category: 'Social media management', billing: 'Monthly', price: 18_000_00, minPrice: 15_000_00, tax: 18, version: 'v3', active: true, deliverables: ['12 posts/month', '4 reels', 'Community management'] },
  { id: 'SV-09', name: 'Meta ads management', category: 'Meta ads management', billing: 'Monthly', price: 12_000_00, minPrice: 10_000_00, tax: 18, version: 'v2', active: true, deliverables: ['Campaign setup', 'Optimisation', 'Monthly report'] },
  { id: 'SV-10', name: 'SEO growth plan', category: 'SEO services', billing: 'Monthly', price: 15_000_00, minPrice: 12_000_00, tax: 18, version: 'v2', active: true, deliverables: ['Technical audit', 'On-page', 'Backlinks'] },
  { id: 'SV-11', name: 'AI workflow automation', category: 'AI automation', billing: 'One-time', price: 75_000_00, minPrice: 60_000_00, tax: 18, version: 'v1', active: true, deliverables: ['Process mapping', 'Automation build', 'Training'] },
  { id: 'SV-12', name: 'WhatsApp automation', category: 'WhatsApp automation', billing: 'Monthly', price: 3_500_00, minPrice: 2_800_00, tax: 18, version: 'v2', active: true, deliverables: ['Chatbot', 'Broadcasts', 'CRM sync'] },
  { id: 'SV-13', name: 'Annual maintenance contract', category: 'Business management solutions', billing: 'Annual', price: 36_000_00, minPrice: 30_000_00, tax: 18, version: 'v1', active: true, deliverables: ['Bug fixes', 'Updates', 'Priority support'] },
  { id: 'SV-14', name: 'Legacy hosting bundle', category: 'Custom services', billing: 'Annual', price: 9_000_00, minPrice: 8_000_00, tax: 18, version: 'v1', active: false, deliverables: ['Shared hosting', 'SSL'] },
];

export const quoteStatuses = ['Draft', 'Pending Approval', 'Approved', 'Sent', 'Accepted', 'Rejected', 'Expired', 'Converted'] as const;
export type QuoteStatus = (typeof quoteStatuses)[number];
export type Quotation = { id: string; number: string; customer: string; owner: string; total: number; status: QuoteStatus; issued: string; validUntil: string; version: number; discount: number };
export const quotations: Quotation[] = [
  { id: 'q1', number: 'ASC-Q-2026-0148', customer: 'Spice Route Restaurants', owner: 'Priya Das', total: 218_300_00, status: 'Pending Approval', issued: '2026-12-04', validUntil: '2026-12-19', version: 2, discount: 14 },
  { id: 'q2', number: 'ASC-Q-2026-0147', customer: 'Greenleaf Organics', owner: 'Priya Das', total: 112_100_00, status: 'Sent', issued: '2026-12-02', validUntil: '2026-12-17', version: 1, discount: 5 },
  { id: 'q3', number: 'ASC-Q-2026-0146', customer: 'Pinnacle Realty', owner: 'Diya Shah', total: 330_400_00, status: 'Approved', issued: '2026-12-01', validUntil: '2026-12-16', version: 3, discount: 8 },
  { id: 'q4', number: 'ASC-Q-2026-0145', customer: 'Lotus Wellness Spa', owner: 'Priya Das', total: 49_560_00, status: 'Converted', issued: '2026-11-24', validUntil: '2026-12-09', version: 1, discount: 0 },
  { id: 'q5', number: 'ASC-Q-2026-0144', customer: 'QuickMart Grocers', owner: 'Priya Das', total: 63_720_00, status: 'Sent', issued: '2026-11-22', validUntil: '2026-12-07', version: 1, discount: 5 },
  { id: 'q6', number: 'ASC-Q-2026-0143', customer: 'Sunrise Dental Clinic', owner: 'Kabir Sen', total: 14_160_00, status: 'Accepted', issued: '2026-11-20', validUntil: '2026-12-05', version: 1, discount: 0 },
  { id: 'q7', number: 'ASC-Q-2026-0141', customer: 'Bloom Florists', owner: 'Vikram Joshi', total: 76_700_00, status: 'Rejected', issued: '2026-11-12', validUntil: '2026-11-27', version: 2, discount: 10 },
  { id: 'q8', number: 'ASC-Q-2026-0139', customer: 'Coastal Cafés', owner: 'Vikram Joshi', total: 21_240_00, status: 'Expired', issued: '2026-10-30', validUntil: '2026-11-14', version: 1, discount: 0 },
  { id: 'q9', number: 'DRAFT · 7f3c…', customer: 'Heritage Hotels', owner: 'Aarav Mehta', total: 967_600_00, status: 'Draft', issued: '—', validUntil: '—', version: 1, discount: 6 },
];

export const agreementTemplates = ['Website Development Agreement', 'Software Development Agreement', 'Digital Marketing Agreement', 'SaaS Subscription Agreement', 'Annual Maintenance Contract', 'AI Automation Agreement', 'Non-Disclosure Agreement', 'Custom Service Agreement'];
export type Agreement = { id: string; number: string; customer: string; template: string; value: number; status: 'Draft' | 'Pending Signatory' | 'Sent' | 'Signed' | 'Executed' | 'Cancelled'; templateVersion: string; updated: string; owner: string };
export const agreements: Agreement[] = [
  { id: 'a1', number: 'ASC-AG-2026-0062', customer: 'Lotus Wellness Spa', template: 'SaaS Subscription Agreement', value: 49_560_00, status: 'Executed', templateVersion: 'v2.1', updated: '2026-11-28', owner: 'Priya Das' },
  { id: 'a2', number: 'ASC-AG-2026-0063', customer: 'Sunrise Dental Clinic', template: 'Digital Marketing Agreement', value: 14_160_00, status: 'Signed', templateVersion: 'v1.4', updated: '2026-12-02', owner: 'Kabir Sen' },
  { id: 'a3', number: 'ASC-AG-2026-0064', customer: 'Pinnacle Realty', template: 'AI Automation Agreement', value: 330_400_00, status: 'Pending Signatory', templateVersion: 'v1.0', updated: '2026-12-04', owner: 'Diya Shah' },
  { id: 'a4', number: 'ASC-AG-2026-0065', customer: 'Vertex Consulting', template: 'Annual Maintenance Contract', value: 424_800_00, status: 'Sent', templateVersion: 'v3.0', updated: '2026-12-03', owner: 'Anika Rao' },
  { id: 'a5', number: 'DRAFT · 91ab…', customer: 'Heritage Hotels', template: 'Non-Disclosure Agreement', value: 0, status: 'Draft', templateVersion: 'v2.0', updated: '2026-12-05', owner: 'Aarav Mehta' },
];

export type Project = { id: string; name: string; customer: string; department: string; lead: string; team: string[]; progress: number; status: 'Planning' | 'In progress' | 'At risk' | 'Review' | 'Delivered'; due: string; budget: number; cost: number; priority: 'Urgent' | 'High' | 'Medium' | 'Low' };
export const projects: Project[] = [
  { id: 'P-311', name: 'Vertex client portal v2', customer: 'Vertex Consulting', department: 'Engineering', lead: 'Diya Shah', team: ['Arjun Nair', 'Sneha Kulkarni'], progress: 68, status: 'In progress', due: '2026-12-20', budget: 640_000_00, cost: 382_000_00, priority: 'High' },
  { id: 'P-312', name: 'Bengal Kitchen POS rollout', customer: 'The Bengal Kitchen', department: 'Operations', lead: 'Anika Rao', team: ['Rahul Verma'], progress: 92, status: 'Review', due: '2026-12-08', budget: 180_000_00, cost: 121_000_00, priority: 'Medium' },
  { id: 'P-313', name: 'Lotus WhatsApp onboarding', customer: 'Lotus Wellness Spa', department: 'Engineering', lead: 'Arjun Nair', team: ['Sneha Kulkarni'], progress: 35, status: 'In progress', due: '2026-12-15', budget: 42_000_00, cost: 18_500_00, priority: 'Medium' },
  { id: 'P-314', name: 'Apex SEO — Q4 sprint', customer: 'Apex Fitness Studio', department: 'Marketing', lead: 'Kabir Sen', team: ['Meera Pillai'], progress: 54, status: 'At risk', due: '2026-12-10', budget: 45_000_00, cost: 39_000_00, priority: 'Urgent' },
  { id: 'P-315', name: 'Medline billing migration', customer: 'Medline Pharmacies', department: 'Engineering', lead: 'Diya Shah', team: ['Arjun Nair'], progress: 12, status: 'Planning', due: '2027-01-18', budget: 120_000_00, cost: 9_000_00, priority: 'Low' },
  { id: 'P-316', name: 'Sunrise review QR install', customer: 'Sunrise Dental Clinic', department: 'Operations', lead: 'Rahul Verma', team: ['Priya Das'], progress: 100, status: 'Delivered', due: '2026-12-01', budget: 12_000_00, cost: 6_200_00, priority: 'Low' },
];

export type Task = { id: string; title: string; project: string; assignee: string; status: 'Backlog' | 'To do' | 'In progress' | 'In review' | 'Done'; priority: 'Urgent' | 'High' | 'Medium' | 'Low'; due: string; label: string; estimate: number; blockedBy?: string };
export const tasks: Task[] = [
  { id: 'ASC-482', title: 'Integrate Razorpay → Cashfree payment links', project: 'Vertex client portal v2', assignee: 'Arjun Nair', status: 'In progress', priority: 'High', due: '2026-12-09', label: 'Backend', estimate: 8 },
  { id: 'ASC-483', title: 'Invoice list virtualization', project: 'Vertex client portal v2', assignee: 'Sneha Kulkarni', status: 'In review', priority: 'Medium', due: '2026-12-08', label: 'Frontend', estimate: 5 },
  { id: 'ASC-484', title: 'KOT printer driver test on-site', project: 'Bengal Kitchen POS rollout', assignee: 'Rahul Verma', status: 'To do', priority: 'Urgent', due: '2026-12-07', label: 'Ops', estimate: 3 },
  { id: 'ASC-485', title: 'WhatsApp template approval follow-up', project: 'Lotus WhatsApp onboarding', assignee: 'Arjun Nair', status: 'Backlog', priority: 'Medium', due: '2026-12-12', label: 'Integration', estimate: 2, blockedBy: 'ASC-486' },
  { id: 'ASC-486', title: 'Meta business verification', project: 'Lotus WhatsApp onboarding', assignee: 'Priya Das', status: 'In progress', priority: 'High', due: '2026-12-08', label: 'Customer', estimate: 1 },
  { id: 'ASC-487', title: 'Rewrite 12 service page meta titles', project: 'Apex SEO — Q4 sprint', assignee: 'Meera Pillai', status: 'In progress', priority: 'Urgent', due: '2026-12-07', label: 'Content', estimate: 4 },
  { id: 'ASC-488', title: 'Backlink outreach — 20 domains', project: 'Apex SEO — Q4 sprint', assignee: 'Meera Pillai', status: 'To do', priority: 'High', due: '2026-12-10', label: 'Content', estimate: 6 },
  { id: 'ASC-489', title: 'Data model for Medline inventory', project: 'Medline billing migration', assignee: 'Arjun Nair', status: 'Backlog', priority: 'Low', due: '2027-01-05', label: 'Backend', estimate: 5 },
  { id: 'ASC-490', title: 'Staff training session', project: 'Bengal Kitchen POS rollout', assignee: 'Rahul Verma', status: 'Done', priority: 'Medium', due: '2026-12-04', label: 'Ops', estimate: 2 },
  { id: 'ASC-491', title: 'Customer sign-off on review QR', project: 'Sunrise review QR install', assignee: 'Priya Das', status: 'Done', priority: 'Low', due: '2026-12-01', label: 'Customer', estimate: 1 },
  { id: 'ASC-492', title: 'Dark mode QA pass', project: 'Vertex client portal v2', assignee: 'Sneha Kulkarni', status: 'To do', priority: 'Medium', due: '2026-12-14', label: 'Frontend', estimate: 3 },
];

export type Invoice = { id: string; number: string; customer: string; amount: number; paid: number; issued: string; due: string; status: 'Paid' | 'Partially paid' | 'Unpaid' | 'Overdue' | 'Draft'; method: string };
export const invoices: Invoice[] = [
  { id: 'i1', number: 'ASC-INV-2026-0311', customer: 'Vertex Consulting', amount: 212_400_00, paid: 106_200_00, issued: '2026-11-20', due: '2026-12-05', status: 'Partially paid', method: 'Bank transfer' },
  { id: 'i2', number: 'ASC-INV-2026-0312', customer: 'The Bengal Kitchen', amount: 64_000_00, paid: 0, issued: '2026-11-15', due: '2026-11-30', status: 'Overdue', method: '—' },
  { id: 'i3', number: 'ASC-INV-2026-0313', customer: 'Lotus Wellness Spa', amount: 42_000_00, paid: 21_000_00, issued: '2026-11-28', due: '2026-12-12', status: 'Partially paid', method: 'Cashfree · UPI' },
  { id: 'i4', number: 'ASC-INV-2026-0314', customer: 'Apex Fitness Studio', amount: 17_700_00, paid: 17_700_00, issued: '2026-12-01', due: '2026-12-15', status: 'Paid', method: 'Cashfree · Card' },
  { id: 'i5', number: 'ASC-INV-2026-0315', customer: 'Medline Pharmacies', amount: 32_000_00, paid: 0, issued: '2026-12-02', due: '2026-12-17', status: 'Unpaid', method: '—' },
  { id: 'i6', number: 'ASC-INV-2026-0316', customer: 'Sunrise Dental Clinic', amount: 14_160_00, paid: 2_160_00, issued: '2026-12-03', due: '2026-12-18', status: 'Partially paid', method: 'Cashfree · UPI' },
  { id: 'i7', number: 'DRAFT · c21e…', customer: 'Pinnacle Realty', amount: 99_120_00, paid: 0, issued: '—', due: '—', status: 'Draft', method: '—' },
];

export type Expense = { id: string; date: string; category: string; vendor: string; amount: number; recurring: boolean; status: 'Approved' | 'Pending' | 'Rejected'; by: string };
export const expenses: Expense[] = [
  { id: 'e1', date: '2026-12-04', category: 'Infrastructure', vendor: 'Cloudflare', amount: 2_100_00, recurring: true, status: 'Approved', by: 'Diya Shah' },
  { id: 'e2', date: '2026-12-03', category: 'Software', vendor: 'Supabase', amount: 2_075_00, recurring: true, status: 'Approved', by: 'Diya Shah' },
  { id: 'e3', date: '2026-12-02', category: 'Marketing', vendor: 'Meta Platforms', amount: 48_000_00, recurring: false, status: 'Approved', by: 'Kabir Sen' },
  { id: 'e4', date: '2026-12-01', category: 'Office', vendor: 'WeWork Salt Lake', amount: 72_000_00, recurring: true, status: 'Approved', by: 'Rohan Iyer' },
  { id: 'e5', date: '2026-12-05', category: 'Hardware', vendor: 'Apple India', amount: 189_900_00, recurring: false, status: 'Pending', by: 'Diya Shah' },
  { id: 'e6', date: '2026-11-29', category: 'Travel', vendor: 'IndiGo', amount: 11_480_00, recurring: false, status: 'Approved', by: 'Aarav Mehta' },
];

export type Approval = { id: string; type: string; title: string; requester: string; amount?: number; detail: string; submitted: string; required: number; approvals: string[]; status: 'Pending' | 'Approved' | 'Rejected'; version: string };
export const approvalsSeed: Approval[] = [
  { id: 'AP-91', type: 'Quotation discount', title: 'ASC-Q-2026-0148 · Spice Route Restaurants', requester: 'Priya Das', amount: 218_300_00, detail: '14% overall discount exceeds staff limit of 10%.', submitted: '2026-12-04 16:20', required: 1, approvals: [], status: 'Pending', version: 'v2' },
  { id: 'AP-92', type: 'Major expense', title: 'MacBook Pro for engineering', requester: 'Diya Shah', amount: 189_900_00, detail: 'Hardware purchase above ₹1,00,000 requires two founders.', submitted: '2026-12-05 10:02', required: 2, approvals: ['Rohan Iyer'], status: 'Pending', version: 'v1' },
  { id: 'AP-93', type: 'Customer agreement', title: 'ASC-AG-2026-0064 · Pinnacle Realty', requester: 'Diya Shah', amount: 330_400_00, detail: 'Requires authorised company signatory before execution.', submitted: '2026-12-04 18:45', required: 1, approvals: [], status: 'Pending', version: 'v1.0' },
  { id: 'AP-94', type: 'Reimbursement', title: 'Client visit — Jaipur travel', requester: 'Vikram Joshi', amount: 8_640_00, detail: 'Train tickets and local cab with receipts attached.', submitted: '2026-12-03 12:10', required: 1, approvals: [], status: 'Pending', version: 'v1' },
  { id: 'AP-95', type: 'Payroll', title: 'November 2026 payroll run', requester: 'Kavya Menon', amount: 452_000_00, detail: '8 employees · net pay after TDS and PF.', submitted: '2026-12-01 09:30', required: 2, approvals: ['Rohan Iyer', 'Aarav Mehta'], status: 'Approved', version: 'v1' },
  { id: 'AP-96', type: 'Permission change', title: 'Grant Priya Das “approve quotations”', requester: 'Anika Rao', detail: 'Sensitive permission change requires a second founder.', submitted: '2026-12-02 14:00', required: 2, approvals: ['Anika Rao'], status: 'Pending', version: 'v1' },
  { id: 'AP-97', type: 'Custom pricing', title: 'Custom AI chatbot for Heritage Hotels', requester: 'Aarav Mehta', amount: 210_000_00, detail: 'Custom service not in catalogue.', submitted: '2026-11-30 11:00', required: 1, approvals: [], status: 'Rejected', version: 'v1' },
];

export const announcements = [
  { id: 'n1', title: 'Year-end company offsite — 19 Dec', body: 'All hands at the Salt Lake office from 10:00. Agenda covers 2027 targets, product roadmap and team awards.', author: 'Aarav Mehta', date: '2026-12-04', audience: 'Everyone', pinned: true, reads: 14 },
  { id: 'n2', title: 'New quotation discount rules', body: 'Staff can now apply up to their assigned discount limit without approval. Anything above goes to the approval center automatically.', author: 'Anika Rao', date: '2026-12-02', audience: 'Sales', pinned: false, reads: 9 },
  { id: 'n3', title: 'November payroll processed', body: 'Payslips are available under Payroll → My payslips. Reach out to Finance for any discrepancies.', author: 'Rohan Iyer', date: '2026-12-01', audience: 'Everyone', pinned: false, reads: 16 },
  { id: 'n4', title: 'Security reminder: device approval', body: 'Only enrolled devices can open AscelStack One. Report a lost laptop immediately so we can revoke it.', author: 'Diya Shah', date: '2026-11-27', audience: 'Everyone', pinned: false, reads: 17 },
];

export const documents = [
  { id: 'd1', name: 'ASC-Q-2026-0148 v2.pdf', type: 'Quotation', owner: 'Priya Das', size: '212 KB', updated: '2026-12-04', linked: 'Spice Route Restaurants', locked: false },
  { id: 'd2', name: 'ASC-AG-2026-0062 signed.pdf', type: 'Agreement', owner: 'Priya Das', size: '1.4 MB', updated: '2026-11-28', linked: 'Lotus Wellness Spa', locked: true },
  { id: 'd3', name: 'ASC-INV-2026-0311.pdf', type: 'Invoice', owner: 'Kavya Menon', size: '180 KB', updated: '2026-11-20', linked: 'Vertex Consulting', locked: true },
  { id: 'd4', name: 'Brand guidelines 2026.pdf', type: 'Brand asset', owner: 'Kabir Sen', size: '8.2 MB', updated: '2026-10-02', linked: '—', locked: false },
  { id: 'd5', name: 'Payslip Nov 2026 — Priya Das.pdf', type: 'Payslip', owner: 'Kavya Menon', size: '96 KB', updated: '2026-12-01', linked: 'Priya Das', locked: true },
  { id: 'd6', name: 'Q3 financial statements.xlsx', type: 'Report', owner: 'Rohan Iyer', size: '640 KB', updated: '2026-10-08', linked: '—', locked: true },
  { id: 'd7', name: 'Vertex portal SoW.docx', type: 'Scope', owner: 'Diya Shah', size: '74 KB', updated: '2026-09-14', linked: 'Vertex Consulting', locked: false },
];

export const attendance = [
  { date: '2026-12-05', in: '09:42', out: '—', hours: '—', status: 'Checked in', mode: 'Office', verified: true },
  { date: '2026-12-04', in: '09:51', out: '18:34', hours: '8h 43m', status: 'Present', mode: 'Office', verified: true },
  { date: '2026-12-03', in: '10:05', out: '18:10', hours: '8h 05m', status: 'Present', mode: 'Field visit', verified: false },
  { date: '2026-12-02', in: '09:38', out: '18:02', hours: '8h 24m', status: 'Present', mode: 'Office', verified: true },
  { date: '2026-12-01', in: '—', out: '—', hours: '—', status: 'Leave', mode: 'Casual leave', verified: true },
  { date: '2026-11-30', in: '—', out: '—', hours: '—', status: 'Weekend', mode: '—', verified: true },
  { date: '2026-11-29', in: '09:47', out: '17:55', hours: '8h 08m', status: 'Present', mode: 'Office', verified: true },
];

export const activity = [
  { who: 'Priya Das', what: 'submitted quotation ASC-Q-2026-0148 for approval', when: '12m ago', kind: 'quote' },
  { who: 'Rohan Iyer', what: 'approved the MacBook Pro purchase (1 of 2)', when: '41m ago', kind: 'approval' },
  { who: 'Cashfree', what: 'confirmed ₹2,160 from Sunrise Dental Clinic', when: '1h ago', kind: 'payment' },
  { who: 'Arjun Nair', what: 'moved ASC-482 to In progress', when: '2h ago', kind: 'task' },
  { who: 'Kabir Sen', what: 'launched “Winter Café Offers” Meta campaign', when: '3h ago', kind: 'campaign' },
  { who: 'Anika Rao', what: 'invited ishaan.gupta@gmail.com as Sales Intern', when: 'Yesterday', kind: 'staff' },
  { who: 'Backup', what: 'completed encrypted snapshot to Cloudflare R2 (412 MB)', when: 'Yesterday', kind: 'backup' },
];

export const notificationsSeed = [
  { id: 'nt1', title: 'Approval requested', body: 'Priya Das needs approval for a 14% discount.', when: '12m', unread: true, page: 'approvals' },
  { id: 'nt2', title: 'Follow-up due today', body: 'Café Mocha House — call Ritu Sharma.', when: '1h', unread: true, page: 'crm' },
  { id: 'nt3', title: 'Payment received', body: '₹2,160 from Sunrise Dental Clinic via UPI.', when: '1h', unread: true, page: 'invoices' },
  { id: 'nt4', title: 'Sync conflict', body: 'Invoice ASC-INV-2026-0312 changed on two devices.', when: '3h', unread: false, page: 'sync' },
  { id: 'nt5', title: 'Backup complete', body: 'Nightly snapshot verified (SHA-256 ok).', when: '9h', unread: false, page: 'backup' },
];

export const campaigns = [
  { name: 'Winter Café Offers', channel: 'Meta Ads', status: 'Active', spend: 18_400_00, budget: 40_000_00, leads: 46, cpl: 400_00, conv: 6 },
  { name: 'Restaurant POS — Kolkata', channel: 'Google Ads', status: 'Active', spend: 22_100_00, budget: 30_000_00, leads: 38, cpl: 582_00, conv: 5 },
  { name: 'Review QR reels', channel: 'Instagram', status: 'Active', spend: 0, budget: 0, leads: 21, cpl: 0, conv: 4 },
  { name: 'SEO case studies', channel: 'Organic', status: 'Scheduled', spend: 0, budget: 0, leads: 0, cpl: 0, conv: 0 },
  { name: 'Diwali website sale', channel: 'Meta Ads', status: 'Ended', spend: 35_000_00, budget: 35_000_00, leads: 72, cpl: 486_00, conv: 11 },
];

export const leadSources = [
  { name: 'Instagram', value: 34 }, { name: 'Referral', value: 27 }, { name: 'Meta Ads', value: 22 },
  { name: 'Google Ads', value: 18 }, { name: 'Website', value: 15 }, { name: 'Other', value: 9 },
];

export const payroll = staff.filter((s) => s.status !== 'Invited').map((s, i) => {
  const basic = Math.round(s.salary * 0.5);
  const hra = Math.round(s.salary * 0.2);
  const special = s.salary - basic - hra;
  const pf = Math.round(basic * 0.12);
  const tds = s.salary > 60_000_00 ? Math.round(s.salary * 0.08) : 0;
  const pt = 200_00;
  const commission = s.department === 'Sales' ? [12_400_00, 0, 6_800_00][i % 3] : 0;
  return { ...s, basic, hra, special, pf, tds, pt, commission, net: s.salary + commission - pf - tds - pt, payStatus: s.status === 'Suspended' ? 'On hold' : 'Processed' };
});

export const syncQueue = [
  { id: 'op-8812', entity: 'Lead', label: 'Update follow-up — Café Mocha House', state: 'Pending', attempts: 0, at: '21:14' },
  { id: 'op-8813', entity: 'Quotation', label: 'Draft revision — Heritage Hotels', state: 'Pending', attempts: 0, at: '21:16' },
  { id: 'op-8807', entity: 'Attendance', label: 'Check-in 03 Dec (field visit)', state: 'Failed', attempts: 4, at: '18:02', error: 'Server rejected: geotag outside approved radius — needs manager verification' },
  { id: 'op-8790', entity: 'Attachment', label: 'Signed agreement scan (2.1 MB)', state: 'Uploading', attempts: 1, at: '20:58', progress: 64 },
];

export const syncConflicts = [
  { id: 'cf-1', entity: 'Invoice', record: 'ASC-INV-2026-0312', field: 'Due date', local: '2026-12-10', server: '2026-12-07', serverBy: 'Rohan Iyer', policy: 'Financial — manual resolution required' },
  { id: 'cf-2', entity: 'Lead', record: 'Tandoor Express', field: 'Next follow-up', local: '2026-12-09 11:00', server: '2026-12-09 15:30', serverBy: 'Anika Rao', policy: 'Field-level merge available' },
];

export const backupTargets = [
  { id: 'b1', name: 'Supabase managed backup', kind: 'Supabase', status: 'Healthy', last: 'Today 02:00', size: '1.8 GB', used: 18, schedule: 'Daily · 30 days', encrypted: true },
  { id: 'b2', name: 'Cloudflare R2 — ascel-backups', kind: 'R2', status: 'Healthy', last: 'Yesterday 23:00', size: '412 MB', used: 4, schedule: 'Nightly · 90 days', encrypted: true },
  { id: 'b3', name: 'Google Drive — Founders/Backups', kind: 'Google Drive', status: 'Warning', last: '3 days ago', size: '398 MB', used: 71, schedule: 'Weekly · 12 copies', encrypted: true },
  { id: 'b4', name: 'Samsung T7 (external SSD)', kind: 'External drive', status: 'Disconnected', last: '28 Nov 2026', size: '405 MB', used: 22, schedule: 'Manual', encrypted: true },
];

export const backupHistory = [
  { id: 'bk-221', target: 'Supabase managed backup', type: 'Full', size: '1.8 GB', started: '05 Dec 02:00', duration: '4m 12s', result: 'Verified', hash: '9f2c…a71e' },
  { id: 'bk-220', target: 'Cloudflare R2', type: 'Incremental', size: '38 MB', started: '04 Dec 23:00', duration: '41s', result: 'Verified', hash: '1be0…c442' },
  { id: 'bk-219', target: 'Google Drive', type: 'Full', size: '398 MB', started: '02 Dec 23:30', duration: '2m 03s', result: 'Verified', hash: '77ad…0b19' },
  { id: 'bk-218', target: 'Google Drive', type: 'Full', size: '—', started: '01 Dec 23:30', duration: '—', result: 'Failed', hash: 'OAuth token expired' },
  { id: 'bk-217', target: 'Cloudflare R2', type: 'Incremental', size: '22 MB', started: '01 Dec 23:00', duration: '33s', result: 'Verified', hash: 'd0c9…5e2f' },
];

export const devices = [
  { id: 'dv1', label: 'Aarav’s MacBook Pro', member: 'Aarav Mehta', platform: 'macOS 15', status: 'approved', lastSeen: 'Now', lease: '71h left', location: 'Kolkata' },
  { id: 'dv2', label: 'Finance Desktop', member: 'Rohan Iyer', platform: 'Windows 11', status: 'approved', lastSeen: '12m ago', lease: '68h left', location: 'Kolkata' },
  { id: 'dv3', label: 'Priya — ThinkPad', member: 'Priya Das', platform: 'Windows 11', status: 'approved', lastSeen: '3m ago', lease: '22h left', location: 'Kolkata' },
  { id: 'dv4', label: 'Arjun home iMac', member: 'Arjun Nair', platform: 'macOS 15', status: 'pending', lastSeen: '—', lease: '—', location: 'Bengaluru' },
  { id: 'dv5', label: 'Nikhil — Dell XPS', member: 'Nikhil Bose', platform: 'Windows 10', status: 'revoked', lastSeen: '14 Nov', lease: 'Expired', location: '—' },
];

export const loginHistory = [
  { when: 'Today 09:41', who: 'Aarav Mehta', event: 'Signed in (Google)', device: 'Aarav’s MacBook Pro', result: 'Success' },
  { when: 'Today 09:40', who: 'Priya Das', event: 'Offline lease renewed', device: 'Priya — ThinkPad', result: 'Success' },
  { when: 'Yesterday 22:13', who: 'unknown@gmail.com', event: 'Sign-in attempt', device: 'Unenrolled browser', result: 'Blocked — not invited' },
  { when: 'Yesterday 18:02', who: 'Arjun Nair', event: 'Device enrollment requested', device: 'Arjun home iMac', result: 'Pending approval' },
  { when: '14 Nov 11:20', who: 'Diya Shah', event: 'Device revoked', device: 'Nikhil — Dell XPS', result: 'Success' },
];

export const auditLog = [
  { when: '21:02', actor: 'Priya Das', action: 'quotation.submit_for_approval', subject: 'ASC-Q-2026-0148 v2' },
  { when: '20:40', actor: 'Rohan Iyer', action: 'approval.approve', subject: 'AP-92 (1/2)' },
  { when: '19:58', actor: 'system', action: 'payment.webhook_verified', subject: 'cf_order_88123' },
  { when: '18:10', actor: 'Anika Rao', action: 'staff.invite', subject: 'ishaan.gupta@gmail.com' },
  { when: '17:31', actor: 'Diya Shah', action: 'device.revoke', subject: 'Nikhil — Dell XPS' },
];

export const okrs = [
  { name: 'Annual revenue', current: 10_157_000_00, target: 12_000_000_00 },
  { name: 'New customers', current: 64, target: 90 },
  { name: 'Monthly recurring revenue', current: 486_000_00, target: 600_000_00 },
  { name: 'Net promoter score', current: 61, target: 70 },
];

export const deployments = [
  { service: 'ascelstack.com', env: 'Production', status: 'Healthy', version: '57caa56', when: '2d ago', uptime: '99.98%' },
  { service: 'api-gateway (Worker)', env: 'Production', status: 'Healthy', version: 'w-1.8.2', when: '5d ago', uptime: '99.99%' },
  { service: 'vertex-portal', env: 'Staging', status: 'Deploying', version: 'a91f0c2', when: 'now', uptime: '—' },
  { service: 'ascelbill', env: 'Production', status: 'Degraded', version: '4.2.1', when: '9d ago', uptime: '99.61%' },
];

export const bugs = [
  { id: 'BUG-221', title: 'PDF export clips GST table on page break', sev: 'High', repo: 'ascelbill', assignee: 'Sneha Kulkarni', age: '2d' },
  { id: 'BUG-222', title: 'Realtime reconnect storms after sleep', sev: 'Medium', repo: 'vertex-portal', assignee: 'Arjun Nair', age: '4d' },
  { id: 'BUG-219', title: 'Menu QR caches stale prices', sev: 'Urgent', repo: 'qr-ordering', assignee: 'Arjun Nair', age: '6h' },
];

export const contentCalendar = [
  { day: 'Mon 08', title: 'Reel: “3 signs your restaurant needs a POS”', channel: 'Instagram', owner: 'Meera Pillai', status: 'Scheduled' },
  { day: 'Tue 09', title: 'Case study: Bengal Kitchen', channel: 'LinkedIn', owner: 'Kabir Sen', status: 'In review' },
  { day: 'Wed 10', title: 'Google review QR carousel', channel: 'Instagram', owner: 'Meera Pillai', status: 'Draft' },
  { day: 'Fri 12', title: 'Year-end offer email', channel: 'Email', owner: 'Kabir Sen', status: 'Draft' },
];

export const leaveRequests = [
  { who: 'Vikram Joshi', type: 'Sick leave', from: '2026-12-04', to: '2026-12-06', days: 3, status: 'Approved' },
  { who: 'Meera Pillai', type: 'Casual leave', from: '2026-12-22', to: '2026-12-24', days: 3, status: 'Pending' },
  { who: 'Priya Das', type: 'Casual leave', from: '2026-12-01', to: '2026-12-01', days: 1, status: 'Approved' },
];
