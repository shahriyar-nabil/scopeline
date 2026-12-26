<p align="center"><img src="docs/images/banner.png" alt="Scopeline: from first enquiry to paid invoice" width="100%"></p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-0f2022" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-0b6b63" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-0b6b63" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-0b6b63" alt="Tailwind CSS 4">
  <img src="https://img.shields.io/badge/Supabase-Postgres-0b6b63" alt="Supabase">
</p>

Scopeline is a CRM for teams that build websites, apps and custom software. It follows the work from the first enquiry to the paid invoice: leads, proposals, projects, time, support and billing.

## Try it

You need [Node.js](https://nodejs.org) 20.9 or newer. On this page, choose **Code > Download ZIP** and unzip it, or clone the repository. Then open a terminal in that folder and run:

```sh
npm install
npm run dev
```

Open http://localhost:3000. Without any settings it runs as a demo, with sample data saved in your browser.

## Screenshots

| | |
| --- | --- |
| ![Dashboard](docs/images/dashboard.png) **Dashboard** | ![Project](docs/images/project.png) **Project** |
| ![Task board](docs/images/tasks.png) **Task board** | ![Time](docs/images/time.png) **Time tracking** |
| ![Support ticket](docs/images/ticket.png) **Support ticket** | ![Client page](docs/images/client.png) **Client page** |

## Features

**Win the work**
- Leads with owners, follow-up dates, a priority score and a full activity history
- Deals on a drag-and-drop board that also works with the keyboard
- Proposals with PDF download, which customers can accept or decline online
- Ready-made proposals for the work you sell often
- An enquiry form for your own website

**Do the work**
- Projects with milestones, progress, people and budget
- A task board with priorities, due dates and filters
- Time tracking by project and person
- Support tickets with answers for the client and notes for the team

**Get paid and stay informed**
- Invoices split from an accepted proposal, such as 40% / 30% / 30%
- A private page for each client, with progress, invoices and support
- Notifications for late work, new enquiries and client replies
- Sales reports, spreadsheet import, a calendar, and search across everything

It also has team roles, 15 currencies, light and dark mode, and layouts for phones and tablets.

## Use it with your team

One installation serves one company. Data and accounts are kept in [Supabase](https://supabase.com).

1. Create a Supabase project.
2. Run the files in `supabase/migrations` in its SQL editor, in number order.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Never use the secret key here.
4. Under Authentication > URL Configuration, add `http://localhost:3000/auth/callback` and your live address as redirect URLs.
5. Restart the app and create your account straight away. **The first person to sign up becomes the admin.** Everyone after that needs an invite from the Team page.
6. In Settings, choose your currency and tax.

### Settings

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts and shared data |
| `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` | Emailing proposals, through [Resend](https://resend.com) |
| `SUPABASE_SECRET_KEY`, `CRON_SECRET` | Daily reminder emails. These also need the email settings |

On Vercel, `vercel.json` runs the reminder job daily at 07:00 UTC. On another host, schedule a daily `GET /api/reminders` with the header `Authorization: Bearer <CRON_SECRET>`.

## Who can do what

| | Staff | Admin |
| --- | :---: | :---: |
| See, add and edit records | Yes | Yes |
| Delete tasks and calendar events | Yes | Yes |
| Change or delete time entries | Their own | Anyone's |
| Delete other records | No | Yes |
| Change company settings and manage the team | No | Yes |

The database enforces this with row level security. Customers never log in. They use private links for proposals and client pages, and those links return only what the page shows.

## Good to know

- The app doesn't email invoices, invites or ticket answers. Clients see invoices and answers on their page.
- It doesn't take payments. You mark invoices as paid yourself.
- Each person can send 50 proposal emails a day. The enquiry form accepts 30 enquiries an hour.

## Project structure

```
app/                  Pages and server routes
  (crm)/              The app your team uses
  q/, c/, enquire/    Public pages for proposals, clients and enquiries
  api/                Proposal emails and daily reminders
components/           Page content and shared interface parts
lib/                  Types, rules, and the data store (Supabase or demo)
supabase/migrations/  Database tables, access rules and functions
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development |
| `npm run build` | Builds it for production |
| `npm start` | Runs the production build |
| `npm run typecheck` | Checks the types |

## License

Scopeline is free software under the [GNU Affero General Public License v3.0](LICENSE). You can use, change and share it. If you share a changed version, or let people use one over a network, you must offer them its source code under the same license.

The Noto Sans fonts in `public/fonts` have [their own license](public/fonts/NotoSans-LICENSE.txt).

Made by [Shahriyar Nabil](https://shahriyar-nabil.pages.dev).
