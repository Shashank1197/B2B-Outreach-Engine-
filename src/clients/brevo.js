import axios from 'axios';
import fs from 'fs';
import path from 'path';

export class BrevoClient {
  constructor(apiKey, senderEmail, senderName, mode = 'simulation') {
    this.apiKey = apiKey;
    this.senderEmail = senderEmail || 'outreach@example.com';
    this.senderName = senderName || 'Outreach Manager';
    this.mode = mode;
    this.baseUrl = 'https://api.brevo.com/v3';
  }

  /**
   * Sends a personalized email using Brevo's Transactional Email API.
   * @param {string} toEmail Recipient email address
   * @param {string} toName Recipient name
   * @param {string} subject Email subject
   * @param {string} body Email body
   * @returns {Promise<Object>} API response status and message ID
   */
  async sendEmail(toEmail, toName, subject, body) {
    const isMockKey = !this.apiKey || this.apiKey.includes('your_brevo') || this.apiKey.includes('mock_key');
    if (this.mode === 'simulation' || isMockKey) {
      // Simulate API latency
      await new Promise((resolve) => setTimeout(resolve, 800));

      // In simulation mode, write the sent email to a local file in scratch folder
      const logDir = path.resolve(process.cwd(), 'outbox_logs');
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      
      const fileName = `outbox_${Date.now()}_${toEmail.replace(/[^a-z0-9]/gi, '_')}.txt`;
      const logPath = path.join(logDir, fileName);
      const emailContent = `FROM: "${this.senderName}" <${this.senderEmail}>\nTO: "${toName}" <${toEmail}>\nSUBJECT: ${subject}\n\n${body}\n`;
      fs.writeFileSync(logPath, emailContent, 'utf-8');

      return {
        success: true,
        messageId: `simulated-${Math.random().toString(36).substr(2, 9)}`,
        loggedTo: logPath
      };
    }

    try {
      // Endpoint: POST /smtp/email
      const response = await axios.post(
        `${this.baseUrl}/smtp/email`,
        {
          sender: {
            name: this.senderName,
            email: this.senderEmail
          },
          to: [
            {
              email: toEmail,
              name: toName
            }
          ],
          subject: subject,
          textContent: body
        },
        {
          headers: {
            'api-key': this.apiKey,
            'Content-Type': 'application/json'
          }
        }
      );

      return {
        success: true,
        messageId: response.data.messageId || 'sent'
      };
    } catch (error) {
      const errorMsg = error.response?.data?.message || error.message;
      throw new Error(`Brevo API failed: ${errorMsg}`);
    }
  }
}
