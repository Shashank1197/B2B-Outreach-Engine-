import axios from 'axios';
import { getMockDecisionMakers } from '../utils/mockData.js';
import { scrapeDecisionMakers } from '../utils/searchScraper.js';

export class ProspeoClient {
  constructor(apiKey, mode = 'simulation') {
    this.apiKey = apiKey;
    this.mode = mode;
    this.baseUrl = 'https://api.prospeo.io';
  }

  /**
   * Finds decision-makers (C-suite & VP level) for a given company domain.
   * @param {string} domain 
   * @param {string[]} targetSeniorities 
   * @param {string[]} targetDepartments 
   * @returns {Promise<Object[]>} List of decision-maker contacts with LinkedIn URLs
   */
  async findDecisionMakers(domain, targetSeniorities = [], targetDepartments = []) {
    // If running in simulation or if key is missing/placeholder, use our free open search scraper
    const isMockKey = !this.apiKey || this.apiKey.includes('mock_key') || this.apiKey.includes('your_prospeo');
    if (this.mode === 'simulation' || isMockKey) {
      const companyName = domain.split('.')[0];
      const scraped = await scrapeDecisionMakers(companyName, domain);
      if (scraped && scraped.length > 0) {
        return scraped;
      }
      // Fallback to mock data if scraping failed
      return getMockDecisionMakers(domain, targetSeniorities, targetDepartments);
    }

    try {
      // Endpoint: POST /search-person
      // Prospeo search query payload
      const response = await axios.post(
        `${this.baseUrl}/search-person`,
        {
          company_domain: domain,
          // Seniorities and departments filters
          person_seniority: targetSeniorities.length > 0 ? targetSeniorities.map(s => s.toLowerCase()) : ['c-level', 'vp'],
          person_department: targetDepartments.length > 0 ? targetDepartments.map(d => d.toLowerCase()) : undefined,
          limit: 3
        },
        {
          headers: {
            'X-KEY': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      // Map response to our standard decision-maker format
      // Expected response schema has matching contact objects:
      // response.data.results: [{ first_name: 'John', last_name: 'Doe', title: 'VP of Sales', linkedin: 'https://linkedin.com/...', ... }]
      if (response.data && response.data.results) {
        return response.data.results.map(contact => ({
          firstName: contact.first_name || '',
          lastName: contact.last_name || '',
          title: contact.title || 'Executive',
          company: contact.company?.name || domain.split('.')[0],
          domain: domain,
          linkedinUrl: contact.linkedin || contact.linkedin_url || ''
        }));
      }

      return [];
    } catch (error) {
      const errorMsg = error.response?.data?.message || error.message;
      throw new Error(`Prospeo API failed: ${errorMsg}`);
    }
  }
}
