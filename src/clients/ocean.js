import axios from 'axios';
import { getMockLookalikes } from '../utils/mockData.js';
import { scrapeLookalikes } from '../utils/searchScraper.js';

export class OceanClient {
  constructor(apiKey, mode = 'simulation') {
    this.apiKey = apiKey;
    this.mode = mode;
    this.baseUrl = 'https://api.ocean.io';
  }

  /**
   * Retrieves a list of lookalike company domains for a given seed domain.
   * @param {string} seedDomain 
   * @returns {Promise<string[]>} List of company domains
   */
  async findLookalikes(seedDomain) {
    // If running in simulation or if key is missing/placeholder, use our free open search scraper
    const isMockKey = !this.apiKey || this.apiKey.includes('mock_key') || this.apiKey.includes('your_ocean');
    if (this.mode === 'simulation' || isMockKey) {
      const scraped = await scrapeLookalikes(seedDomain);
      if (scraped && scraped.length > 0) {
        return scraped;
      }
      // Fallback to mock data if scraping failed
      return getMockLookalikes(seedDomain);
    }

    try {
      // Endpoint: POST /v3/search/companies
      const response = await axios.post(
        `${this.baseUrl}/v3/search/companies`,
        {
          companiesFilters: {
            lookalike: {
              seedDomains: [seedDomain]
            }
          },
          size: 5
        },
        {
          headers: {
            'X-Api-Token': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      // Parse output domains. Assuming Ocean.io standard company model format:
      // Response includes items: [{ domain: 'competitor.com', ... }]
      if (response.data && response.data.items) {
        return response.data.items.map(item => item.domain).filter(Boolean);
      }
      
      // Fallback format check
      if (Array.isArray(response.data)) {
        return response.data.map(item => item.domain || item).filter(Boolean);
      }

      return [];
    } catch (error) {
      const errorMsg = error.response?.data?.message || error.message;
      throw new Error(`Ocean.io API failed: ${errorMsg}`);
    }
  }
}
