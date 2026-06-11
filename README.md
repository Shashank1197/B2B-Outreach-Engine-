# 🤖 Automated B2B Cold Outreach Pipeline Engine

This project is a premium, fully-functional command-line program that implements an automated 4-stage B2B cold outreach pipeline. It is designed to take a single seed domain as human input, discover similar companies, find decision-makers, resolve their verified work emails, and send personalized outreach emails via Brevo—with a built-in interactive safety checkpoint.

---

## 🛠️ Tech Stack & Dependencies
* **Core:** Node.js (ES Modules, JavaScript)
* **UX/CLI Design:**
  * `chalk`: Vibrant terminal styling.
  * `ora`: Smooth, interactive loading spinners.
  * `prompts`: User-friendly interactive forms and confirmations.
  * `cli-table3`: Clean, formatted summaries.
  * `dotenv`: Environment configuration variables.
  * `axios`: HTTP request framework for API endpoints.

---

## 📂 Project Structure
```text
outreach-pipeline/
├── src/
│   ├── clients/
│   │   ├── ocean.js       # Stage 1: Ocean.io API client
│   │   ├── prospeo.js     # Stage 2: Prospeo API client
│   │   ├── eazyreach.js   # Stage 3: Email resolution API client
│   │   └── brevo.js       # Stage 4: Brevo Transactional Email client
│   ├── utils/
│   │   ├── logger.js      # Stylized terminal logging helper
│   │   └── mockData.js    # Simulation data generation
│   ├── pipeline.js        # Main orchestrator linking all 4 stages
│   └── index.js           # CLI entry point, argument parsing, & prompts
├── outbox_logs/           # Log folder for simulated outreach emails (automatically created)
├── config.json            # Target titles & personalized email copy template
├── .env.example           # API keys template structure
├── .env                   # Active configuration file (initialized for simulation)
└── package.json           # Project manifest
```

---

## 🔄 The 4-Stage Outreach Pipeline

```mermaid
flowchart LR
    seed[Seed Domain] --> stage1[1. Ocean.io]
    stage1 -->|Lookalike Domains| stage2[2. Prospeo]
    stage2 -->|Decision-Makers & LinkedIn URLs| stage3[3. Eazyreach]
    stage3 -->|Verified Work Emails| checkpoint{Safety Checkpoint}
    checkpoint -->|Confirm| stage4[4. Brevo]
    stage4 -->|Outreach Mail Sent| success[Done]
```

### 1. Ocean.io (Stage 1 - Discover Lookalike Companies)
Expands the seed domain (e.g. `stripe.com`) into a clean list of similar target company domains matching firmographics, market segment, and company size.
* **Endpoint:** `POST https://api.ocean.io/v3/search/companies`

### 2. Prospeo (Stage 2 - Find Decision-Makers)
Searches each similar domain for contacts that match your target designations (e.g. VP, C-Level) within target departments (e.g. Sales, Marketing, Growth, Engineering).
* **Endpoint:** `POST https://api.prospeo.io/search-person`

### 3. Eazyreach (Stage 3 - Resolve Work Email IDs)
Takes the resolved LinkedIn URLs from Prospeo and converts them into verified, highly-deliverable work email addresses.
* **Live Fallback:** Standard developer APIs like Proxycurl or Tomba can be configured in `.env` to execute this stage programmatically.

### 🛑 Safety Checkpoint (Interactive Halt)
Before any email is sent, the pipeline displays a beautiful summary table showing the target name, company, title, email, verification score, and subject preview. It requires you to type `y` to confirm before proceeding.

### 4. Brevo (Stage 4 - Send Personalized Outreach)
Generates personalized copies replacing placeholders `{firstName}`, `{company}`, and `{title}` dynamically and dispatches them automatically.
* **Endpoint:** `POST https://api.brevo.com/v3/smtp/email`

---

## 🚀 Setup & Execution

### 1. Installation
Install the project dependencies:
```bash
npm install
```

### 2. Configuration & Execution Modes
The tool operates in two key modes depending on your `.env` setup:

* **Simulation Mode (`PIPELINE_MODE=simulation`):** Ideal for demos. Uses high-fidelity local mock databases to simulate the pipeline and writes files to `outbox_logs/`.
* **Live Mode (`PIPELINE_MODE=live`):** Connects to APIs and the open web.
  * **With API Keys:** If keys (`OCEAN_API_KEY`, `PROSPEO_API_KEY`, etc.) are provided in `.env`, the tool will call the official endpoints.
  * **Without API Keys (Free Open Web Scraping):** If API keys are left as mock values, the tool automatically falls back to:
    * **Stage 1 (Ocean.io Alternative):** Scrapes DuckDuckGo search results for real competitors.
    * **Stage 2 (Prospeo Alternative):** Runs LinkedIn X-ray search queries on DuckDuckGo to extract real profiles and titles for the company.
    * **Stage 3 (Eazyreach Alternative):** Generates target email permutations and runs a **live SMTP TCP connection handshake** on Port 25 to check mailbox existence against the target server!
    * **Stage 4 (Brevo Alternative):** If no `BREVO_API_KEY` is present, it will log the personalized outreach emails to the `outbox_logs/` directory.

To update target designations or customize the outreach email copy, edit `config.json`.

### 3. Running the CLI

#### Run Interactively (Recommended)
Simply start the CLI. It will prompt you for the seed domain and execution mode:
```bash
npm start
```

#### Run with Command Line Arguments
You can bypass prompts by passing the seed domain directly:
```bash
# Run in Simulation Mode (Dry-Run)
node src/index.js stripe.com --dry-run

# Run in Live Mode
node src/index.js stripe.com --live
```

---

## 🧪 Simulation Output
When running in Simulation Mode, outreach emails are written to local files in the `outbox_logs/` folder so you can review the exact copy and recipients without sending real emails.

## 📸 Screenshots

Below is the step-by-step walkthrough of the pipeline execution in action:

### 1️⃣ Pipeline Initialization & Finding Lookalikes
![Stage 1: Ocean.io Company Search](screenshots/pipeline_step_1.png)

### 2️⃣ Decision-Maker Extraction & Filtering
![Stage 2: Prospeo Contact Search](screenshots/pipeline_step_2.png)

### 3️⃣ Interactive Verification Checkpoint
![Stage 3: Interactive Verification Checkpoint](screenshots/pipeline_step_3.png)

### 4️⃣ Email Generation & Logging
![Stage 4: Brevo Email Generation](screenshots/pipeline_step_4.png)
