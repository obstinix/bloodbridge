# BloodBridge

BloodBridge connects hospitals that need blood with a blood bank's stock, and with donors whose group can help.

[Open the site](https://obstinix.github.io/bloodbridge/) | [Demo video (28 seconds)](https://github.com/obstinix/bloodbridge/releases/download/v2.0.0/bloodbridge-demo.mp4)

![The stock board, showing which groups an A+ patient can receive](assets/screenshots/stock.png)

> This is a demonstration, not a blood bank. The people, hospitals and figures in the demo data are invented.

## What each person can do

| Role | Actions |
|---|---|
| Anyone | See stock and open demand per blood group, and which groups match |
| Donor | See open requests their group can help, offer to help, book a donation, see when they may give again, pause matching, delete their account |
| Hospital | Ask for blood once confirmed, see how many suitable donors are near, call donors who offered |
| Administrator | Confirm hospitals, record donations, issue suitable units, correct stock, see every movement |

![The administrator's view, with units allotted to a request](assets/screenshots/blood-bank.png)

## Rules it enforces

- **Compatibility.** Red cells go only to patients who carry every A, B and RhD antigen on them. The tests compare the rule with the standard table.
- **Donors.** Ages 18 to 65, and 90 days (men) or 120 days (women) between donations, as in the National Blood Transfusion Council's 2017 guidelines for India. Staff still make the medical decision.
- **Stock.** Every change is a recorded movement, and stock cannot fall below zero. Issuing blood happens completely or not at all, even if two administrators act at once.
- **Privacy.** A hospital sees a donor's name and number only after that donor offers. Before that it sees counts per city. Distances are between city centres, so no exact location is stored.
- **Sign-in.** Passwords are hashed with bcrypt. Session tokens are stored as hashes, last 7 days and end at sign-out. Eight wrong passwords lock an email for 15 minutes.

## How it fits together

```mermaid
flowchart LR
  B[Browser: React app on GitHub Pages] -- JSON over HTTPS --> A[Flask API on Vercel]
  A --> D[(PostgreSQL)]
```

| Path | Contents |
|---|---|
| `backend/bloodbridge/rules.py` | Compatibility, age, interval and distance rules |
| `backend/bloodbridge/routes.py` | The API |
| `backend/bloodbridge/models.py` | Tables and constraints |
| `backend/bloodbridge/demo.py` | Synthetic demo data |
| `frontend/src` | The site |
| `api/index.py` | Entry point for Vercel |

## Run it

You need Python 3.11 or later and Node.js 22.

```bash
pip install -r requirements-dev.txt
cd backend
DEMO=1 flask --app bloodbridge run
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. With `DEMO=1`, the sign-in page has a button for each role. Without it, create an administrator with `flask --app bloodbridge create-admin`.

## Test it

```bash
cd backend && python -m pytest
cd frontend && npx playwright install chromium && npm test
```

The browser tests run the built site against the real API on a temporary database. They cover the full path from registration to issued blood, accessibility (axe) and three screen widths. CI also runs the API tests on PostgreSQL.

## Host it

| Variable | Where | Meaning |
|---|---|---|
| `DATABASE_URL` | API | PostgreSQL address. Without it, a local run uses SQLite, and a Vercel deployment answers "no database" |
| `FRONTEND_ORIGIN` | API | Allowed site addresses, separated by commas |
| `DEMO` | API | `1` adds synthetic data and the demo sign-in buttons |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | API | Create the first administrator on a host without a shell |
| `VITE_API_URL`, `BASE_PATH` | Site build | API address, and the site's path |

Tables are created at first start. `GET /api/health` reports whether the database answers.

## Limits

- It tracks whole units of red cells by group. It does not track plasma, platelets, expiry dates or single bags.
- It does not send email or text messages. Lists refresh every 20 seconds.
- It has had no medical or regulatory review.

## Licence

[MIT](LICENSE)
