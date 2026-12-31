<div align="center">

<img src="frontend/src/app/icon.svg" width="72" alt="">

# BloodBridge

**Connects hospitals that need blood with a blood bank's stock, and with donors who can help.**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Flask](https://img.shields.io/badge/Flask-3.1-000000?style=flat-square&logo=flask&logoColor=white)](https://flask.palletsprojects.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![CI](https://img.shields.io/github/actions/workflow/status/obstinix/bloodbridge/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/obstinix/bloodbridge/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-MIT-C41E3A?style=flat-square)](LICENSE)

[Open the site](https://obstinix.github.io/bloodbridge/) · [Run it yourself](#local-setup) · [API reference](#api-reference)

![The landing page as one shot: inside a vessel, one cell with its markers, eight streams, a touch that spoils the blood, the test, a living arch to someone who needs it, and a full bag in daylight](assets/story.webp)

</div>

> **This is a demonstration, not a blood bank.** The people, hospitals and figures in the demo data are invented. It has had no medical or regulatory review. In an emergency in India, call 112.

## Contents

- [What it does](#what-it-does)
- [Feature matrix](#feature-matrix)
- [The site](#the-site)
- [Architecture](#architecture)
- [How it decides](#how-it-decides)
- [Database schema](#database-schema)
- [API reference](#api-reference)
- [Local setup](#local-setup)
- [Security and privacy](#security-and-privacy)
- [Testing](#testing)
- [Deployment](#deployment)
- [Limits](#limits)
- [Sources](#sources)
- [Licences](#licences)

---

## What it does

A hospital asks for blood. The blood bank's stock is checked against the patient's group, and suitable donors see the request on their own dashboards. A donor offers to help, and only then does that hospital see a name and a number. Staff issue the units, record donations, and the stock changes on every page.

![The landing page](assets/screenshots/landing.png)

| Donor | Hospital |
|---|---|
| ![Donor dashboard with history, donor card and matching requests](assets/screenshots/donor.png) | ![Hospital dashboard with stock, request form and requests](assets/screenshots/hospital.png) |
| **Administrator** | **Analytics** |
| ![Shortage alerts, each with the days left before its group is critical](assets/screenshots/admin.png) | ![Units issued each week beside the forecast, and units in and out by group](assets/screenshots/analytics.png) |
| **Map** | **Who could be helped** |
| ![Map of India with one city open and the distance to other donation centres](assets/screenshots/map.png) | ![Ribbons from the stock of each group to the patients it suits, following group A negative](assets/screenshots/compatibility.png) |

![Four screens on a phone](assets/screenshots/phone.png)

## Feature matrix

| Feature | Visitor | Donor | Hospital | Administrator |
|---|:---:|:---:|:---:|:---:|
| Stock against targets, open requests, map with distances, compatibility matrix | Yes | Yes | Yes | Yes |
| Leaderboard, rare blood by city, guide, embeddable widget | Yes | Yes | Yes | Yes |
| Offer to help, and withdraw the offer | | Yes | | |
| Book a visit, with a calendar file, and cancel it | | Yes | | |
| History with certificates, impact, badges and calendar | | Yes | | |
| Donor card with a code anyone can check | | Yes | | |
| Send and cancel requests, see who offered | | | Yes | |
| Count of suitable donors by city, without names | | | Yes | Yes |
| Confirm hospitals and rare types | | | | Yes |
| Issue units, record donations, correct stock, set targets | | | | Yes |
| Shortage alerts, shared reminders, forecast, analytics | | | | Yes |
| Change password, download your data | | Yes | Yes | Yes |
| Delete your account | | Yes | Yes | |

## The site

**The landing page** is a film you scroll through, in one shot and seven chapters. It starts inside a blood vessel, falls in beside one cell, and pulls back through the wall to eight streams. Each stream is as wide and as full as the stock of its group, so a shortage can be seen. You can touch the blood, and see why it stays sealed from arm to bag. A plane of light stands for the five tests every unit gets. What is thrown away leaves a gap, and a real open request waits on the other side of it. The figures are the live ones.

Blood is red in every group. The groups differ only by the markers on a cell, which are drawn larger than life. The shape of the cells, the flow and the tests come from published sources, listed at the end of the page and under [Sources](#sources).

Nothing depends on the film. The heading does not wait for it. Without WebGL, with reduced motion or with data saver, the same words stand beside seven rendered pictures. Everything can be reached with the keyboard.

| Part | How it works |
|---|---|
| Cells | Simulated on the graphics chip: each follows the flow, keeps its distance, stays in its vessel, and is carried by what the pointer stirs up |
| Light | Each cell is darkened by how much of it the light has to cross, from the Evans-Fung profile |
| Scrolling | One number, from 0 to 7, drives the camera, the cells and the words in the same frame |
| Quality | The number of points and cells follows the measured time of a frame |
| Pictures | Rendered in Blender Cycles, by the scripts in `tools/blender` |

**The graphs** are drawn for this subject: blood bags, ribbons between groups, a clock of rest days, runways that end at the critical line. Each can be read with the arrow keys and shown as a table.

| Tool | Its job |
|---|---|
| three.js, GLSL | The film, the vessels on the inventory, the cells in the donor card |
| Lenis | Gives the mouse wheel weight. Fingers, keys and the scrollbar stay with the browser |
| Motion | Movement in the interface: menus, the sidebar, the donor card |
| Blender | The pictures: `film.py` for the chapters, `room.py` for the blood bag and its room |

```bash
python tools/blender/fonts.py                                                                   # once, unpacks the fonts for Blender
blender --background --factory-startup --python tools/blender/film.py -- 1 chapter-1.png        # chapters 1 to 7
blender --background --factory-startup --python tools/blender/room.py -- full bag.png 1100 1800 # room, full or empty
cd frontend && node scripts/make-icons.mjs                                                      # draws every icon from the logo
```

`?scene=still` shows the pictures, `?scene=live` the film.

## Architecture

```mermaid
flowchart LR
  subgraph Pages[GitHub Pages]
    W[Static Next.js site]
  end
  subgraph Vercel
    A[Flask API]
  end
  B[Browser] --> W
  B -- JSON over HTTPS, bearer token --> A
  A --> D[(PostgreSQL)]
```

The site is exported to plain files, so it loads even while the API is starting. Pages ask for fresh data every 20 seconds while they are visible. If a refresh fails, the page keeps the last figures and says they may be out of date.

```mermaid
sequenceDiagram
  actor H as Hospital
  participant A as API
  actor D as Donor
  actor S as Staff
  H->>A: Request 2 units of A−
  A-->>H: How many suitable donors, by city
  D->>A: Open requests my group can answer
  D->>A: Offer to help
  A-->>H: This donor's name and number
  D->>A: Book a visit
  S->>A: Donation received
  A->>A: Stock + 1
  S->>A: Issue units
  A->>A: Stock − 2 and request closed, together
```

| Path | Contents |
|---|---|
| `backend/bloodbridge/rules.py` | Compatibility, donor rules, stock levels and distances, with no web code |
| `backend/bloodbridge/routes.py` | Accounts, donors, hospitals and staff actions |
| `backend/bloodbridge/public.py` | Everything visible without an account, and the guide |
| `backend/bloodbridge/insight.py` | Forecast, alerts, reminders and analytics |
| `backend/bloodbridge/demo.py` | Invented people and six months of invented records |
| `frontend/src/app` | One folder for each page |
| `frontend/src/components` | Shared parts, each with its own styles |
| `frontend/src/film` | The film: clock, camera shots, simulation, shaders |
| `frontend/src/components/Film` | The landing page around it: words, stage, room |
| `frontend/src/components/graphs` | The graphs and the frame they share |
| `tools/blender` | The scripts that render the pictures |
| `api/index.py` | Entry point for Vercel |

## How it decides

### Compatibility

Red cells may go to a patient only if the patient already has every A, B and RhD antigen on them:

```python
def can_give(donor, patient):
    antigens = lambda group: set(group.replace("O", "").replace("-", ""))
    return antigens(donor) <= antigens(patient)
```

| Patient ↓ Donor → | O− | O+ | A− | A+ | B− | B+ | AB− | AB+ |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| **O−** | ✓ | | | | | | | |
| **O+** | ✓ | ✓ | | | | | | |
| **A−** | ✓ | | ✓ | | | | | |
| **A+** | ✓ | ✓ | ✓ | ✓ | | | | |
| **B−** | ✓ | | | | ✓ | | | |
| **B+** | ✓ | ✓ | | | ✓ | ✓ | | |
| **AB−** | ✓ | | ✓ | | ✓ | | ✓ | |
| **AB+** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

A test compares the function with this table, written out by hand. When staff issue units, the patient's own group is suggested first and O− last, so the scarcest blood is spared.

### Who can give

Donors are 18 to 65, or up to 60 for a first donation, and wait 90 days (men) or 120 days (women) between donations [1]. The API enforces the ages and the waiting time. The limit of 60 for first donations is stated for donors and left to staff, because someone may have given blood elsewhere.

### Distance

Only cities are stored. The distance between two city centres is the great-circle (haversine) distance, and donors can set how far they will travel.

### Stock levels

Each group has a target that staff can change. At 20% or less it is critical, at 40% or less it is low. The shortage notice appears only when a group really is critical.

### Forecast

It is a plain average, not machine learning: next week's demand is the mean of the last four weeks. The same rule is run on each of the last twelve weeks, and its average miss is shown beside the forecast and drawn as the band around it.

### Small numbers

Public pages never show a count of one or two donors, because one donor in one city could be recognised. They say "fewer than 3".

## Database schema

```mermaid
erDiagram
  users ||--o{ sessions : "signs in"
  users ||--o{ donations : gives
  users ||--o{ requests : sends
  users ||--o{ offers : makes
  requests ||--o{ offers : receives
  requests ||--o{ stock_changes : "is met by"
  centres ||--o{ donations : hosts
  centres ||--o{ users : "is preferred by"
  stock ||--o{ stock_changes : "adds up"
  users {
    int id PK
    string role "donor, hospital or admin"
    string email UK
    string password_hash
    string city
    string blood_group
    bool verified "met or confirmed by staff"
    string card_code UK
    string public_label UK "leaderboard name, if taking part"
  }
  requests {
    int id PK
    int hospital_id FK
    string blood_group
    int units "1 to 20"
    string urgency
    date needed_by
    string status "open, fulfilled or cancelled"
  }
  donations {
    int id PK
    int donor_id FK
    int centre_id FK
    date donation_date
    string status "scheduled, completed or cancelled"
  }
  offers {
    int id PK
    int request_id FK
    int donor_id FK
  }
  stock {
    string blood_group PK
    int units "never below 0"
    int target
  }
  stock_changes {
    int id PK
    string blood_group
    int change
    string reason
    int request_id FK
  }
```

`reminders` and `failed_logins` stand alone. Every change of stock is a row in `stock_changes`, and their sum for a group always equals `stock.units`.

## API reference

Every path starts with `/api`. Bodies and answers are JSON. Problems come back as `{"error": "…"}`, with `fields` when a form is at fault. Signed-in calls send `Authorization: Bearer <token>`.

<details open>
<summary><b>Public</b></summary>

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Whether the database answers |
| GET | `/summary` | Stock, compatibility, cities and donor rules |
| GET | `/public/overview` | Stock levels, totals, the most urgent requests, recent activity |
| GET | `/public/requests` | Every open request |
| GET | `/public/map` | Hospitals and centres by city |
| GET | `/public/centres` | Donation centres and visit times |
| GET | `/public/leaderboard?range=all` | `all`, `year` or `month` |
| GET | `/public/rare` | Rare types by city |
| GET | `/public/card/:code` | Whether a donor card is current |
| POST | `/assistant` | `{"question": "…"}` |

</details>

<details>
<summary><b>Accounts</b></summary>

| Method | Path | Purpose |
|---|---|---|
| POST | `/register`, `/login`, `/logout` | Accounts and sessions |
| POST | `/demo-login` | `{"role": "donor"}`, only when `DEMO=1` |
| GET, PATCH, DELETE | `/me` | Read, change or delete your account |
| POST | `/me/password` | Change the password and sign out other devices |
| GET | `/me/export` | Everything kept about you |

</details>

<details>
<summary><b>Donors and hospitals</b></summary>

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/me/card` | Donor | Your donor card |
| GET, POST | `/donations` | Donor | Your donations, or book a visit |
| POST | `/donations/:id/cancel` | Donor, admin | Cancel a visit |
| GET | `/opportunities` | Donor | Open requests your group can answer |
| POST, DELETE | `/requests/:id/offer` | Donor | Offer help, or withdraw it |
| GET | `/requests` | Hospital, admin | Requests with offers and suitable stock |
| POST | `/requests` | Hospital | Ask for blood |
| POST | `/requests/:id/cancel` | Hospital | Cancel a request |
| GET | `/requests/:id/matches`, `/matches?group=` | Hospital (the first also admin) | Ready donors by city |

</details>

<details>
<summary><b>Administrators</b></summary>

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin`, `/admin/people`, `/admin/activity` | Work to do, people, and what happened |
| GET | `/admin/analytics?days=30` | 7, 30, 90 or 180 days, with the forecast |
| GET | `/admin/alerts` | Groups that are short, or will be within two weeks |
| GET, POST, DELETE | `/admin/reminders` | Notes shared by administrators |
| POST | `/hospitals/:id/verify`, `/donors/:id/confirm-rare` | Confirm a hospital or a rare type |
| POST | `/requests/:id/fulfil` | `{"use": {"A-": 2}}` |
| POST | `/donations/:id/complete` | Record a donation |
| POST | `/stock`, `/stock/target` | Correct the stock, or set a target |

</details>

## Local setup

You need Python 3.11 or later and Node 22.

```bash
git clone https://github.com/obstinix/bloodbridge.git
cd bloodbridge
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cd backend
DEMO=1 flask --app bloodbridge run # PowerShell: $env:DEMO = "1"; flask --app bloodbridge run
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. The sign-in page has a one-click account for each role. Data is kept in a local SQLite file. Without `DEMO=1`, create an administrator with `flask --app bloodbridge create-admin`.

## Security and privacy

- **Passwords** are hashed with bcrypt. Eight wrong ones lock an email for 15 minutes, for existing and unknown addresses alike.
- **Sessions** last seven days. The database holds only a hash of each token, and changing a password ends them all.
- **Roles** are checked by the API on every call, not only by the pages.
- **Contact details** reach a hospital only for donors who offered to help it. Blood bank staff can see them too.
- **Donor cards** carry a random code. Scanning one says whether it is current, and nothing about the person.
- **The leaderboard** is opt-in and uses made-up names.
- **Stock** is changed in one step or not at all, so two administrators cannot issue the same unit.
- **Leaving** deletes the person and their records. Stock totals stay, without a name.

## Testing

```bash
cd backend && python -m pytest
cd frontend && npx playwright install chromium && npm test
```

The backend tests cover the rules, every endpoint, and what each role may not do. CI runs them on SQLite and on PostgreSQL. The browser tests build the real site and run it against the real API. They open every page in every role at three widths, and check for accessibility faults (axe), broken links, console errors and sideways scrolling. They compare the table behind each graph with the API, move the map and turn the donor card by mouse and keyboard, and open the landing page without WebGL and with reduced motion. For the film they check at 40 places and five window sizes that no words overlap, that the camera never stands still or jumps, and that camera and words follow the same number. One test follows a request from a new hospital's registration to issued units.

## Deployment

The site goes to GitHub Pages through [the CI workflow](.github/workflows/ci.yml) when `main` changes and every test passes. The API runs on Vercel from the same repository.

| Variable | Where | Meaning |
|---|---|---|
| `DATABASE_URL` | API | PostgreSQL address. Without it, Vercel answers "This server has no database yet" |
| `FRONTEND_ORIGIN` | API | Addresses allowed to call it, separated by commas |
| `DEMO` | API | `1` adds the invented data and the one-click accounts |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | API | Create the first administrator, with at least 12 characters |
| `NEXT_PUBLIC_API_URL` | Site build | Address of the API |
| `BASE_PATH` | Site build | Folder the site is served from, such as `/bloodbridge` |

With `DEMO=1`, the first request of each day (UTC) puts the demonstration back as it was, with new dates. It replaces the invented people and everything they did, the shared stock with its targets, and the reminders. Accounts that people registered stay, with their donations and requests. An offer they made to an invented hospital goes with that hospital's request. It all happens in one step, or not at all.

Tables are created at first start. A database made by an earlier version has to be created again, because there are no migrations.

## Limits

- It counts whole units of red cells by group. It does not track plasma, platelets, expiry dates or single bags.
- It sends no email, text messages or push notifications.
- There is one blood bank with one stock.
- The demonstration is one shared blood bank, and it starts afresh each day (see [Deployment](#deployment)).

## Sources

1. National Blood Transfusion Council, India. [*Guidelines for Blood Donor Selection and Blood Donor Referral*](https://naco.gov.in/sites/default/files/Letter%20reg.%20%20guidelines%20for%20blood%20donor%20selection%20%26%20referral%20-2017.pdf), 2017. Donor ages and the time between donations.
2. Patidar G. K., Dhiman Y. [*Distribution of ABO and Rh (D) Blood groups in India: A systematic review*](https://doi.org/10.1111/voxs.12576). ISBT Science Series. 1,429,996 donors: O 34.56%, B 34.10%, A 23.16%, AB 8.18%, and 5.87% RhD-negative. The site's figures for AB− and B− are estimated from these.
3. Dean L. [*The Hh blood group*](https://www.ncbi.nlm.nih.gov/books/NBK2268), in *Blood Groups and Red Cell Antigens*. NCBI. The Bombay type in 1 of 10,000 people in India.
4. OMIM. [*Rh-null, regulator type*](https://omim.org/entry/268150). About 1 in 6 million people.
5. World Health Organization. [*World Blood Donor Day 2026: key messages*](https://www.who.int/campaigns/world-blood-donor-day/2026/key-messages). One donation can help up to three people.
6. Red cell shape: [proportions of the Evans-Fung cell](https://pmc.ncbi.nlm.nih.gov/articles/PMC9222013).

The map outline and the names of its states are from [svg-maps](https://github.com/VictorCazanave/svg-maps) (CC BY 4.0).

## Licences

The code of BloodBridge is under the [MIT License](LICENSE). These parts have their own:

- three.js, Lenis and Motion are under MIT.
- The fonts Instrument Serif, Bricolage Grotesque and JetBrains Mono are under the SIL Open Font License.

---

<div align="center">

Built by [obstinix](https://github.com/obstinix) · [MIT License](LICENSE)

</div>
