# Edge Personalization Engine — Fastly Compute Demo

Dynamic edge content optimization using Fastly Compute geolocation headers and device detection at the POP. A contextual web personalization engine that compiles tailored HTML natively at the edge — zero origin, zero latency.
Webpage: https://cheaply-joint-goshawk.edgecompute.app/

---
Created by Fernando Cuervo

## Fastly Solution

Traditional personalization engines require origin round-trips: the browser sends a request, the CDN passes it through to an application server, the server queries a database for user profiles, builds personalized HTML, and returns it. Every hop adds latency.

This demo eliminates all of that. Fastly Compute services execute WebAssembly at the POP closest to the user. The Compute service reads **geolocation headers** (`client.geo`) and runs **device detection** (`Device.lookup()`) — both resolved instantly by Fastly's edge infrastructure — then compiles a fully personalized HTML page on the spot. No origin. No database. No cold starts.

**What you get:**
- Localized greetings (language + flag) based on country code
- Region-aware content recommendations (NA → tech, EU → privacy, APAC → mobile)
- Device-adaptive layouts (mobile → single column, tablet → 2-col, desktop → 3-col grid)
- A live **Edge Inspection Dashboard** showing every raw header value Fastly intercepted

## Architecture Flow

```
┌──────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Client  │────▶│  Fastly POP  │────▶│  Geo Lookup  │────▶│ Device Detect│
│ (Browser)│     │  (nearest)   │     │ client.geo.* │     │Device.lookup()│
└──────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                                                                   │
                                                                   ▼
┌──────────┐     ┌──────────────┐     ┌──────────────────────────────────┐
│  Client  │◀────│   Response   │◀────│  Compute Service compiles HTML   │
│ (Render) │     │  (< 1ms)     │     │  Personalized content + layout   │
└──────────┘     └──────────────┘     └──────────────────────────────────┘

                    Zero origin servers involved.
```

**Key flow steps:**
1. Client request hits the nearest Fastly POP
2. Fastly resolves geolocation from the client IP (city, country, continent, coordinates, ISP, connection type)
3. Fastly runs device detection on the `User-Agent` header (hardware type, brand, model, capabilities)
4. The Compute service builds a personalization profile from both data sources
5. HTML is compiled at the edge with region-specific content, localized greetings, and device-adaptive layout
6. Response ships back to the client — sub-millisecond edge processing, no origin round-trip

## Problem Statement

Personalization is table stakes for modern web experiences, but traditional architectures make it expensive and slow:

- **Latency**: Every personalization decision requires an origin round-trip (50–200ms+), often with database queries on top
- **Complexity**: Client-side personalization (JavaScript A/B testing, lazy-loaded content) causes layout shifts, flickers, and poor Core Web Vitals
- **Cost**: Running personalization servers 24/7 at scale is expensive — especially for content that could be computed statically per-visitor
- **Privacy**: Shipping raw user data to centralized servers for processing raises GDPR/CCPA compliance overhead

**Edge-based personalization** solves all four: decisions happen at the POP in sub-millisecond time, HTML arrives fully formed (no client-side flicker), the Compute service runs only on request (no idle servers), and user data never leaves the edge.

## Local Development & Deployment

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Fastly CLI](https://www.fastly.com/documentation/reference/cli/) v10+

### Local Development (Viceroy — $0 cost)

The project includes simulated geolocation and device detection data in `fastly.toml` so you can test all personalization scenarios locally without a Fastly account:

```bash
# Install dependencies
npm install

# Build the WASM binary
npm run build

# Start local Viceroy server (port 7676)
npm start
```

Open [http://127.0.0.1:7676](http://127.0.0.1:7676) in your browser. You'll see the US/desktop persona by default (Viceroy uses `127.0.0.1` as the client IP).

**Simulated personas configured in `fastly.toml`:**

| Client IP       | Country | City          | Continent |
|-----------------|---------|---------------|-----------|
| `127.0.0.1`     | US      | San Francisco | NA        |
| `203.0.113.1`   | GB      | London        | EU        |
| `198.51.100.1`  | JP      | Tokyo         | AS        |
| `192.0.2.1`     | DE      | Berlin        | EU        |

| User-Agent contains | Device   | Brand  | Model  |
|---------------------|----------|--------|--------|
| `Chrome` + `Linux`  | Desktop  | Google | Chrome |
| `iPhone`            | Mobile   | Apple  | iPhone |
| `iPad`              | Tablet   | Apple  | iPad   |

### Production Deployment

```bash
# First-time deploy (creates the Fastly service)
fastly compute publish

# Subsequent deploys
fastly compute publish
```

The CLI will prompt you for a domain. Once deployed, geolocation and device detection are resolved from real Fastly infrastructure — no simulation needed.

## Validation Smoke Tests

Run these after starting the local server (`npm start`):

```bash
# 1. Health check
curl -s http://127.0.0.1:7676/_edge/healthcheck
# Expected: "ok"

# 2. Default landing page (US / desktop)
curl -s http://127.0.0.1:7676/ | head -5
# Expected: HTML with "Welcome" greeting and US personalization

# 3. Mobile persona (iPhone User-Agent)
curl -s -H "User-Agent: Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" \
  http://127.0.0.1:7676/ | grep "grid-template-columns"
# Expected: "grid-template-columns: 1fr" (single column layout)

# 4. Tablet persona (iPad User-Agent)
curl -s -H "User-Agent: Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" \
  http://127.0.0.1:7676/ | grep "grid-template-columns"
# Expected: "grid-template-columns: 1fr 1fr" (two column layout)

# 5. JSON profile endpoint
curl -s http://127.0.0.1:7676/api/profile | python3 -m json.tool
# Expected: JSON with geo.country_code="US", device info, meta

# 6. 404 for unknown routes
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:7676/nonexistent
# Expected: 404
```

## Teardown

To remove the deployed Fastly service:

```bash
# Find your service ID
fastly service list

# Delete the service (requires confirmation)
fastly service delete --service-id YOUR_SERVICE_ID

# Clean local build artifacts
rm -rf bin/ node_modules/
```

---

Built with [Fastly Compute](https://www.fastly.com/products/compute) — serverless WebAssembly at the edge.
