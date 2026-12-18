# CJ DevMind AI

**CJ DevMind AI — Intelligent Developer Assistant** is an AI-powered developer assistant that analyses code, diagnoses programming errors, and provides intelligent explanations using Google Gemini AI and real code-analysis tools.

**Developer:** Joshua Onofe (CJ-Tech17)

## Features

- Multi-language code analysis across eight languages.
- Gemini-powered explanations and reasoning.
- AI function calling with real code-analysis tools.
- JavaScript and Python error diagnosis.
- Actionable explanations and improvement suggestions.
- Deterministic analysis fallback when AI is unavailable.
- HTTP API and web interface.
- Input validation and controlled error handling.
- Sentry Agent Tracing.
- Automated tests.

## Supported Languages

### Code Analysis

| Language | Analysis Engine |
|---|---|
| JavaScript | ESLint |
| Python | Ruff |
| Java | PMD |
| C | Clang |
| C++ | Clang++ |
| TypeScript | TypeScript Compiler API |
| HTML | HTML-Validate |
| CSS | Stylelint |

### Error Diagnosis

Dedicated error diagnosis currently supports:

- **JavaScript:** ReferenceError, TypeError, SyntaxError, and module errors.
- **Python:** NameError, ModuleNotFoundError, SyntaxError, IndentationError, TypeError, and ValueError.

Other languages support code analysis but do not currently have dedicated error-message diagnosis.

## How It Works

1. A developer submits code or a programming error.
2. The appropriate analysis tool examines the input.
3. The application collects deterministic findings.
4. Gemini receives the request and relevant analysis results.
5. Gemini can call available analysis tools for further investigation.
6. The application returns the findings and AI explanation.

The deterministic analysis layer remains available when Gemini is unavailable. AI failures do not automatically invalidate successful static-analysis results.

## Technology Stack

- JavaScript (ES Modules)
- Node.js
- HTML and CSS
- Google Gemini API
- Sentry Node.js SDK
- ESLint
- Ruff
- PMD
- Clang and Clang++
- TypeScript Compiler API
- HTML-Validate
- Stylelint
- Git and GitHub

## API Documentation

### Health Check

**GET `/api/health`**

Checks whether the application is running.

```bash
curl http://localhost:3000/api/health
```

### Code Analysis

**POST `/api/assistant`**

Example request:

```json
{
  "action": "analyze_code",
  "language": "javascript",
  "code": "const total = 10;"
}
```

Supported language values: `javascript`, `python`, `java`, `c`, `cpp`, `typescript`, `html`, `css`.

### Error Diagnosis

**POST `/api/assistant`**

Example request:

```json
{
  "action": "analyze_error",
  "language": "javascript",
  "errorMessage": "ReferenceError: total is not defined"
}
```

The language defaults to `javascript` when omitted.

### Example API Requests

Code analysis:

```bash
curl -X POST http://localhost:3000/api/assistant \
  -H "Content-Type: application/json" \
  -d '{
    "action": "analyze_code",
    "language": "javascript",
    "code": "const total = 10;"
  }'
```

Error diagnosis:

```bash
curl -X POST http://localhost:3000/api/assistant \
  -H "Content-Type: application/json" \
  -d '{
    "action": "analyze_error",
    "language": "javascript",
    "errorMessage": "ReferenceError: total is not defined"
  }'
```

### API Response

Successful assistant requests return:

- `success` — whether deterministic analysis succeeded.
- `agent` — assistant identifier.
- `action` — requested operation.
- `result` — deterministic analysis results.
- `ai` — Gemini explanation or AI availability error.

The `ai` field can be `null` when AI analysis is not attempted.

### HTTP Error Handling

| Status | Meaning |
|---|---|
| 400 | Invalid JSON or assistant request |
| 404 | Unknown route |
| 413 | Request body exceeds 1 MB |
| 500 | Unexpected internal server error |

## Sentry Agent Tracing

CJ DevMind AI uses the Sentry Node.js SDK for monitoring, exception reporting, and agent execution tracing.

Custom spans include:

| Span | Purpose |
|---|---|
| `assistant.handle_request` | Tracks assistant requests |
| `assistant.analyze_code` | Tracks code analysis |
| `assistant.analyze_error` | Tracks error diagnosis |
| `assistant.agent.run` | Tracks AI agent execution |
| `gemini.interaction` | Tracks Gemini interactions |
| `assistant.tool.analyze_code` | Tracks code-analysis tool calls |
| `assistant.tool.analyze_error` | Tracks error-analysis tool calls |

The integration also supports HTTP request tracing and exception reporting.

A configured `SENTRY_DSN` is required to send monitoring data to Sentry.

## Running the Project Locally

### Requirements

- Node.js and npm.
- Python and Ruff for Python analysis.
- Java 21 and PMD 7.30.0 for Java analysis.
- Clang for C analysis.
- Clang++ for C++ analysis.
- Google Gemini API key for AI functionality.
- Sentry DSN for monitoring (optional).

JavaScript, TypeScript, HTML, and CSS analysis use installed Node.js dependencies.

External analyzer executables must be available through your system `PATH` or configured through their environment variables.

### Installation

Clone the repository:

```bash
git clone https://github.com/CJ-Tech17/cj-devmind-ai.git
cd cj-devmind-ai
```

Install dependencies:

```bash
npm install
```

Install and configure the required external analysis tools separately if they are not already available on your system.

### Environment Configuration

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_gemini_model

SENTRY_DSN=your_sentry_dsn
SENTRY_RELEASE=cj-devmind-ai@0.1.0
SENTRY_ENVIRONMENT=development
SENTRY_DEBUG=false

PORT=3000
```

Optional executable-path overrides:

```env
RUFF_PATH=ruff
PMD_PATH=pmd
CLANG_PATH=clang
CLANGXX_PATH=clang++
```

Replace placeholders with your actual configuration.

Keep `.env` private. Never commit API keys, DSNs, or other credentials to GitHub.

### Start the Application

```bash
npm start
```

The application uses port `3000` by default. The `PORT` environment variable can override it.

Open `http://localhost:3000` in your browser.

### Run Tests

```bash
npm test
```

The test suite uses Node.js's built-in test runner.

## Railway Deployment

The repository includes a `railpack.json` configuration for Railway deployment.

The configuration specifies:

- Node.js as the application provider.
- Ruff 0.17.6 for Python analysis.
- Java 21.
- PMD 7.30.0 for Java analysis.
- Clang and Clang++ for C and C++ analysis.
- PMD download checksum verification.
- PMD deployment output and executable-path configuration.

Configure the required Gemini and Sentry environment variables in Railway's service settings.

For production, use:

```env
SENTRY_ENVIRONMENT=production
SENTRY_DEBUG=false
SENTRY_RELEASE=cj-devmind-ai@0.1.0
```

The Railway configuration describes the intended build and runtime setup. A successful deployment must still be verified in the Railway environment.

## Project Status

CJ DevMind AI currently includes:

- Eight implemented code-analysis languages.
- Two languages with dedicated error diagnosis.
- Gemini-powered AI reasoning and function calling.
- Deterministic analysis fallback.
- Sentry Agent Tracing.
- HTTP API and web interface.
- Automated tests.
- Railway deployment configuration.

Ongoing work includes improving tracing metadata, strengthening error tracing, refining the interface, verifying deployment behaviour, and completing challenge preparation.

## Developer

**Joshua Onofe (CJ-Tech17)**

GitHub: https://github.com/CJ-Tech17

Repository: https://github.com/CJ-Tech17/cj-devmind-ai
