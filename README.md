# RealityCheck — Software Health & Risk Intelligence Platform

RealityCheck is a full-stack, serverless cloud platform that analyzes GitHub repositories and gives developers a measurable view of software maintainability, security posture, architectural coupling, and delivery risk.

- **Live Web App (AWS Amplify)**: https://main.dhdnautxcgk6r.amplifyapp.com/

---

## Project Overview

Developers enter a GitHub repository URL (`https://github.com/owner/repo`) and RealityCheck evaluates the codebase across **7 weighted health categories**, runs static security and complexity checks, predicts maintenance risk using a **custom-trained multinomial logistic regression model**, and surfaces **Amazon Bedrock** AI insights and a guarded repository Q&A assistant.

### Key Capabilities
- **Overall Health Score (`/100`) & Risk Level**: Combines category scores into an overall score and classifies risk as `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL`.
- **7 Health Categories & Drill-Down**:
  - **Architecture** (circular dependencies, module coupling, directory structure)
  - **Test Coverage** (test-to-source ratio, test functions, assertions)
  - **Documentation** (README presence/quality, docs-to-source ratio, CHANGELOG)
  - **Security** (hardcoded secrets, dangerous APIs, severity penalties)
  - **Code Complexity** (cyclomatic complexity, max nesting depth, high-complexity functions)
  - **Dependency Risk** (declared dependencies, lock files, ecosystems)
  - **Git Activity** (recent commits, contributor concentration, staleness)
- **Findings & Evidence**: Filterable, searchable, and sortable findings list with severity badges (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), affected file paths, and expandable evidence details.
- **Hotspots & Recommendations**: Two-column risk breakdown paired with prioritized, numbered remediation actions.
- **AI Analysis Summary & Bedrock Insights**:
  - **AI Insights**: Powered by **Amazon Bedrock** (`amazon.nova-lite-v1:0` via the Converse API) with deterministic fallback.
  - **AI Analysis Summary**: Executive summary card computed directly from measured repository metrics.
- **Guarded Repo Chat**: Floating bottom-right **Ask Repo AI** assistant backed by **Amazon Bedrock** (`amazon.nova-lite-v1:0`) with strict repository-only system guardrails and optional `BEDROCK_GUARDRAIL_ID` support.
- **PR Monitoring**: GitHub webhook integration (`POST /webhooks/github`, `GET /webhooks/github`) that records incoming `pull_request` events (`opened`, `synchronize`, `reopened`) and displays a live **Recent Pull Requests** feed.
- **Repository File Browser**: In-app file tree and code viewer powered by the GitHub Contents API.
- **Authentication & Persistence**: AWS Cognito (`USER_PASSWORD_AUTH`) login, `rc_session` cookie + `localStorage` session persistence, and JSON report export.

---

## Architecture

```mermaid
flowchart LR
    U["User (React + Vite)"] -->|Cognito Auth| COG["Amazon Cognito"]
    U -->|HTTPS REST| APIGW["Amazon API Gateway"]
    GH["GitHub Webhooks"] -->|POST /webhooks/github| APIGW
    APIGW --> API["API Lambda (Python)"]
    API -->|Enqueue Job| SQS["Amazon SQS"]
    API -->|Converse API + Guardrails| BR["Amazon Bedrock (Nova Lite)"]
    SQS --> WORKER["Analysis Worker Lambda (Python)"]
    WORKER -->|Fetch Repo & Metrics| GHAPI["GitHub REST API"]
    WORKER -->|ML Risk Inference| ML["Pure-Python ML Predictor"]
    API <--> DDB["Amazon DynamoDB (Repositories, Analyses, Findings)"]
    WORKER --> DDB
    WORKER --> S3["Amazon S3 (Reports Bucket)"]
```

---

## AWS Services Used

| Service | Role in RealityCheck |
| :--- | :--- |
| **Amazon API Gateway** | REST API exposing repository, analysis, findings, webhook, AI insights, and chat endpoints |
| **AWS Lambda** | Serverless compute for `api` handler and `analysis-worker` pipeline |
| **Amazon SQS** | Decouples `POST /analyses` requests from asynchronous repository scanning |
| **Amazon DynamoDB** | Stores registered repositories, analysis jobs/scores, findings, and PR webhook events |
| **Amazon S3** | Stores generated analysis reports |
| **Amazon Cognito** | User Pool authentication (`USER_PASSWORD_AUTH`) protecting the dashboard |
| **Amazon Bedrock** | `amazon.nova-lite-v1:0` Converse API for AI Insights and guarded Repo Chat |
| **AWS Step Functions & IAM** | Orchestration and least-privilege IAM policies (`bedrock:InvokeModel`, `bedrock:ApplyGuardrail`) |

---

## Project Structure

```text
realitycheck/
├── frontend/                          # React 19 + Vite SaaS dashboard
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.jsx                    # Main app shell, routing, polling, chat widget, repo files
│       ├── App.css                    # Enterprise light slate/indigo theme & responsive styles
│       ├── auth/                      # Cognito REST auth client (cognito.js, useAuth.js)
│       └── components/
│           ├── AiInsights.jsx         # Bedrock-powered insights card + hotspot risk %
│           ├── AiSummary.jsx          # Executive summary card from measured metrics
│           ├── CategoryDetail.jsx     # Slide-over category drill-down drawer
│           ├── CategoryScores.jsx     # 7-category score grid
│           ├── FindingsPanel.jsx      # Searchable/filterable/sortable findings toolbar & rows
│           ├── HealthGauge.jsx        # Overall /100 health gauge
│           ├── HealthTrend.jsx        # Multi-run SVG trend chart with range selector
│           ├── HotspotsSection.jsx    # Two-column hotspots & numbered recommendations
│           ├── InputPage.jsx          # Repository URL registration view
│           ├── LoginPage.jsx          # Cognito sign-in page
│           ├── RecentAnalyses.jsx     # Recent analyses widget
│           ├── Sidebar.jsx            # Left navigation sidebar
│           ├── TabBar.jsx             # Dashboard section tabs
│           └── Topbar.jsx             # Breadcrumb, notifications, user menu, Analyze Now
└── infrastructure/                    # AWS CDK (TypeScript) + Python Lambdas + ML
    ├── bin/infrastructure.ts
    ├── lib/infrastructure-stack.ts    # DynamoDB, S3, SQS, Cognito, API Gateway, Lambdas, IAM
    ├── lambda/
    │   ├── api/index.py               # REST API, webhook handler, Bedrock insights & chat
    │   └── analysis-worker/           # Async repository scanner & analyzers
    │       ├── index.py
    │       ├── github_scanner.py
    │       ├── architecture_analyzer.py
    │       ├── code_analyzer.py
    │       ├── complexity_analyzer.py
    │       ├── dependency_analyzer.py
    │       ├── documentation_analyzer.py
    │       ├── security_analyzer.py
    │       ├── test_analyzer.py
    │       ├── risk_engine.py
    │       └── ml/
    │           ├── feature_engine.py
    │           ├── risk_predictor.py
    │           └── risk_model.json
    └── ml-training/                   # Dataset generation, model training, evaluation & tests
        ├── generate_dataset.py
        ├── train_model.py
        ├── verify_model.py
        └── tests/
```

---

## Frontend Setup & Local Development

### Prerequisites
- Node.js 20+ and npm
- Python 3.12+ (for backend syntax checks and ML tests)
- AWS CLI + AWS CDK (`aws-cdk`) configured for deployments

### Run Frontend Locally
```bash
cd frontend
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

### Frontend Checks
```bash
cd frontend
npm run lint
npm run build
```

---

## Backend Setup & Deployment

### 1. Type-Check & Deploy Infrastructure (AWS CDK)
```bash
cd infrastructure
npm install
npx tsc --noEmit
npx cdk deploy
```

### 2. Frontend Deployment (AWS Amplify)
- **Live URL**: https://main.dhdnautxcgk6r.amplifyapp.com/
- Connected to the `main` branch with app root `frontend/` (`npm run build` → `dist/`).
- Environment variables configured in Amplify: `VITE_API_BASE_URL`, `VITE_COGNITO_REGION`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`.

### 3. Configure Lambda Environment Variables
In AWS Lambda Console (or CDK stack):
- On **`analysis-worker`**: set `GITHUB_TOKEN` (GitHub Personal Access Token) to avoid unauthenticated GitHub REST API rate limits (`60 req/hr` vs `5,000 req/hr`).
- On **`api`** (optional): set `BEDROCK_GUARDRAIL_ID` and `BEDROCK_GUARDRAIL_VERSION` to attach an Amazon Bedrock Guardrail resource in addition to the built-in system guardrails.

---

## Environment Variables

### Frontend (`frontend/.env`)
| Variable | Description |
| :--- | :--- |
| `VITE_COGNITO_REGION` | AWS region for Cognito User Pool (e.g. `us-east-1`) |
| `VITE_COGNITO_USER_POOL_ID` | Cognito User Pool ID |
| `VITE_COGNITO_CLIENT_ID` | Cognito App Client ID (`USER_PASSWORD_AUTH` enabled) |
| `VITE_API_BASE_URL` | Deployed API Gateway base URL (e.g. `https://<id>.execute-api.us-east-1.amazonaws.com/prod`) |

### Backend Lambdas
| Variable | Lambda | Description |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | `analysis-worker` | GitHub token used by `github_scanner.py` (`Authorization: Bearer <token>`) |
| `BEDROCK_GUARDRAIL_ID` | `api` | Optional Amazon Bedrock Guardrail ID for `/chat` |
| `BEDROCK_GUARDRAIL_VERSION` | `api` | Optional Guardrail version (defaults to `DRAFT`) |

---

## API Endpoints

Implemented in [`infrastructure/lambda/api/index.py`](infrastructure/lambda/api/index.py):

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `POST` | `/repositories` | Register a GitHub repository (strips trailing `.git` suffix) |
| `GET` | `/repositories` | List registered repositories |
| `POST` | `/analyses` | Create an analysis record and enqueue job on SQS |
| `GET` | `/analyses` | List analyses |
| `GET` | `/analyses/{analysis_id}` | Get analysis status, health scores, metrics, hotspots, and recommendations |
| `GET` | `/analyses/{analysis_id}/findings` | Get detailed findings for a completed analysis |
| `POST` | `/webhooks/github` | Receive GitHub `ping` and `pull_request` webhook events (persisted to DynamoDB) |
| `GET` | `/webhooks/github` | List the 20 most recent PR webhook events |
| `POST` | `/ai-insights` | Generate 2 concise insights using Amazon Bedrock (`amazon.nova-lite-v1:0`) |
| `POST` | `/chat` | Guarded repository Q&A assistant using Amazon Bedrock (`amazon.nova-lite-v1:0`) |

---

## Analysis Workflow

1. **Register Repository**: User submits a GitHub URL; the frontend validates the URL and calls `POST /repositories`.
2. **Start Analysis**: Clicking **Analyze Now** calls `POST /analyses`, creating a `PENDING` record in DynamoDB and sending a message to SQS.
3. **Worker Execution**: `analysis-worker` consumes the SQS message, fetches repository metadata, commit history, and source files via `github_scanner.py`, and runs all 7 domain analyzers.
4. **Risk Scoring & ML Inference**: `risk_engine.py` and `ml/risk_predictor.py` compute category scores, overall `/100` score, hotspots, and risk level.
5. **Polling & Dashboard**: The frontend polls `GET /analyses/{id}` every 3 seconds until `COMPLETED` (silencing transient poll errors), fetches `GET /analyses/{id}/findings`, and requests Bedrock insights via `POST /ai-insights`.

---

## ML Architecture

Implemented in [`infrastructure/lambda/analysis-worker/ml/risk_predictor.py`](infrastructure/lambda/analysis-worker/ml/risk_predictor.py) and [`infrastructure/ml-training/`](infrastructure/ml-training/):

- **Model**: Pure-Python **multinomial logistic regression** (`v2` format in `risk_model.json`) trained on 16 repository features (`architecture_score`, `test_coverage_score`, `documentation_score`, `security_score`, `complexity_score`, `dependency_score`, `git_activity_score`, `test_to_source_ratio`, `contributor_concentration`, `days_since_last_commit`, `high_complexity_function_count`, `very_high_complexity_function_count`, `max_function_complexity`, `dependency_count`, `source_file_count`, `test_file_count`).
- **Classes**: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`.
- **Zero External Runtime Dependencies**: Uses only Python stdlib (`json`, `math`, `os`) inside AWS Lambda for fast cold starts.

---

## Security

- **Authentication**: Protected by Amazon Cognito (`USER_PASSWORD_AUTH`) with `rc_session` cookie (`SameSite=Lax`, `Secure` on HTTPS) and token refresh.
- **Static Secret & Vulnerability Scanning**: `security_analyzer.py` scans for hardcoded AWS keys, private keys, bearer tokens, API keys, passwords, `eval()`, `exec()`, `pickle.loads()`, `subprocess`, and `.innerHTML`.
- **AI Guardrails**: `/chat` enforces strict system-level topic boundaries (refusing universal/off-topic queries) and supports Amazon Bedrock Guardrails (`bedrock:ApplyGuardrail`).

---

## Testing

### ML Pipeline Tests (66 tests)
```bash
python -m pytest infrastructure/ml-training/tests
```

### Python Syntax Verification
```bash
python -m py_compile infrastructure/lambda/analysis-worker/security_analyzer.py infrastructure/lambda/api/index.py
```

### Infrastructure Type-Check & Frontend Checks
```bash
cd infrastructure && npx tsc --noEmit
cd frontend && npm run lint && npm run build
```
