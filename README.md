# Thinrule Free

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-thinrule-thinrule-c3a5c127/badge.svg)](https://www.tensorblock.co/mcp/servers/github-thinrule-thinrule-c3a5c127)

**Inspect your running web app on a visual 2D map, drop DOM-anchored pins, edit copy inline, run 4 deterministic layout/text checks, and hand off tasks to Claude Code, Cursor, or Codex over local MCP.**

- **MIT Licensed** - 100% local, zero runtime dependencies, zero telemetry, zero account required.
- **Try live online first** - explore the interactive Thinrule demo board right in your browser at **[app.thinrule.com/demo](https://app.thinrule.com/demo)** (no install needed).
- **No screen cap** - map and inspect every route of your local Vite, Next.js, Astro, Remix, or static app.
- **Same data format as Pro** - every pin, thread, DOM anchor, screenshot, and config file you create in Free carries over untouched if you ever upgrade to Thinrule Pro.

---

## Quick Start (Zero Config)

Run directly with Node 20+:

```bash
npx thinrule
```

If there is no `thinrule.config.json` in your current directory yet, Thinrule opens its built-in interactive demo immediately (and detects running local dev servers on common ports).

To connect your own running app:

```bash
npx thinrule init --url http://127.0.0.1:5173
npx thinrule
```

### Other CLI Commands

```bash
npx thinrule demo                     # Launch built-in interactive demo board
npx thinrule doctor --url <url>       # Check CSP, X-Frame-Options, HMR, and proxy fit
npx thinrule inspect --url <url>      # Lightweight standalone click-to-DOM inspector
npx thinrule remove                   # Remove Thinrule config and local hooks cleanly
```

---

## What Is Included in Thinrule Free (MIT)

- **External DOM Reverse Proxy** - opens your running local app without modifying your bundle, preserving auth cookies and HMR.
- **Visual 2D Product Screen Map** - pan/zoom canvas with live visual previews (capped to a healthy viewport pool so large apps never overload your dev server) and instant search.
- **Spatial DOM Pins & Box Regions** - drop point or region pins with CSS selector, React component name, route, and viewport width.
- **1 Manual Screenshot per Pin** - paste (`Cmd+V`) or attach a screenshot to any root pin; stored locally and surfaced in MCP `board_get_thread`.
- **Live Inline Copy Edit (`E`)** - click any heading, label, or button on the live screen, rewrite copy visually, and send the structured before/after diff to your agent.
- **Responsive Viewports & 5 Resize Handles** - Desktop Auto-Fill, Tablet (`768px`), Mobile (`390px`), drag handles, and live route auto-sync.
- **3-Tool Task-Scoped MCP + Copy Prompt** - `board_list_threads`, `board_get_thread`, and `board_reply_thread` with optimistic concurrency and idempotency keys, plus structured `Copy prompt` fallback.
- **Unlimited Sequential Reviews** - finish a review, click **Start next review**, and start fresh without losing previous files on disk.
- **4 Live Deterministic Checks (Zero-LLM)** - `G01` horizontal overflow, `G02` clipped/overlapped controls, `T01` heading orphan/widow, and `T04` wrapped button/tab/nav on the open screen.
- **Workspace Themes & 10 UI Languages** - **Thinrule Minimalistic Light**, **Minimalistic Dark**, and **Thinrule Glass Light**, plus EN, RU, DE, ES, FR, PT, IT, JA, KO, and ZH interface switching.

---

## How Thinrule Compares (Agentation & React Grab)

| Capability | Thinrule Free (MIT) | Thinrule Pro ($58 one-time) | Agentation | React Grab |
| --- | --- | --- | --- | --- |
| Integration model | Zero-bundle external reverse proxy (any web framework) | Zero-bundle external reverse proxy + Storybook | React component / browser overlay | DevTools / React snippet grabber |
| Multi-screen 2D canvas | Unlimited routes on one pan/zoom map | + Automated 2x Retina map thumbnails | Single open page | Single open page |
| Inline copy editing (`E`) | Live click-to-edit text with structured diff | + Component/product scope + taste rules | Annotation notes only | Copy element context only |
| Deterministic 0-LLM checks | 4 rules (`G01`, `G02`, `T01`, `T04`) | All 33 rules (Geometry, Type, Craft, WCAG) | None | None |
| Agent handoff | Local 3-tool MCP (`com.thinrule/thinrule`) + Copy prompt | 18-tool MCP + Git Taste Memory (`thinrule.rules.md`) | Clipboard / prompt export | Clipboard / prompt paste |
| Visual verification | Live responsive viewports + manual pin shot | Before/After swipe, A/B compare, Design vs Dev Parity | Manual reload | Manual reload |

*Use **React Grab** when you only want a quick React source path on clipboard. Use **Agentation** for lightweight single-page React annotations. Use **Thinrule** when you review a real multi-screen product, edit copy directly on the live UI, catch layout/typography regressions with zero tokens, and keep coding agents aligned across sessions.*

---

## Free vs Thinrule Pro

**Free remembers the task. Pro remembers the product.**

| Area | Thinrule Free (MIT · npm) | Thinrule Pro ($58 one-time · 1 dev) |
| --- | --- | --- |
| Live local app & visual 2D map | Unlimited screens (live iframe pool) | + Automated 2x Retina thumbnails & Storybook map |
| Pins & visual evidence | Unlimited pins + 1 manual shot per root pin | + Auto 2x Retina pin capture, multi-shots & reply proof |
| Visual verification | Live app inspection | + Before / After swipe curtain, A/B variants & Design vs Dev Parity |
| Automated checks | 4 rules (`G01`, `G02`, `T01`, `T04`) on current screen | All 33 rules (Geometry, Logic, EN/RU Type, Micro-Craft, WCAG) + multi-screen regression verify |
| Agent integration | 3 task-scoped MCP tools + Copy prompt | All 18 product-wide MCP tools + Fault Log + Changes ledger with Git SHA revert |
| Product memory | Current active review (unlimited sequential) | Brain & Git Taste Memory (`thinrule.rules.md`) across sessions and agents |
| Themes & craft | Minimalistic Light/Dark + Thinrule Glass Light | + Glass Dark, 8 hardware skins, 6+1 EN/RU font packs & 48 kHz mechanical audio |

Need multi-seat access? **Thinrule Team** ($199 one-time, 5 seats, Polar VAT invoice, 1 year of updates, perpetual offline fallback, manual renewal with zero auto-billing).

Try the live interactive workspace in your browser at **[app.thinrule.com/demo](https://app.thinrule.com/demo)** or compare all 26 capabilities at **[thinrule.com/#feature-map](https://thinrule.com/#feature-map)**.

---

## Privacy & License

- **Zero Telemetry:** Thinrule Free makes zero outbound analytics or phone-home requests.
- **License:** MIT (see `LICENSE`).
