# Autrix AI – Marketing module: demo script

**Length:** 12–15 minutes · **Audience:** founder or marketing leadership of a mid-size Indian B2B manufacturer · **Company in the demo:** *Autrix Demo Industries* (fictional, sample data)

> Everything on screen is sample data. No real customers, no real messages, no real AI calls. The footer says so on every page.

---

## Before you start (2 minutes, off-screen)

1. Open the demo in Chrome at 1440 px wide or more (or full-screen on a laptop). Use **light theme** unless the room is dark.
2. Press **Ctrl + Shift + D** to open the **Presenter panel**:
   - Click **Reset demo data**, so every story is back in its starting state.
   - Turn on **Presenter-safe mode**. This forces fast loading and hides "demo mode" notes and destructive buttons.
3. Sign out (avatar menu, then **Sign out**) so you start on the login page.

Shortcuts to remember:

| Shortcut | What it does |
|---|---|
| Ctrl + K | Global search (leads, campaigns, content, keywords, partners, competitors) |
| Ctrl + Shift + D | Presenter panel: jump to a screen, trigger a notification, simulate a new lead, reset |
| "Start 10-minute demo" (top bar) | Guided 8-step tour, if you prefer to let the app lead |

---

## The 10 steps

### 1 · Sign in (30 s), Login
- Credentials are pre-filled. Click **Sign in with SSO (Microsoft Entra ID)**, enter any 6 digits (or click **Fill a demo code**) and **Verify & continue**.
- **Say:** "Single sign-on with your Microsoft accounts, plus two-step verification. Three roles: Founder, Marketing Head and Marketing Executive. We'll switch between them later."

### 2 · The morning briefing (1.5 min), Command Centre
- Point at the **briefing banner**: 3 approvals waiting, 1 campaign at overspend risk, 5 overdue follow-ups.
- Walk the six KPI tiles: spend, leads, cost per lead, open pipeline, ROAS, engagement.
- Read **This week's story** (the AI readout) aloud. Click **See sources**.
- **Say:** "Every number on this page comes from the same campaign data. The AI doesn't invent figures; it shows you which records it used."

### 3 · Find the problem (1 min), Campaigns, then *Meta – Year-End Clearance*
- Click **See risk** in the banner (or the Red row in *Top campaigns*).
- Show the **Red** health badge: 81% of budget spent with 48% of the flight gone, ROAS 1.2×.
- In **AI recommendation**, click **Move ₹15k to Google Search** and confirm.
- **Say:** "That's a one-click fix, and it's logged. The top performer, Google Search – Industrial Pumps, returns about 6× on spend."

### 4 · Ask the AI (2 min), AI Marketing Brain
- Click **Why did LinkedIn leads drop?** Let the answer stream in. Point out the chart, the table, the **source chips** and the collapsible **Assumptions**.
- Click **Which channel gave the cheapest qualified lead last month?**
- On the LinkedIn answer, open the **action preview** (*Create a task for Priya: restore the 3-field LinkedIn form…*) and confirm.
- **Say:** "Plain-English questions, answered from your own data, with the working shown. When it suggests an action, nothing happens until a person confirms."

### 5 · Create content (1.5 min), AI Content Studio
- In **Workspace**, fill the brief (topic, platform LinkedIn, tone) and pick **Hindi** or **English**. Click **Generate**.
- Show the three variants; click **Shorter** or **Add CTA** on one.
- Click **Submit for approval** on Variant 1.
- **Say:** "Three on-brand options in seconds, in English or Hindi. Nothing goes live without approval."

### 6 · Approvals and roles (1.5 min), Approval inbox
- Open the **Approval inbox** (top bar). Show the **SLA timers**.
- Approve **AP-1042** with a comment. The source content moves to *Approved* immediately.
- Switch role to **Marketing Executive** (role menu, top right). Toast: "Switched to Marketing Executive". Show that the Approve buttons are gone and budget totals show **Restricted**.
- Switch back to **Founder**.
- **Say:** "Executives create, heads and founders approve. Anything over ₹2 lakh needs a founder or head to sign off."

### 7 · Leads to Sales (1.5 min), Lead CRM
- Toggle **Overdue only**: 5 follow-ups are overdue.
- Drag a card from *Contacted* to *Qualified*.
- Open a qualified lead. Show the AI summary and next-best action, then click **Hand off to Sales** and confirm.
- **Say:** "Every lead from every campaign in one pipeline. Hand-off to Sales is one click and fully traceable, so marketing still gets the credit."

### 8 · Competitor gap to campaign (1.5 min), Competitor Intel, then the campaign wizard
- Show **share of voice** and the **Opportunities** card: *Vardhan Flowtech has no Hindi content*.
- Click **Create campaign from this**. The five-step wizard opens pre-filled. Set budget **₹3,00,000** and submit.
- The campaign opens with **Waiting for budget approval**, because it is above the ₹2L guard-rail.
- **Say:** "The AI watches rivals and turns their gaps into a campaign brief, and the budget guard-rail still applies."

### 9 · Automate follow-ups (1.5 min), AI Workflow Builder
- In **Describe your workflow**, click *"If a proposal gets no reply in 3 days…"*. Watch the steps draw themselves.
- Click a step to show its settings. Drag a **Notify** chip from the palette onto the canvas and connect it.
- Click **Test run**, then **Activate**. Click **View** in the toast: the workflow is now live in **WhatsApp & Email Automation**.
- Optional: on that screen click **Test send** to show the WhatsApp phone preview with delivery ticks.
- **Say:** "Drag-and-drop, or just describe it. WhatsApp templates must be Meta-approved; the paused one is flagged in red."

### 10 · Prove it (1 min), Marketing Analytics, then close
- Switch attribution between **Last touch, First touch and Linear**. Click **Explain** on the attribution chart.
- Click **Export CSV**.
- **Close:** "One place for spend, leads, content, competitors and automation, with an AI that explains itself and asks before it acts. This was sample data; with your data connected, this is what Monday morning looks like."

---

## Presenter notes

- **If something looks off,** open the Presenter panel and click **Reset demo data**. It takes about a second.
- **Trigger a live moment:** Presenter panel, then **Simulate a new lead arriving**. A notification and toast appear, and the lead lands in the CRM *New* column.
- **Slow network:** turn off Presenter-safe mode first, then Presenter panel → *Slow network* shows the loading skeletons, if someone asks what happens on a poor connection. Turn it off again.
- **Dark theme:** the moon icon in the top bar.
- Numbers reconcile across screens: CRM pipeline = Command Centre pipeline; channel totals in Analytics add up to the KPI tiles.
- Dates move with the calendar: the demo always ends "today" in IST, so it never looks stale.

## Likely client questions

| Question | Suggested answer |
|---|---|
| Is the AI real? | In this demo the answers are scripted from the sample data, so they are repeatable on stage. The product version uses an LLM over your own data, with the same "show sources, ask before acting" rules. |
| Can it connect to Google Ads, Meta, LinkedIn, WhatsApp Business? | That's the production integration layer. Every screen here already talks to one data interface, so real connectors plug in behind it. |
| Where is our data stored? | The demo stores everything in your browser only. Production would run on your chosen Azure region (for example Central India) with role-based access. |
| Does it support Hindi and other Indian languages? | Content, templates and replies support Hindi today in the demo; more languages are a configuration step. |
| Who can approve spend? | Founder and Marketing Head. Executives can create but not approve, and can't see budget totals. Anything above ₹2L always needs approval. |
| How does this connect to Sales? | Qualified leads are handed to the Sales module with full history. The Sales module itself is outside this demo. |
| What about WhatsApp opt-in and Meta template rules? | Only Meta-approved templates can start a conversation; paused templates are flagged, and automations using them show as failing. |
| How long to go live? | Depends on integrations and data clean-up. Typically we start with CRM + one ad channel + WhatsApp, then expand. |
