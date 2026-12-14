# Paweł Jankowicz · Developer Portfolio

Personal portfolio focused on **cybersecurity, data engineering and backend development**.

🌐 **Website:** https://pawel123j.github.io  
🧑‍💻 **GitHub:** https://github.com/Pawel123j  
📄 **GitHub profile README:** [Pawel123j/Pawel123j](https://github.com/Pawel123j/Pawel123j) (draft kept in [GITHUB_PROFILE_README.md](GITHUB_PROFILE_README.md))

## Selected public projects

| Project | Skills demonstrated | Evidence |
| --- | --- | --- |
| [Aegis SOC Command Center](https://github.com/Pawel123j/Aegis-SOC-Command-Center) | Local mini-SIEM/SOAR: FastAPI, PostgreSQL, ClickHouse, Celery, React; log → alert mapped to MITRE ATT&CK → incident, demo script checks duplicates | ["Start here" walkthrough and dashboard screenshots](https://github.com/Pawel123j/Aegis-SOC-Command-Center#start-here) |
| [SOC Home Lab](https://github.com/Pawel123j/SOC-Home-Lab-Wazuh-AD-) | Wazuh and Sigma rules mapped to MITRE ATT&CK, checked in CI on a real Wazuh 4.7.5 manager with synthetic events; AD lab as code (Vagrant, Ansible) | [Documentation](https://github.com/Pawel123j/SOC-Home-Lab-Wazuh-AD-/tree/main/docs) |
| [ScamShield Senior](https://github.com/Pawel123j/scamshield) | Local, explainable scam-signal rules for seniors (Next.js); no external API, no detection guarantee | [Screenshots](https://github.com/Pawel123j/scamshield/tree/main/public/screenshots) |
| [TransactPulse](https://github.com/Pawel123j/TransactPulse) | Synthetic transactions through Kafka, Spark Structured Streaming, Delta Lake, DuckDB and Streamlit; end-to-end test in CI | [Engineering case study](https://github.com/Pawel123j/TransactPulse/blob/main/docs/CASE_STUDY.md) |
| [ShopFlow](https://github.com/Pawel123j/E-commerce-fullstack) | React, Express, Prisma: sign-up, catalog, cart, coupon, checkout with stock reservation and idempotency key, order history; simulated payment | [Screenshots](https://github.com/Pawel123j/E-commerce-fullstack/tree/main/docs/screenshots) |
| [BookingFlow Studio](https://github.com/Pawel123j/booking-browser) | Browser-only booking: time zones, reschedule, cancel, wait list, two-tab conflict guard (Web Locks) | [Screenshots](https://github.com/Pawel123j/booking-browser/tree/main/docs/screenshots) |
| [Elegant Snake](https://github.com/Pawel123j/SNAKE) | C#, Avalonia, xUnit tests in CI on Linux and Windows | [Gameplay screenshots](https://github.com/Pawel123j/SNAKE/tree/main/docs/screenshots) |

The website's **Projects** section shows these seven as the first cards, in this order, each with a **Code** and an **Evidence** link to the URLs above. Card texts were last checked against each repository's `main` on 2026-12-14. This table is the source of truth: `tests/site.test.js` reads it and fails if a card or link on the site differs.

**Demo status:** These links point to code, documentation and evidence, not necessarily live deployments. Each repository documents its scope and limitations. Check its Actions tab for the latest CI status.

## This website repository

- `index.html` — portfolio website (HTML, CSS, JavaScript). `portfolio.html` is a byte-identical copy; keep both in sync.
- `tests/site.test.js` — offline contract tests (see below); `package.json` / `package-lock.json` only pin the test tooling.
- `pawel.png`, `pawelai.png` — site images.
- `img/projects/*.webp` — card screenshots (720×360), cropped from the screenshots each project keeps in its own repository (2026-12-14). SOC Home Lab has no card screenshot: its `docs/screenshots/wazuh` folder is empty until real Wazuh dashboard captures exist, so the card keeps its icon.
- No CV file is published. The hero button **Request CV** links to the contact section (`#contact`).
- `GITHUB_PROFILE_README.md` — draft of the profile introduction. The published profile README lives in the separate public repository [Pawel123j/Pawel123j](https://github.com/Pawel123j/Pawel123j).

**Share preview:** the title and description shown when the link is shared come from `<title>` and `<meta name="description">` in `index.html`; keep `og:title` and `og:description` identical to them. There is no `og:image` yet, so previews show text only.

## Privacy and external services

| Element | Data source | Where it goes | Visibility |
| --- | --- | --- | --- |
| Name, photo, city, role history, e-mail and phone number in the page | written by the owner in `index.html` | nowhere; static file | **public** to every visitor and in the repository |
| Fonts | Google Fonts CSS and font files | each visit requests `fonts.googleapis.com` / `fonts.gstatic.com` (visitor IP, user agent) | third party |
| QR code to the GitHub profile | `api.qrserver.com` (fixed URL, no visitor data in the query) | each visit requests the image (visitor IP, user agent) | third party |
| Language choice | button click | `localStorage["pj_lang"]` in the visitor's browser | that browser only |
| Chat questions | visitor input | answered by local keyword rules; shown as text, never executed or sent anywhere | that page only |
| Contact form code (`sendForm`, Web3Forms) | — | no form is rendered and the access key is the placeholder, so nothing is sent | inactive |

No cookies, analytics or secrets are used. The CSP in `<head>` limits the hosts above. New-tab links use `rel="noopener"`. `tests/site.test.js` checks these boundaries.

## Tests

Requirements: Node.js 18 or newer (tested with 22.23), npm, and the Playwright version pinned in `package.json` (1.63.0) with its Chromium. Nothing else is needed: there is no build step and no paid runner, hardware or external service.

From a clean checkout:

```bash
npm ci
```

```bash
npx playwright install chromium
```

```bash
npm test
```

Expected result: `23/23 passed` and exit code 0. The first test checks that `index.html` and `portfolio.html` are identical; the phone-path tests come next. `npm test` runs `node tests/site.test.js`. The first two commands need internet access to npm and the Playwright browser download; the tests themselves block all network requests and check the local files only. They assert that:

- `index.html` and `portfolio.html` are identical;
- on a phone (390×844 and 360×640), where the nav links are hidden, the hero's "View projects" link leads to `#projects` in every language, the section heading is not hidden under the fixed nav and there is no horizontal scroll;
- each project in the table above has a card in `#projects` with visible, translated links to its code and evidence (at 390 px and 1280 px);
- the contact-section chat is described as keyword rules, not as a trained model, in every language (it is: `botReply` returns the first rule whose keyword is a substring of the question, otherwise a fallback);
- every link that promises a download points to a file in this repository (none do today), the hero CV button and the chat's CV answer say "request", not "download", and the contact tiles' labels match their `mailto:`/`tel:`/GitHub targets;
- at 320 px and 390 px, every project title in every language fits inside its card (nothing clipped, no card wider than the screen);
- keyboard Tab order reaches the hero's main action in visual order (phone: 5 language buttons → CTA; desktop: 6 nav links → 5 language buttons → CTA), each stop on screen with a focus ring;
- no project card offers or claims a live demo, and every link on a card goes to public GitHub code or evidence;
- the static `<head>` (what link-preview bots read, without JavaScript) has a `<title>`, a 50–160 character `description`, and `og:title`/`og:description` equal to them, with `og:url` and the canonical URL `https://pawel123j.github.io/`.
;
- the six card screenshots are local WebP files of at most 60 KB that decode offline and have alt text, and SOC Home Lab has none;
- on load the page contacts only `fonts.googleapis.com` and `api.qrserver.com`, chat input is shown as text and never run, only `pj_lang` is stored, every new-tab link has `noopener`, and the form key is still the placeholder.
The tests do not check that the GitHub links respond; check them in a browser after changing the table.

### Publishing check

GitHub Pages publishes this repository from a branch, which runs `actions/jekyll-build-pages`. The CI job `pages-build` runs that same action on every pull request, checks that `index.html`, `portfolio.html` and the card screenshots come out byte-identical in `_site/`, and runs `npm test` against `_site/index.html` (`SITE_FILE`).

## Publishing checklist

- [x] Curated seven public projects and evidence links, with Aegis SOC first
- [x] Added profile README draft
- [ ] Pin the selected projects via GitHub profile settings
- [ ] Confirm public live demos before claiming deployment
- [ ] Repair remaining red CI checks before merging further PRs
