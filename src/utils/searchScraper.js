import axios from 'axios';

/**
 * Clean HTML entities
 */
function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ndash;/g, '-')
    .replace(/&mdash;/g, '-');
}

/**
 * Strips HTML tags from a string
 */
function stripHtmlTags(str) {
  return str.replace(/<[^>]*>/g, '');
}

/**
 * Core search function querying DuckDuckGo HTML search
 * @param {string} query 
 * @returns {Promise<Array<{url: string, title: string}>>} List of search results
 */
async function searchDuckDuckGo(query) {
  const url = 'https://html.duckduckgo.com/html/';
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5'
  };

  try {
    const response = await axios.get(url, {
      params: { q: query },
      headers,
      timeout: 10000
    });

    const html = response.data;
    const results = [];

    // Regular expression to match result links:
    // <a class="result__a" href="[DDG redirect containing uddg=...]">[Title]</a>
    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*uddg=([^"&]+)[^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
    
    let match;
    while ((match = linkRegex.exec(html)) !== null) {
      try {
        const decodedUrl = decodeURIComponent(match[2]);
        const titleText = decodeHtmlEntities(stripHtmlTags(match[3])).trim();
        results.push({
          url: decodedUrl,
          title: titleText
        });
      } catch (e) {
        // Skip malformed URLs
      }
    }

    return results;
  } catch (error) {
    throw new Error(`DuckDuckGo query failed: ${error.message}`);
  }
}

/**
 * Searches and parses lookalike domains for a seed domain.
 * @param {string} seedDomain 
 * @returns {Promise<string[]>} List of competitor domains
 */
export async function scrapeLookalikes(seedDomain) {
  const companyName = seedDomain.split('.')[0];
  const query = `competitors of ${companyName}`;
  
  try {
    const searchResults = await searchDuckDuckGo(query);
    const domains = new Set();
    
    // Ignore list for competitors
    const ignoreKeywords = [
      'duckduckgo', 'google', 'wikipedia', 'linkedin', 'twitter', 'youtube', 
      'crunchbase', 'github', 'reddit', 'facebook', 'instagram', 'pinterest',
      'g2.com', 'capterra.com', 'trustpilot.com', 'glassdoor', 'zoominfo'
    ];

    for (const result of searchResults) {
      try {
        const parsedUrl = new URL(result.url);
        const host = parsedUrl.hostname.replace('www.', '').toLowerCase();
        
        // Ensure it's not the seed itself, and not in ignore list
        if (host !== seedDomain.toLowerCase() && 
            !ignoreKeywords.some(kw => host.includes(kw)) &&
            host.includes('.')) {
          domains.add(host);
        }
      } catch (e) {
        // Skip invalid URLs
      }
    }

    // Limit to top 5 competitors
    return Array.from(domains).slice(0, 5);
  } catch (error) {
    // If scraper fails, return a fallback empty list or bubble up error
    return [];
  }
}

/**
 * Searches and parses C-suite/VP decision-makers on LinkedIn for a company name.
 * @param {string} companyName 
 * @param {string} domain 
 * @returns {Promise<Array<Object>>} List of contacts
 */
export async function scrapeDecisionMakers(companyName, domain) {
  // Query for C-level and VP profiles at the target company
  const query = `site:linkedin.com/in/ ("VP" OR "Chief" OR "Director" OR "Head") at "${companyName}"`;
  
  try {
    const searchResults = await searchDuckDuckGo(query);
    const contacts = [];

    for (const result of searchResults) {
      const url = result.url;
      // Ensure it's a direct LinkedIn profile URL
      if (!url.includes('linkedin.com/in/')) continue;
      
      const title = result.title;
      // Typical title format: "First Last - Job Title - Company | LinkedIn"
      // Or "First Last - Company | LinkedIn"
      const parts = title.split(' - ').map(p => p.trim());
      
      if (parts.length >= 1) {
        const fullName = parts[0];
        const nameParts = fullName.split(' ');
        const firstName = nameParts[0] || 'Executive';
        const lastName = nameParts.slice(1).join(' ') || '';
        
        // Extract title: if parts[1] is "LinkedIn", it's missing. Try to extract
        let jobTitle = 'Executive';
        if (parts[1] && !parts[1].toLowerCase().includes('linkedin')) {
          jobTitle = parts[1];
        }

        // Avoid duplicate contacts
        if (!contacts.some(c => c.linkedinUrl === url)) {
          contacts.push({
            firstName,
            lastName,
            title: jobTitle,
            company: companyName,
            domain: domain,
            linkedinUrl: url
          });
        }
      }
    }

    // Return up to 3 decision makers per company
    return contacts.slice(0, 3);
  } catch (error) {
    return [];
  }
}
