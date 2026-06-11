import fs from 'fs';
import path from 'path';
import ora from 'ora';
import prompts from 'prompts';
import Table from 'cli-table3';
import { OceanClient } from './clients/ocean.js';
import { ProspeoClient } from './clients/prospeo.js';
import { EazyreachClient } from './clients/eazyreach.js';
import { BrevoClient } from './clients/brevo.js';
import { logger } from './utils/logger.js';

export class OutreachPipeline {
  constructor(envConfig) {
    this.mode = envConfig.PIPELINE_MODE || 'simulation';
    
    // Load config.json
    const configPath = path.resolve(process.cwd(), 'config.json');
    this.config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

    // Initialize Clients
    this.ocean = new OceanClient(envConfig.OCEAN_API_KEY, this.mode);
    this.prospeo = new ProspeoClient(envConfig.PROSPEO_API_KEY, this.mode);
    this.eazyreach = new EazyreachClient(
      envConfig.EAZYREACH_API_KEY, 
      envConfig.EAZYREACH_PROVIDER || 'mock', 
      this.mode
    );
    this.brevo = new BrevoClient(
      envConfig.BREVO_API_KEY, 
      envConfig.BREVO_SENDER_EMAIL, 
      envConfig.BREVO_SENDER_NAME, 
      this.mode
    );
  }

  /**
   * Runs the full outreach pipeline end-to-end.
   * @param {string} seedDomain 
   */
  async run(seedDomain) {
    logger.info(`Starting outreach pipeline. Seed Domain: ${logger.highlight(seedDomain)}`);
    logger.info(`Running in ${logger.bold(this.mode.toUpperCase())} mode.`);

    // --- STAGE 1: FIND LOOKALIKE COMPANIES ---
    logger.stage(1, 'Find Lookalike Companies', 'Expanding seed domain via Ocean.io');
    const stage1Spinner = ora({ text: `Querying Ocean.io for lookalikes of ${seedDomain}...`, color: 'magenta' }).start();
    
    let lookalikes = [];
    try {
      lookalikes = await this.ocean.findLookalikes(seedDomain);
      if (lookalikes.length === 0) {
        stage1Spinner.fail('Ocean.io returned 0 lookalike companies.');
        logger.error('Pipeline stopped: No target companies found.');
        return;
      }
      stage1Spinner.succeed(`Found ${lookalikes.length} lookalike companies!`);
      lookalikes.forEach((domain, idx) => logger.step(`Company ${idx + 1}`, domain));
    } catch (error) {
      stage1Spinner.fail(`Stage 1 failed: ${error.message}`);
      return;
    }

    // --- STAGE 2: FIND DECISION-MAKERS ---
    logger.stage(2, 'Find Decision-Makers', 'Extracting C-suite/VP contacts from Prospeo');
    const stage2Spinner = ora({ text: 'Resolving decision-makers for target companies...', color: 'cyan' }).start();
    
    let decisionMakers = [];
    try {
      for (const domain of lookalikes) {
        stage2Spinner.text = `Resolving decision-makers for ${domain}...`;
        const contacts = await this.prospeo.findDecisionMakers(
          domain, 
          this.config.targetSeniorities, 
          this.config.targetDepartments
        );
        decisionMakers.push(...contacts);
        // Resiliency: Sleep to respect API rate limits
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      // Resiliency: Deduplicate decision-makers by LinkedIn URL or name to prevent duplicate emails
      const uniqueDecisionMakers = [];
      const seenLinkedinUrls = new Set();
      for (const contact of decisionMakers) {
        const key = contact.linkedinUrl || `${contact.firstName.toLowerCase()}-${contact.lastName.toLowerCase()}`;
        if (!seenLinkedinUrls.has(key)) {
          seenLinkedinUrls.add(key);
          uniqueDecisionMakers.push(contact);
        }
      }
      decisionMakers = uniqueDecisionMakers;

      if (decisionMakers.length === 0) {
        stage2Spinner.fail('Prospeo returned 0 decision-makers across all lookalikes.');
        logger.error('Pipeline stopped: No decision-maker profiles found.');
        return;
      }
      stage2Spinner.succeed(`Identified and deduplicated ${decisionMakers.length} unique decision-makers!`);
      decisionMakers.forEach(contact => {
        logger.step(contact.company, `${contact.firstName} ${contact.lastName} (${contact.title}) - ${contact.linkedinUrl}`);
      });
    } catch (error) {
      stage2Spinner.fail(`Stage 2 failed: ${error.message}`);
      return;
    }

    // --- STAGE 3: RESOLVE WORK EMAIL IDS ---
    logger.stage(3, 'Resolve Work Email IDs', 'Enriching LinkedIn profiles into verified emails via Eazyreach');
    const stage3Spinner = ora({ text: 'Resolving work email addresses...', color: 'blue' }).start();
    
    const enrichedLeads = [];
    try {
      for (const contact of decisionMakers) {
        stage3Spinner.text = `Resolving email for ${contact.firstName} ${contact.lastName} (${contact.company})...`;
        
        if (!contact.linkedinUrl) {
          logger.warn(`Skipping ${contact.firstName} ${contact.lastName}: No LinkedIn URL found.`);
          continue;
        }

        const emailResult = await this.eazyreach.resolveEmail(contact);
        enrichedLeads.push({
          ...contact,
          email: emailResult.email,
          emailStatus: emailResult.status,
          score: emailResult.score
        });
        
        // Resiliency: Sleep to respect email verification rate limits
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      if (enrichedLeads.length === 0) {
        stage3Spinner.fail('Failed to resolve verified emails for any target contacts.');
        logger.error('Pipeline stopped: No valid email addresses.');
        return;
      }
      stage3Spinner.succeed(`Resolved emails for ${enrichedLeads.length} contacts!`);
    } catch (error) {
      stage3Spinner.fail(`Stage 3 failed: ${error.message}`);
      return;
    }

    // --- SAFETY CHECKPOINT ---
    logger.stage('★', 'Safety Checkpoint', 'Verify details before launching email outreach');
    
    // Build Table
    const table = new Table({
      head: ['#', 'Name', 'Title', 'Company', 'Email', 'Status', 'Score'],
      style: {
        head: ['magenta', 'bold'],
        border: ['gray']
      }
    });

    enrichedLeads.forEach((lead, idx) => {
      table.push([
        idx + 1,
        `${lead.firstName} ${lead.lastName}`,
        lead.title,
        lead.company,
        lead.email,
        lead.emailStatus,
        `${lead.score}%`
      ]);
    });

    console.log(table.toString());
    console.log('\n' + logger.bold('Draft Email Subject Preview: ') + logger.highlight(this.config.emailTemplate.subject.replace('{company}', enrichedLeads[0].company)));
    console.log(logger.dim('Email body preview matches template defined in config.json.\n'));

    // Confirmation Prompt
    const response = await prompts({
      type: 'confirm',
      name: 'proceed',
      message: `Do you want to proceed and send these ${enrichedLeads.length} emails?`,
      initial: false
    });

    if (!response.proceed) {
      logger.warn('Pipeline execution canceled by user. No emails were sent.');
      return;
    }

    // --- STAGE 4: SEND PERSONALIZED OUTREACH ---
    logger.stage(4, 'Send Personalized Outreach', 'Dispatching transactional emails via Brevo');
    
    for (const lead of enrichedLeads) {
      const stage4Spinner = ora({ 
        text: `Drafting outreach email to ${lead.firstName} (${lead.email})...`, 
        color: 'green' 
      }).start();

      // Resiliency check: Skip undeliverable emails to preserve domain reputation
      if (lead.emailStatus === 'undeliverable') {
        stage4Spinner.warn(`Skipped ${lead.email}: Mailbox is undeliverable.`);
        continue;
      }

      try {
        // Compile email template dynamically
        const formattedSubject = this.config.emailTemplate.subject
          .replace('{company}', lead.company);
        
        const formattedBody = this.config.emailTemplate.body
          .replace(/{firstName}/g, lead.firstName)
          .replace(/{lastName}/g, lead.lastName)
          .replace(/{title}/g, lead.title)
          .replace(/{company}/g, lead.company)
          .replace(/{senderName}/g, this.brevo.senderName);

        // Send
        const result = await this.brevo.sendEmail(
          lead.email,
          `${lead.firstName} ${lead.lastName}`,
          formattedSubject,
          formattedBody
        );

        if (this.mode === 'simulation') {
          stage4Spinner.succeed(`Simulated email sent to ${lead.email}! Logged at: ${path.basename(result.loggedTo)}`);
        } else {
          stage4Spinner.succeed(`Email successfully sent to ${lead.email}! Message ID: ${result.messageId}`);
        }
      } catch (error) {
        stage4Spinner.fail(`Failed to send email to ${lead.email}: ${error.message}`);
      }

      // Resiliency: Sleep to respect outbound email server rate limits
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    logger.divider();
    logger.success('B2B Cold Outreach Pipeline Complete!');
    if (this.mode === 'simulation') {
      logger.info(`Look in the ${logger.bold('outbox_logs')} directory for the simulated outreach emails.`);
    }
  }
}
