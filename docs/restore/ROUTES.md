# Route table: 3bed120 to restore-v3

**Restored on real data so far:** `/`, `/login`, `/register`, `/dashboard`, `/dashboard/donor`, `/verify` and the 404 page. `/sign-in` leads to `/login`. Every other route still shows the old sample data, and says so on the page.

The old site has 26 routes and a 404 page. **All 26 can be real. None needs removing.** Some parts inside them cannot be, and are listed at the end.

"Exists" means the endpoint is already in `backend/`. "New" means it has to be written, with validation, permissions and tests.

## Public

| Route | What it shows | Old data | Endpoint | What is missing |
|---|---|---|---|---|
| `/` | Hero, ticker, four totals, three steps, stock grid, three request cards, blood type guide, quote and partners, call to action, footer | `mockData`, `Math.random` every 8 s, numbers typed into the page | `GET /summary` (exists), `GET /public/overview` (done) | Nothing |
| `/login` | Split screen, three figures, form, three role cards | Accepted anyone and saved them in localStorage | `POST /login`, `POST /demo-login` (exist) | Real figures for the left panel. `/sign-in` should redirect here |
| `/register` | Split screen, role, blood group | localStorage | `POST /register` (exists) | The old form lacks phone, city, sex, date of birth and consent, which the API requires |
| `/inventory` | Stock grid, group filter, summary, shortages, drives | Random simulation; "64.8%" typed in | `GET /summary`, `GET /public/overview` | Target stock. There is one blood bank, so the location filter has nothing to filter |
| `/emergency` | Request feed with urgency, group and distance filters | Random simulation; Accept showed an alert box | `GET /public/requests` (new), `POST /requests/:id/offer` (exists) | Distance only makes sense for a signed-in donor, city to city |
| `/map` | Hospital list, filters, dark map | Seven typed-in pins with real hospital names | `GET /public/map` (new) | Demo hospitals at city centres. The old map tiles now read "API KEY REQUIRED" |
| `/compatibility` | Selector, 8 by 8 matrix, donor finder with stock, notes | Typed-in matrix, random stock | `GET /summary` (exists, includes compatibility) | Nothing. Fix the highlight, which marks rows and columns the wrong way round |
| `/leaderboard` | Podium, table, three time ranges | Typed in | `GET /public/leaderboard?range=` (new) | Opt-in setting, made-up public label for each donor |
| `/rare-blood` | Four rare type cards, registration, search | localStorage, with phone numbers in the data | `GET /public/rare` (new), `PATCH /me` (extend) | Rare type on a donor, staff confirmation, counts by city |
| `/chatbot` | Conversation, suggestions, result card | Keyword match on fixed text after a fake delay | `POST /assistant` (new) | Answers from stock and `rules.py`. Called a guide, not an AI |
| `/widget` | Settings, embed code, preview | Typed-in hospitals | `GET /summary` | Nothing. The facility choice goes, as there is one blood bank |
| `/widget/embed` | Small stock panel, dark or light | Random simulation multiplied by a made-up factor | `GET /summary` | Must allow any site to read public stock. Must not show the banner |
| `/offline` | No connection | None | `GET /health` for the retry | Service worker needs the `/bloodbridge/` path |
| 404 | Next.js default, white | None | None | A page that matches the design |

## Donor

| Route | What it shows | Old data | Endpoint | What is missing |
|---|---|---|---|---|
| `/dashboard` | Sends each role to its page | localStorage | `GET /me` (exists) | Nothing |
| `/dashboard/donor` | Four stats, history, card, matching requests, eligibility | `MOCK_DONOR_STATS`, typed-in history | `GET /me`, `/donations`, `/opportunities`, `/me/card` (exist) | Nothing |
| `/dashboard/donor/donate` | Matching requests, booking form | Random requests, localStorage | `/opportunities`, `POST /requests/:id/offer`, `POST /donations` (exist) | Centre and time slot on a booking |
| `/dashboard/donor/history` | Table, lifetime figures, certificate | Typed in; certificate was an alert box | `GET /donations` (exists) | Certificate, printed only for a completed donation |
| `/dashboard/donor/impact` | Ring, counts, timeline, badges, milestone, heatmap | Always 7 donations, random heatmap | `GET /donations`, `GET /me/impact` (new) | Badge rules counted from completed donations |
| `/dashboard/donor/schedule` | Four-week strip, countdown, three-month calendar, bookings, `.ics` file | June to August 2026 typed in; wrong 56-day rule | `GET /me`, `/donations`, `POST /donations`, `/donations/:id/cancel` (exist) | Centre and time slot |
| `/donor-card` | Two card styles, flip, PNG, share, guide | Typed-in id; the QR led to a domain that is not yours | `GET /me/card` (new), `GET /public/card/:code` (new) | Random card code, a `/verify` page, and a staff check before the word "verified" |

## Hospital, administrator and shared

| Route | What it shows | Old data | Endpoint | What is missing |
|---|---|---|---|---|
| `/dashboard/hospital` | Four stats, stock, quick request, request table | Typed in; matches from `Math.random` | `GET /requests`, `POST /requests`, `/requests/:id/cancel`, `/requests/:id/matches` (exist) | Average time to fulfil. Offers with name and phone need a place in the design |
| `/dashboard/hospital/submit-request` | Full form with live preview | localStorage, typed-in match counts | `POST /requests` (exists), `GET /matches?group=` (new) | Notes and contact name, visible to staff only |
| `/dashboard/admin` | Six stats, forecast, activity, warnings, three tables | All typed in | `GET /admin`, `/hospitals/:id/verify`, `/requests/:id/fulfil`, `/donations/:id/complete`, `POST /stock` (exist) | User list, activity feed. The old design had no controls for these jobs |
| `/dashboard/admin/alerts` | Shortage cards with small charts, reminders, campaign text | Typed in, called machine learning | `GET /admin/alerts` (new), `/admin/reminders` (new) | Reminders table |
| `/analytics` | Four figures, forecast, bars, trend, ring, region tiles | Typed in and random | `GET /admin/analytics?range=` (new) | Grouped stock movements, forecast and its past error. **This page crashed for every administrator** |
| `/dashboard/settings` | Profile, notifications, preferences, password, export, delete | localStorage; password change only showed an alert box | `GET`, `PATCH`, `DELETE /me` (exist), `POST /me/password`, `GET /me/export` (new) | Name change, leaderboard opt-in |

One route is added: `/verify`, where the card's QR code leads.

## Changes to the database

- `stock` gains a target: the level each group should be at. The percentages and "critical" labels need it. Below 20% is critical and below 40% is low, as in the old design.
- `centres`: invented demo donation centres, one per main city. `donations` gains a centre and a time slot.
- `users` gains a card code, staff check, rare type, and leaderboard opt-in with its label.
- `requests` gains notes and a contact name.
- `reminders` for administrators.

The live server has no database, so nothing there needs converting. A development database from `main` would have to be created again.

## Parts that cannot be made real

| Part | Why | Instead |
|---|---|---|
| Quote from "Dr. R. Mehta, Apollo Hospitals Mumbai" | Invented words given to a real hospital | The same large quote style, with the site's own privacy promise |
| Partner hospital names | They are not partners | Names of the demo hospitals, labelled as invented |
| Email, SMS and push notifications, weekly digest | There is no sending service, and most cost money | Alerts inside the site. The toggles choose what appears there |
| Stock for each hospital | There is one blood bank with one stock | "Blood bank stock" wherever the old page said "hospital reserve" |
| Donation drives | Nobody organises any | The donation centres, with the next free day |
| "Within 5 km" and "10 km" | Only cities are known, on purpose | Same city, within 250 km, any distance |
| "Streak: 14 days" | Nobody can donate daily | Time since the last donation |
| Hotline +1 (800) 555-BRIDGE and the Twitter link | Neither exists | 112, and GitHub only |
| Changing your own blood group at any time | It decides who can receive the blood | Fixed once a donation is recorded |
