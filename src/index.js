/// <reference types="@fastly/js-compute" />
import { Device } from "fastly:device";

addEventListener("fetch", (event) => event.respondWith(handleRequest(event)));

async function handleRequest(event) {
  const url = new URL(event.request.url);
  const path = url.pathname;

  if (path === "/_edge/healthcheck") {
    return new Response("ok", {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  if (path === "/api/profile") {
    const profile = buildProfile(event);
    return new Response(JSON.stringify(profile, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
        "X-Edge-Personalization": "true",
      },
    });
  }

  if (path === "/") {
    const profile = buildProfile(event);
    return new Response(renderPage(profile), {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Edge-Personalization": "true",
      },
    });
  }

  return new Response("Not Found\n", {
    status: 404,
    headers: { "Content-Type": "text/plain" },
  });
}

// ---------------------------------------------------------------------------
// Profile builder — combines Fastly Compute geolocation headers + device
// detection into a single personalization context object
// ---------------------------------------------------------------------------

function buildProfile(event) {
  const geo = event.client.geo;
  const userAgent = event.request.headers.get("user-agent") || "";
  const device = Device.lookup(userAgent);

  const hasDeviceData = device && device.hardwareType && device.hardwareType !== "Unknown";
  const uaFallback = hasDeviceData ? null : parseUserAgent(userAgent);

  return {
    geo: {
      city: geo?.city || "Unknown",
      country_code: geo?.country_code || "XX",
      country_name: geo?.country_name || "Unknown",
      continent: geo?.continent || "XX",
      region: geo?.region || "Unknown",
      latitude: geo?.latitude ?? null,
      longitude: geo?.longitude ?? null,
      postal_code: geo?.postal_code || "N/A",
      utc_offset: geo?.utc_offset ?? null,
      as_name: geo?.as_name || "Unknown",
      as_number: geo?.as_number ?? null,
      conn_speed: geo?.conn_speed || "Unknown",
      conn_type: geo?.conn_type || "Unknown",
    },
    device: hasDeviceData
      ? {
          type: device.hardwareType,
          brand: device.brand || "Unknown",
          model: device.model || "Unknown",
          is_mobile: device.isMobile ?? false,
          is_desktop: device.isDesktop ?? false,
          is_tablet: device.isTablet ?? false,
          is_touchscreen: device.isTouchscreen ?? false,
          is_bot: device.isBot ?? false,
        }
      : uaFallback,
    meta: {
      client_ip: event.client.address,
      user_agent: userAgent,
      request_id: event.client.requestId,
    },
  };
}

// ---------------------------------------------------------------------------
// User-Agent fallback — used when Device.lookup() returns no data (e.g. local
// Viceroy). In production, Fastly's device detection provides this natively.
// ---------------------------------------------------------------------------

function parseUserAgent(ua) {
  const lower = ua.toLowerCase();

  if (/ipad/.test(lower)) {
    return { type: "tablet", brand: "Apple", model: "iPad", is_mobile: false, is_desktop: false, is_tablet: true, is_touchscreen: true, is_bot: false };
  }
  if (/iphone/.test(lower)) {
    return { type: "smartphone", brand: "Apple", model: "iPhone", is_mobile: true, is_desktop: false, is_tablet: false, is_touchscreen: true, is_bot: false };
  }
  if (/android.*mobile/.test(lower)) {
    return { type: "smartphone", brand: "Android", model: "Phone", is_mobile: true, is_desktop: false, is_tablet: false, is_touchscreen: true, is_bot: false };
  }
  if (/android/.test(lower)) {
    return { type: "tablet", brand: "Android", model: "Tablet", is_mobile: false, is_desktop: false, is_tablet: true, is_touchscreen: true, is_bot: false };
  }
  if (/bot|crawl|spider|slurp|googlebot/i.test(lower)) {
    return { type: "bot", brand: "N/A", model: "Crawler", is_mobile: false, is_desktop: false, is_tablet: false, is_touchscreen: false, is_bot: true };
  }
  return { type: "desktop", brand: "Unknown", model: "Desktop", is_mobile: false, is_desktop: true, is_tablet: false, is_touchscreen: false, is_bot: false };
}

// ---------------------------------------------------------------------------
// Localized greeting — contextual web personalization via geo headers
// ---------------------------------------------------------------------------

function getLocalizedGreeting(countryCode) {
  const greetings = {
    US: { text: "Welcome", flag: "\u{1F1FA}\u{1F1F8}", lang: "English" },
    GB: { text: "Welcome", flag: "\u{1F1EC}\u{1F1E7}", lang: "English" },
    JP: { text: "こんにちは", flag: "\u{1F1EF}\u{1F1F5}", lang: "日本語" },
    DE: { text: "Willkommen", flag: "\u{1F1E9}\u{1F1EA}", lang: "Deutsch" },
    FR: { text: "Bienvenue", flag: "\u{1F1EB}\u{1F1F7}", lang: "Français" },
    ES: { text: "Bienvenido", flag: "\u{1F1EA}\u{1F1F8}", lang: "Español" },
    BR: { text: "Bem-vindo", flag: "\u{1F1E7}\u{1F1F7}", lang: "Português" },
    IN: { text: "नमस्ते", flag: "\u{1F1EE}\u{1F1F3}", lang: "Hindi" },
    AU: { text: "G'day", flag: "\u{1F1E6}\u{1F1FA}", lang: "English" },
    KR: { text: "안녕하세요", flag: "\u{1F1F0}\u{1F1F7}", lang: "Korean" },
  };
  return greetings[countryCode] || { text: "Hello", flag: "\u{1F30D}", lang: "Default" };
}

// ---------------------------------------------------------------------------
// Content recommendations — dynamic edge content optimization by continent
// ---------------------------------------------------------------------------

function getContentRecommendations(continent) {
  const recommendations = {
    NA: {
      theme: "Tech & Innovation",
      cards: [
        { title: "Edge Computing Guide", desc: "How sub-millisecond latency transforms real-time APIs and WebSocket connections across North American POPs.", icon: "⚡" },
        { title: "Compute@Edge Performance", desc: "Benchmarking WASM execution at Fastly POPs vs traditional CDN edge workers.", icon: "\u{1F680}" },
        { title: "API Gateway Patterns", desc: "Route, transform, and authorize API traffic at the edge before it touches your origin.", icon: "\u{1F50C}" },
      ],
    },
    EU: {
      theme: "Privacy & Compliance",
      cards: [
        { title: "GDPR at the Edge", desc: "Strip PII, enforce consent headers, and geo-fence data without origin round-trips.", icon: "\u{1F6E1}️" },
        { title: "Data Sovereignty", desc: "Keep request processing within EU POPs using Fastly's geolocation-aware routing.", icon: "\u{1F3DB}️" },
        { title: "Privacy-First Analytics", desc: "Aggregate visitor signals at the edge — no cookies, no client-side tracking scripts.", icon: "\u{1F4CA}" },
      ],
    },
    AS: {
      theme: "Mobile-First Optimization",
      cards: [
        { title: "Mobile Edge Delivery", desc: "Optimize payloads for mobile networks across APAC — adaptive image sizing, Brotli compression at the POP.", icon: "\u{1F4F1}" },
        { title: "Low-Latency Streaming", desc: "HLS/DASH manifest manipulation at the edge for Asia-Pacific audiences.", icon: "\u{1F3AC}" },
        { title: "Progressive Web Apps", desc: "Service worker pre-caching strategies powered by Fastly Compute edge logic.", icon: "\u{1F310}" },
      ],
    },
  };
  return recommendations[continent] || {
    theme: "Global Edge Network",
    cards: [
      { title: "Edge Compute Overview", desc: "Run custom logic at 90+ Fastly POPs worldwide with zero cold starts.", icon: "\u{1F30D}" },
      { title: "Instant Purge", desc: "Invalidate cached content globally in ~150ms with Fastly's purge API.", icon: "\u{1F9F9}" },
      { title: "Origin Shield", desc: "Reduce origin load by collapsing requests through a shield POP.", icon: "\u{1F6E1}️" },
    ],
  };
}

// ---------------------------------------------------------------------------
// HTML escape — prevents XSS from geo/device/UA strings
// ---------------------------------------------------------------------------

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ---------------------------------------------------------------------------
// Page renderer — compiles the entire landing page at the edge
// ---------------------------------------------------------------------------

function renderPage(profile) {
  const greeting = getLocalizedGreeting(profile.geo.country_code);
  const recs = getContentRecommendations(profile.geo.continent);
  const deviceType = profile.device.is_mobile ? "mobile" : profile.device.is_tablet ? "tablet" : "desktop";

  const gridCols = { mobile: "1fr", tablet: "1fr 1fr", desktop: "1fr 1fr 1fr" };
  const columns = gridCols[deviceType];

  const contentCards = recs.cards
    .map(
      (c) => `
    <div class="card content-card">
      <div class="card-icon">${c.icon}</div>
      <h4>${escapeHTML(c.title)}</h4>
      <p>${escapeHTML(c.desc)}</p>
    </div>`
    )
    .join("");

  const lat = profile.geo.latitude !== null ? profile.geo.latitude.toFixed(4) : "N/A";
  const lng = profile.geo.longitude !== null ? profile.geo.longitude.toFixed(4) : "N/A";

  return `<!DOCTYPE html>
<html lang="en" data-device="${escapeHTML(deviceType)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Edge Personalization Engine — Fastly Compute Demo</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: #0f0f13;
    color: #e2e2e8;
    min-height: 100vh;
    line-height: 1.6;
  }

  /* --- Header --- */
  header {
    text-align: center;
    padding: 3rem 1.5rem 2.5rem;
    background: linear-gradient(170deg, #1a1a24 0%, #0f0f13 100%);
    border-bottom: 1px solid #2a2a36;
  }
  .logo-badge {
    display: inline-block;
    font-size: .7rem;
    font-weight: 700;
    letter-spacing: .12em;
    text-transform: uppercase;
    color: #ff282d;
    border: 1px solid #ff282d;
    border-radius: 4px;
    padding: .25rem .7rem;
    margin-bottom: 1rem;
  }
  header h1 {
    font-size: 2rem;
    font-weight: 800;
    background: linear-gradient(135deg, #ff282d 0%, #ff6b6b 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: .5rem;
  }
  header .subtitle {
    color: #9090a0;
    font-size: .95rem;
    max-width: 640px;
    margin: 0 auto;
  }

  /* --- Greeting Banner --- */
  .greeting {
    text-align: center;
    padding: 2rem 1.5rem;
    background: #12121a;
  }
  .greeting .flag { font-size: 2.5rem; margin-bottom: .5rem; }
  .greeting h2 { font-size: 1.6rem; color: #fff; margin-bottom: .25rem; }
  .greeting .location {
    font-size: .85rem;
    color: #8888a0;
  }
  .greeting .location strong { color: #ff6b6b; }

  /* --- Main container --- */
  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 2rem 1.5rem 3rem;
  }

  /* --- Section headers --- */
  .section-label {
    font-size: .75rem;
    font-weight: 700;
    letter-spacing: .1em;
    text-transform: uppercase;
    color: #ff282d;
    margin-bottom: .75rem;
  }
  .section-title {
    font-size: 1.2rem;
    color: #c0c0d0;
    margin-bottom: 1.25rem;
  }

  /* --- Content cards grid --- */
  .content-grid {
    display: grid;
    grid-template-columns: ${columns};
    gap: 1rem;
    margin-bottom: 3rem;
  }

  /* --- Cards --- */
  .card {
    background: #16161e;
    border: 1px solid #2a2a36;
    border-radius: 12px;
    padding: 1.25rem;
    transition: border-color .15s, transform .15s;
  }
  .card:hover { border-color: #ff282d; transform: translateY(-2px); }
  .content-card .card-icon { font-size: 1.5rem; margin-bottom: .6rem; }
  .content-card h4 { font-size: .95rem; color: #fff; margin-bottom: .4rem; }
  .content-card p { font-size: .8rem; color: #8888a0; line-height: 1.55; }

  /* --- Edge Inspection Dashboard --- */
  .dashboard {
    background: #111119;
    border: 1px solid #2a2a36;
    border-radius: 14px;
    padding: 2rem;
    margin-bottom: 2rem;
  }
  .dashboard-header {
    display: flex;
    align-items: center;
    gap: .75rem;
    margin-bottom: 1.5rem;
  }
  .dashboard-header .pulse {
    width: 10px; height: 10px;
    background: #ff282d;
    border-radius: 50%;
    animation: pulse 2s ease-in-out infinite;
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(255,40,45,.4); }
    50% { opacity: .7; box-shadow: 0 0 0 6px rgba(255,40,45,0); }
  }
  .dashboard-header h3 {
    font-size: 1rem;
    color: #fff;
    font-weight: 700;
  }
  .dashboard-header .badge {
    font-size: .6rem;
    font-weight: 700;
    letter-spacing: .08em;
    text-transform: uppercase;
    background: #1b2e1b;
    color: #4ade80;
    padding: .2rem .6rem;
    border-radius: 20px;
    margin-left: auto;
  }

  /* --- Inspection panels --- */
  .inspect-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }
  @media (max-width: 600px) {
    .inspect-grid { grid-template-columns: 1fr; }
  }
  .inspect-panel {
    background: #16161e;
    border: 1px solid #22222e;
    border-radius: 10px;
    padding: 1.1rem;
  }
  .inspect-panel h4 {
    font-size: .75rem;
    font-weight: 700;
    letter-spacing: .08em;
    text-transform: uppercase;
    color: #ff6b6b;
    margin-bottom: .8rem;
    display: flex;
    align-items: center;
    gap: .4rem;
  }
  .inspect-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: .3rem 0;
    border-bottom: 1px solid #1e1e28;
    font-size: .8rem;
  }
  .inspect-row:last-child { border-bottom: none; }
  .inspect-key {
    color: #7070a0;
    font-family: "SF Mono", "Fira Code", "Consolas", monospace;
    font-size: .75rem;
  }
  .inspect-val {
    color: #e2e2e8;
    font-family: "SF Mono", "Fira Code", "Consolas", monospace;
    font-size: .75rem;
    text-align: right;
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bool-true { color: #4ade80; }
  .bool-false { color: #666; }

  /* --- Flow diagram --- */
  .flow {
    display: flex;
    align-items: center;
    gap: .4rem;
    justify-content: center;
    flex-wrap: wrap;
    margin-bottom: 1rem;
    padding: 1rem;
    background: #16161e;
    border-radius: 10px;
    border: 1px solid #22222e;
  }
  .flow-step {
    background: #1e1e2a;
    border: 1px solid #2a2a36;
    border-radius: 6px;
    padding: .4rem .7rem;
    font-size: .7rem;
    color: #c0c0d0;
    font-family: "SF Mono", "Fira Code", "Consolas", monospace;
    white-space: nowrap;
  }
  .flow-step.active {
    border-color: #ff282d;
    color: #ff6b6b;
    background: #1e1418;
  }
  .flow-arrow { color: #4ade80; font-size: .9rem; }
  .flow-label {
    width: 100%;
    text-align: center;
    font-size: .7rem;
    color: #555;
    margin-top: .3rem;
  }

  /* --- Zero-origin badge --- */
  .zero-origin {
    text-align: center;
    padding: .8rem;
    background: linear-gradient(135deg, #1b1420 0%, #14141e 100%);
    border: 1px solid #2a2236;
    border-radius: 8px;
    font-size: .75rem;
    color: #b090c0;
  }
  .zero-origin strong { color: #ff6b6b; }

  /* --- Footer --- */
  footer {
    text-align: center;
    padding: 2rem 1rem;
    font-size: .75rem;
    color: #444;
    border-top: 1px solid #1e1e28;
  }
  footer a { color: #ff6b6b; text-decoration: none; }
  footer code {
    background: #1a1a24;
    padding: .15rem .4rem;
    border-radius: 4px;
    font-size: .7rem;
    color: #666;
  }
</style>
</head>
<body>

<header>
  <div class="logo-badge">Fastly Compute</div>
  <h1>Edge Personalization Engine</h1>
  <p class="subtitle">
    Dynamic edge content optimization — this page was compiled at a Fastly POP using
    geolocation headers and device detection. Zero origin. Zero latency.
  </p>
</header>

<div class="greeting">
  <div class="flag">${greeting.flag}</div>
  <h2>${escapeHTML(greeting.text)}</h2>
  <p class="location">
    Personalized for <strong>${escapeHTML(profile.geo.city)}, ${escapeHTML(profile.geo.country_name)}</strong>
    &middot; ${escapeHTML(greeting.lang)} &middot; UTC${profile.geo.utc_offset !== null ? escapeHTML((profile.geo.utc_offset >= 0 ? "+" : "") + profile.geo.utc_offset) : "?"}
  </p>
</div>

<main>

  <!-- Content Recommendations -->
  <p class="section-label">${escapeHTML(recs.theme)}</p>
  <p class="section-title">Content tailored to your region via Fastly Compute geolocation</p>
  <div class="content-grid">
    ${contentCards}
  </div>

  <!-- Edge Inspection Dashboard -->
  <div class="dashboard">
    <div class="dashboard-header">
      <div class="pulse"></div>
      <h3>Edge Inspection Dashboard</h3>
      <span class="badge">Live</span>
    </div>

    <div class="inspect-grid">
      <div class="inspect-panel">
        <h4>\u{1F30D} Geolocation Headers</h4>
        <div class="inspect-row"><span class="inspect-key">country_code</span><span class="inspect-val">${escapeHTML(profile.geo.country_code)}</span></div>
        <div class="inspect-row"><span class="inspect-key">country_name</span><span class="inspect-val">${escapeHTML(profile.geo.country_name)}</span></div>
        <div class="inspect-row"><span class="inspect-key">city</span><span class="inspect-val">${escapeHTML(profile.geo.city)}</span></div>
        <div class="inspect-row"><span class="inspect-key">region</span><span class="inspect-val">${escapeHTML(profile.geo.region)}</span></div>
        <div class="inspect-row"><span class="inspect-key">continent</span><span class="inspect-val">${escapeHTML(profile.geo.continent)}</span></div>
        <div class="inspect-row"><span class="inspect-key">latitude</span><span class="inspect-val">${escapeHTML(lat)}</span></div>
        <div class="inspect-row"><span class="inspect-key">longitude</span><span class="inspect-val">${escapeHTML(lng)}</span></div>
        <div class="inspect-row"><span class="inspect-key">postal_code</span><span class="inspect-val">${escapeHTML(profile.geo.postal_code)}</span></div>
        <div class="inspect-row"><span class="inspect-key">utc_offset</span><span class="inspect-val">${profile.geo.utc_offset !== null ? escapeHTML(String(profile.geo.utc_offset)) : "N/A"}</span></div>
        <div class="inspect-row"><span class="inspect-key">as_name</span><span class="inspect-val">${escapeHTML(profile.geo.as_name)}</span></div>
        <div class="inspect-row"><span class="inspect-key">conn_speed</span><span class="inspect-val">${escapeHTML(profile.geo.conn_speed)}</span></div>
        <div class="inspect-row"><span class="inspect-key">conn_type</span><span class="inspect-val">${escapeHTML(profile.geo.conn_type)}</span></div>
      </div>

      <div class="inspect-panel">
        <h4>\u{1F4F1} Device Detection</h4>
        <div class="inspect-row"><span class="inspect-key">hardware_type</span><span class="inspect-val">${escapeHTML(profile.device.type)}</span></div>
        <div class="inspect-row"><span class="inspect-key">brand</span><span class="inspect-val">${escapeHTML(profile.device.brand)}</span></div>
        <div class="inspect-row"><span class="inspect-key">model</span><span class="inspect-val">${escapeHTML(profile.device.model)}</span></div>
        <div class="inspect-row"><span class="inspect-key">is_mobile</span><span class="inspect-val ${profile.device.is_mobile ? "bool-true" : "bool-false"}">${profile.device.is_mobile}</span></div>
        <div class="inspect-row"><span class="inspect-key">is_desktop</span><span class="inspect-val ${profile.device.is_desktop ? "bool-true" : "bool-false"}">${profile.device.is_desktop}</span></div>
        <div class="inspect-row"><span class="inspect-key">is_tablet</span><span class="inspect-val ${profile.device.is_tablet ? "bool-true" : "bool-false"}">${profile.device.is_tablet}</span></div>
        <div class="inspect-row"><span class="inspect-key">is_touchscreen</span><span class="inspect-val ${profile.device.is_touchscreen ? "bool-true" : "bool-false"}">${profile.device.is_touchscreen}</span></div>
        <div class="inspect-row"><span class="inspect-key">is_bot</span><span class="inspect-val ${profile.device.is_bot ? "bool-true" : "bool-false"}">${profile.device.is_bot}</span></div>
        <div class="inspect-row" style="margin-top:.5rem;border-top:1px solid #2a2a36;padding-top:.5rem">
          <span class="inspect-key">client_ip</span><span class="inspect-val">${escapeHTML(profile.meta.client_ip)}</span>
        </div>
        <div class="inspect-row"><span class="inspect-key">layout_mode</span><span class="inspect-val" style="color:#ff6b6b">${escapeHTML(deviceType)}</span></div>
      </div>
    </div>

    <!-- Micro-flow diagram -->
    <div class="flow">
      <span class="flow-step">Client Request</span>
      <span class="flow-arrow">→</span>
      <span class="flow-step active">Fastly POP</span>
      <span class="flow-arrow">→</span>
      <span class="flow-step">Geo Lookup</span>
      <span class="flow-arrow">→</span>
      <span class="flow-step">Device Detect</span>
      <span class="flow-arrow">→</span>
      <span class="flow-step active">HTML Compiled</span>
      <span class="flow-arrow">→</span>
      <span class="flow-step">Response</span>
      <p class="flow-label">Entire request lifecycle executes at the edge — no origin server involved</p>
    </div>

    <div class="zero-origin">
      This HTML was <strong>compiled natively at the Fastly edge</strong> using Compute services.
      Geolocation and device data were resolved at the POP in sub-millisecond time —
      <strong>zero origin latency</strong>, zero round-trips, zero cold starts.
    </div>
  </div>

</main>

<footer>
  Powered by <a href="https://www.fastly.com/products/compute" target="_blank" rel="noopener">Fastly Compute</a>
  &middot; Request <code>${escapeHTML(profile.meta.request_id)}</code>
</footer>

</body>
</html>`;
}
