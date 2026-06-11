import { promises as dns } from 'dns';
import net from 'net';

/**
 * Perform SMTP handshake with mail exchange server on port 25.
 * @param {string} mxHost Mail exchanger host
 * @param {string} targetEmail Email address to verify
 * @param {string} senderEmail Sender email for MAIL FROM
 * @returns {Promise<Object>} Verification details
 */
function checkSmtpSocket(mxHost, targetEmail, senderEmail) {
  return new Promise((resolve) => {
    const socket = net.createConnection(25, mxHost);
    socket.setTimeout(5000); // 5 seconds timeout
    
    let step = 0;
    let buffer = '';
    let resolved = false;

    function finish(result) {
      if (resolved) return;
      resolved = true;
      try {
        socket.write('QUIT\r\n');
        socket.end();
      } catch (e) {
        // Ignore write errors on close
      }
      socket.destroy();
      resolve(result);
    }

    socket.on('data', (data) => {
      buffer += data.toString();
      
      while (buffer.includes('\n')) {
        const lineIndex = buffer.indexOf('\n');
        const line = buffer.substring(0, lineIndex).trim();
        buffer = buffer.substring(lineIndex + 1);
        
        const code = parseInt(line.substring(0, 3));
        
        if (step === 0) {
          // Expected greeting: 220
          if (code === 220) {
            socket.write('EHLO outreach-agent.com\r\n');
            step = 1;
          } else {
            finish({ valid: false, reason: 'INVALID_GREETING', detail: line });
          }
        } else if (step === 1) {
          // Expected EHLO response: 250
          // multi-line response lines start with "250-", final line is "250 "
          if (line.charAt(3) === ' ' || line.charAt(3) === '') {
            if (code === 250) {
              socket.write(`MAIL FROM:<${senderEmail}>\r\n`);
              step = 2;
            } else {
              finish({ valid: false, reason: 'EHLO_REJECTED', detail: line });
            }
          }
        } else if (step === 2) {
          // Expected MAIL FROM response: 250
          if (code === 250) {
            socket.write(`RCPT TO:<${targetEmail}>\r\n`);
            step = 3;
          } else {
            finish({ valid: false, reason: 'SENDER_REJECTED', detail: line });
          }
        } else if (step === 3) {
          // Expected RCPT TO response: 250 or 251
          if (code === 250 || code === 251) {
            finish({ valid: true, reason: 'DELIVERABLE', detail: line });
          } else {
            finish({ valid: false, reason: 'UNDELIVERABLE', detail: line });
          }
        }
      }
    });

    socket.on('error', (err) => {
      finish({ valid: false, reason: 'CONNECTION_ERROR', error: err.message });
    });

    socket.on('timeout', () => {
      finish({ valid: false, reason: 'CONNECTION_TIMEOUT' });
    });

    socket.on('close', () => {
      finish({ valid: false, reason: 'CONNECTION_CLOSED' });
    });
  });
}

// Cache port 25 blocking state to prevent long timeouts on subsequent email candidates
let isPort25BlockedGlobally = false;

/**
 * Verifies an email address using MX lookup and Port 25 SMTP handshake checks.
 * Handles ISP Port 25 blocks by failing forward with an "inconclusive" warning.
 * 
 * @param {string} targetEmail Email address to verify
 * @param {string} senderEmail Sender email (default is outreach@example.com)
 * @returns {Promise<Object>} Verification status
 */
export async function verifyEmailAddress(targetEmail, senderEmail = 'outreach@example.com') {
  const domain = targetEmail.split('@')[1];
  if (!domain) {
    return { valid: false, status: 'invalid', score: 0, reason: 'MALFORMED_EMAIL' };
  }

  // If we already detected a Port 25 block globally, bypass socket connection immediately to avoid timeout lag
  if (isPort25BlockedGlobally) {
    return {
      valid: true,
      status: 'inconclusive (Port 25 Blocked)',
      score: 70,
      reason: 'Bypassed SMTP handshake check due to global Port 25 block detection'
    };
  }

  // Step 1: DNS MX Record lookup
  let mxRecords;
  try {
    mxRecords = await dns.resolveMx(domain);
  } catch (err) {
    return {
      valid: false,
      status: 'invalid',
      score: 10,
      reason: `MX_DNS_RESOLUTION_FAILED: ${err.message}`
    };
  }

  if (!mxRecords || mxRecords.length === 0) {
    return {
      valid: false,
      status: 'invalid',
      score: 10,
      reason: 'NO_MX_RECORDS_ON_DOMAIN'
    };
  }

  // Sort MX records by priority (lower is preferred)
  mxRecords.sort((a, b) => a.priority - b.priority);
  const mxHost = mxRecords[0].exchange;

  // Step 2: Connect via Port 25 TCP Socket
  const checkResult = await checkSmtpSocket(mxHost, targetEmail, senderEmail);

  if (checkResult.valid) {
    return {
      valid: true,
      status: 'verified',
      score: 95,
      reason: checkResult.reason
    };
  }

  // Check if failure is due to port 25 blocking/timeout (very common on consumer connections)
  const isPortBlocked = 
    checkResult.reason === 'CONNECTION_TIMEOUT' ||
    (checkResult.reason === 'CONNECTION_ERROR' && 
      (checkResult.error.includes('ETIMEDOUT') || 
       checkResult.error.includes('ECONNREFUSED') ||
       checkResult.error.includes('EACCES')));

  if (isPortBlocked) {
    isPort25BlockedGlobally = true;
    return {
      valid: true, // Fail forward
      status: 'inconclusive (Port 25 Blocked)',
      score: 70, // Reasonable guess confidence
      reason: `SMTP check blocked by local firewall/ISP: ${checkResult.error || 'Timeout'}`
    };
  }

  return {
    valid: false,
    status: 'undeliverable',
    score: 0,
    reason: `${checkResult.reason}: ${checkResult.detail || checkResult.error || ''}`
  };
}
