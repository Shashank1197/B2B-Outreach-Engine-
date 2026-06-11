#!/usr/bin/env node

/**
 * B2B Cold Outreach Automated Pipeline CLI Entry Point
 */

import dotenv from 'dotenv';
import prompts from 'prompts';
import { OutreachPipeline } from './pipeline.js';
import { logger } from './utils/logger.js';

// Load environment variables
dotenv.config();

/**
 * Parses simple command line arguments:
 * --seed <domain> (The reference seed company domain)
 * --live          (Force live API mode)
 * --dry-run       (Force simulation mode)
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {
    seed: null,
    mode: null
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--seed' && args[i + 1]) {
      parsed.seed = args[i + 1];
      i++;
    } else if (args[i] === '--live') {
      parsed.mode = 'live';
    } else if (args[i] === '--dry-run') {
      parsed.mode = 'simulation';
    } else if (!args[i].startsWith('-') && !parsed.seed) {
      // Treat the first non-hyphen argument as seed domain if --seed wasn't specified
      parsed.seed = args[i];
    }
  }

  return parsed;
}

async function main() {
  console.clear();
  console.log(logger.bold(logger.highlight(`
==================================================
      🤖 AUTOMATED B2B OUTREACH ENGINE CLI
==================================================
  `)));

  const parsedArgs = parseArgs();
  
  // Set defaults from env or parsed args
  const envConfig = { ...process.env };
  if (parsedArgs.mode) {
    envConfig.PIPELINE_MODE = parsedArgs.mode;
  }

  let seedDomain = parsedArgs.seed;
  let pipelineMode = envConfig.PIPELINE_MODE || 'simulation';

  // If arguments are missing, prompt interactively
  if (!seedDomain) {
    logger.info('No arguments provided. Launching interactive setup...');
    
    const questions = [
      {
        type: 'text',
        name: 'seed',
        message: 'Enter seed domain (e.g. stripe.com, hubspot.com, notion.so):',
        validate: value => value ? true : 'Seed domain cannot be empty.'
      },
      {
        type: 'select',
        name: 'mode',
        message: 'Choose execution mode:',
        choices: [
          { title: 'Simulation Mode (Dry-Run, mock data)', value: 'simulation' },
          { title: 'Live API Mode (Requires configured credentials)', value: 'live' }
        ],
        initial: 0
      }
    ];

    const answers = await prompts(questions);
    
    // Check if user cancelled using Ctrl+C
    if (!answers.seed || !answers.mode) {
      logger.warn('Setup cancelled. Exiting.');
      process.exit(0);
    }

    seedDomain = answers.seed;
    pipelineMode = answers.mode;
  }

  // Final config update
  envConfig.PIPELINE_MODE = pipelineMode;

  // Notify user about API keys and fallbacks if live mode is selected
  if (pipelineMode === 'live') {
    const missingKeys = [];
    if (!envConfig.OCEAN_API_KEY || envConfig.OCEAN_API_KEY.includes('your_ocean') || envConfig.OCEAN_API_KEY.includes('mock_key')) {
      missingKeys.push('OCEAN_API_KEY (Will fall back to free DuckDuckGo competitor search)');
    }
    if (!envConfig.PROSPEO_API_KEY || envConfig.PROSPEO_API_KEY.includes('your_prospeo') || envConfig.PROSPEO_API_KEY.includes('mock_key')) {
      missingKeys.push('PROSPEO_API_KEY (Will fall back to free LinkedIn X-ray search)');
    }
    if (!envConfig.BREVO_API_KEY || envConfig.BREVO_API_KEY.includes('your_brevo') || envConfig.BREVO_API_KEY.includes('mock_key')) {
      missingKeys.push('BREVO_API_KEY (Email sending will run in simulated logging mode)');
    }

    if (missingKeys.length > 0) {
      logger.warn('Running with missing API credentials:');
      missingKeys.forEach(key => logger.bullet(key));
      logger.info('Starting pipeline utilizing open web scraping & SMTP connection validation checks.');
    }
  }

  // Initialize and run the pipeline
  try {
    const pipeline = new OutreachPipeline(envConfig);
    await pipeline.run(seedDomain);
  } catch (error) {
    logger.error(`Pipeline runtime error: ${error.message}`);
    process.exit(1);
  }
}

main().catch(error => {
  logger.error(`Critical CLI Error: ${error.message}`);
  process.exit(1);
});
