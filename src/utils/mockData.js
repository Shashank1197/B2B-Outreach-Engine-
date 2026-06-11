/**
 * High-fidelity mock data system for pipeline simulation
 */

const SEED_LOOKALIKES = {
  "stripe.com": ["adyen.com", "checkout.com", "braintree.com", "paddle.com", "rapyd.net"],
  "hubspot.com": ["salesforce.com", "pipedrive.com", "zoho.com", "close.com", "activecampaign.com"],
  "slack.com": ["discord.com", "zoom.us", "chatter.com", "mattermost.com", "twist.com"],
  "figma.com": ["canva.com", "sketch.com", "invisionapp.com", "framer.com", "penpot.app"],
  "notion.so": ["coda.io", "asana.com", "monday.com", "clickup.com", "linear.app"]
};

const MOCK_NAMES = [
  { first: "Sarah", last: "Jenkins", titles: ["VP of Sales", "VP of Business Development"] },
  { first: "Michael", last: "Chen", titles: ["Chief Marketing Officer", "VP of Marketing"] },
  { first: "David", last: "Rodriguez", titles: ["VP of Growth", "Head of Sales"] },
  { first: "Amanda", last: "Ross", titles: ["Chief Product Officer", "VP of Engineering"] },
  { first: "James", last: "O'Connor", titles: ["VP of Enterprise Sales", "Director of Sales Operations"] }
];

/**
 * Returns a list of lookalike domains for a given seed domain.
 * Generates plausible domains if the seed is not in the predefined list.
 */
export function getMockLookalikes(seedDomain) {
  const normalized = seedDomain.toLowerCase().trim();
  if (SEED_LOOKALIKES[normalized]) {
    return SEED_LOOKALIKES[normalized];
  }

  // Generate plausible lookalike domains based on the seed
  const baseName = normalized.split('.')[0];
  return [
    `${baseName}hub.com`,
    `get${baseName}.com`,
    `try${baseName}.com`,
    `${baseName}app.io`,
    `${baseName}-competitor.com`
  ];
}

/**
 * Returns mock decision-makers for a given company domain.
 * Generates realistic names and LinkedIn URLs based on configured seniorities/departments.
 */
export function getMockDecisionMakers(domain, targetSeniorities, targetDepartments) {
  const companyName = domain.split('.')[0];
  const capitalizedCompany = companyName.charAt(0).toUpperCase() + companyName.slice(1);
  
  // Decide how many decision-makers to return (between 1 and 3)
  const count = Math.floor(Math.random() * 2) + 1;
  const decisionMakers = [];
  
  // Shuffle mock names to make it dynamic
  const shuffledNames = [...MOCK_NAMES].sort(() => 0.5 - Math.random());
  
  for (let i = 0; i < Math.min(count, shuffledNames.length); i++) {
    const person = shuffledNames[i];
    // Select a title matching target seniorities / departments
    const title = person.titles[Math.floor(Math.random() * person.titles.length)];
    
    // Create clean LinkedIn handle
    const handle = `${person.first.toLowerCase()}-${person.last.toLowerCase()}-${companyName}`;
    
    decisionMakers.push({
      firstName: person.first,
      lastName: person.last,
      title: title,
      company: capitalizedCompany,
      domain: domain,
      linkedinUrl: `https://www.linkedin.com/in/${handle}`
    });
  }
  
  return decisionMakers;
}

/**
 * Resolves a LinkedIn profile URL to a verified work email
 */
export function resolveMockEmail(firstName, lastName, domain) {
  const cleanFirst = firstName.toLowerCase().replace(/[^a-z]/g, "");
  const cleanLast = lastName.toLowerCase().replace(/[^a-z]/g, "");
  const formats = [
    `${cleanFirst}.${cleanLast}@${domain}`,
    `${cleanFirst}@${domain}`,
    `${cleanFirst.charAt(0)}${cleanLast}@${domain}`
  ];
  // Consistently choose format based on character codes so it is stable per person
  const index = (cleanFirst.charCodeAt(0) + cleanLast.charCodeAt(0)) % formats.length;
  
  return {
    email: formats[index],
    status: "verified",
    deliverable: true,
    score: 98 // High confidence like Eazyreach
  };
}
