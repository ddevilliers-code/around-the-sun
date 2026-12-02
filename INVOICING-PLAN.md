# Invoicing: what's next (research and proposed plan)

**Written:** 2 Dec 2026, Build Nexus chat, while Dave was out.
**Status:** Dave answered §6 on 2 Dec (Chrome on his Windows PC; people and companies; not GST-registered; shifts coming; PayID later) and approved **batch F-1**, which built §4 items 1–7 (paid date only, no part-payments), 9 and 10. **Not built:** item 8 (PayID) and part-payments (ADD-LATER 73), and everything in §5.
**Open in Mail, actual cause on Dave's PC:** Windows sends `mailto:` links to Chrome, which had no email site set up to handle them. F-1 adds Open in Gmail / Outlook and copy buttons.

Dave's words: *"we need some more details in there. I want first and last names for the clients… open in mail didn't work… make it top tier, do some competitor research."*

---

## 1. Why "Open in Mail" didn't work (most likely cause)

**What the button does now:**
1. You tap **Open in Mail**.
2. Because "Also mark it as sent" is ticked by default, the app first saves "sent" to the database and **waits** for the answer.
3. Only after that does it try to open your mail app.

**The problem:** iPhones (and some browsers) only let a page open another app **straight away, as a direct result of your tap**. Waiting for the database first uses up that "you tapped it" permission, so the phone quietly ignores the request to open Mail. This is a known pattern: one forum report describes the record saving but the mail app never opening ([Adalo forum](https://forum.adalo.com/t/mailto-links-not-opening-on-mobile-web-app/19341)). Others report `mailto` links misbehaving in iOS web views and installed apps ([Apple forums](https://developer.apple.com/forums/thread/776831), [Apple community](https://discussions.apple.com/thread/251661849)).

**Other possible causes, to rule out with Dave:**
- On a Windows computer with no mail program set up, `mailto` links do nothing.
- If Dave uses the Gmail app, iPhone opens the **Apple Mail** app unless Gmail is set as the default mail app (iPhone Settings → Apps → Gmail → Default Mail App).

**The fix (small, no cost):**
- Open the mail app **first, instantly, on the tap**, and save "sent" in the background at the same time.
- If the mail app still doesn't open within a moment, show a fallback: **Copy email address**, **Copy subject**, **Copy message**, so it can be pasted into any mail app.
- I'll test it on the local test app. The real proof is Dave tapping it on his iPhone.

---

## 2. What the good invoicing apps do (competitor snapshot)

Most comparison pages are written by the vendors themselves or by affiliate sites, so treat this as indicative.

| App | What it's known for | Price (indicative) |
|---|---|---|
| **Rounded** (Australian, for sole traders) | Invoices with card, Apple Pay and Google Pay payment links (via Stripe or PayPal); up to 4 automatic reminders before and after the due date; tracked hours flow straight onto invoices; tax set-aside. [features](https://rounded.com.au/features), [invoicing](https://rounded.com.au/features/invoicing), [Aug 2024 update](https://rounded.com.au/blog/rounded-product-update-august-2024) | ~A$17–24/month ([Capterra](https://capterra.com/p/172907/Rounded/)) |
| **Hnry** | Not really an invoicing app: it acts as your tax agent and pays your tax for you | 1% of income, capped at $1,500/year ([Rounded's comparison](https://rounded.com.au/blog/hnry-vs-xero-for-sole-traders), a competitor's view) |
| **Xero** | Full accounting. Invoicing is one part, and you can't pay for invoicing only | ~A$35+/month ([Rounded's comparison](https://rounded.com.au/blog/hnry-vs-xero-for-sole-traders)) |
| **Invoice2go** | Phone-first invoicing for tradies and freelancers; time tracking | ~A$7–50/month ([mobiletransaction.org](https://www.mobiletransaction.org/au/invoicing-apps-for-small-business-australia)) |
| **Zoho Invoice** | Free; custom invoices, time tracking, online payments | Free ([G2](https://www.g2.com/compare/invoice2go-from-bill-vs-zoho-invoice)) |
| **FreshBooks** | Highly rated invoice customisation | ~US$20+/month ([Capterra](https://www.capterra.com/compare/142390-163114/FreshBooks-vs-Zoho-Invoice)) |

**What "top tier" means across them:**
1. Hours flow onto invoices automatically.
2. Saved services and rates, so you don't retype "Support work $45/hr".
3. "Bill again": copy last week's invoice.
4. Overdue tracking and reminders.
5. Pay-now links (card, Apple Pay).
6. Sending from the app with the PDF attached.
7. Seeing when the client opened the invoice.
8. Quotes that turn into invoices.
9. Credit notes.
10. Reports for tax time (income per financial year, GST collected), and an export for your accountant.

**Where Around the Sun can beat them:** your **work blocks and shifts are already in the app**. None of them know your roster. "Bill these shifts" could make an invoice from your actual worked shifts in two taps.

---

## 3. Australian rules check (not tax advice)

From the ATO's tax invoice rules ([ATO: Tax invoices](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/tax-invoices)) and secondary summaries ([Xero guide](https://www.xero.com/au/guides/tax-invoice-requirements/), [Lawpath](https://lawpath.com.au/blog/do-you-need-an-abn-to-invoice), [Stripe guide](https://stripe.com/en-it/resources/more/freelancer-invoicing-in-australia-a-complete-guide-to-requirements-tax-and-best-practices)):

| Rule | Our invoice today |
|---|---|
| Says "Tax invoice" (if GST-registered) | ✅ when "Registered for GST" is on |
| Seller's name (business or legal name) and ABN | ✅ (ABN is optional in the form, see below) |
| Date issued | ✅ |
| What was sold, quantity and price | ✅ |
| GST amount shown (or "total includes GST") | ✅ |
| **Sales of $1,000 or more: the buyer's identity or ABN** | ✅ client name is always printed; client ABN is optional |
| No ABN on your invoice = a business client may have to **withhold tax** from your payment | ⚠️ the app lets you leave your ABN blank. **Proposed:** a gentle warning on the invoice screen when it's blank |
| Keep records 5 years ([ATO record keeping](https://www.ato.gov.au/General/Other-languages/In-detail/Information-in-other-languages/Record-keeping-for-small-businesses/)) | ✅ sent invoices can't be deleted; they're in the encrypted backups |

---

## 4. Proposed next batch: F-1 "Invoicing, properly" (no new services, AUD 0)

Everything here uses what we already have. One database update (`0020`).

1. **Client names done properly (Dave's request).**
   - Split into **first name** and **last name**, plus an optional **company name**.
   - Printed as "Company / Attn: First Last", or just "First Last" for a person.
   - The email starts "Hi {first name},".
   - Existing clients are moved across automatically: the current name becomes the company name, or first and last if it's two words. You can check it afterwards.
2. **Fix "Open in Mail"** (§1), plus the copy-buttons fallback.
3. **Saved services and rates.** For example "Support work – $45/hour" or "Travel – $0.88/km". Tap one to add a line. Each line also gets an optional date and a unit (hours, each, km).
4. **"Bill my shifts."** Pick a client and a date range; your done work blocks in that range become lines (date, hours × your rate). You check them before saving. *This is the feature no competitor has.*
5. **"Bill again"**: copy an old invoice as a new draft with the next number and today's date.
6. **Overdue, quietly.**
   - Sent invoices past their due date show **Overdue · 5 days** on the Invoices tab.
   - One line in the weekly review: "1 invoice overdue: $393.25".
   - No push alerts, which keeps the silent-app rule.
7. **Paid date and part-payments.** Record when it was paid and how much. Part-paid shows the balance still owing.
8. **PayID on the invoice.** An optional PayID field, printed with "Reference: INV-0007". Most AU clients can pay by PayID instantly, at no cost to you.
9. **Tax-time view.**
   - Totals per financial year (1 July – 30 June): invoiced, paid, and GST collected.
   - **Export to CSV** (a spreadsheet file) for your accountant.
10. **Polish.**
    - A warning when your ABN is blank.
    - Search and filter invoices by client or status.
    - A default "notes / terms" text.
    - Due-date choices ("14 days", "end of month").

**Size:** a normal batch. **Undo:** one commit plus the undo SQL in `0020`. **Tests:** the same style as F-0, plus Bob can't see Alice's saved services, and shifts can only be billed from your own blocks.

---

## 5. Later (each needs Dave's explicit OK: a vendor, a cost, or the Gate)

| Feature | Why it waits |
|---|---|
| **Send from the app with the PDF attached** | Needs an email service or the Gmail connection: **after the Gate**, shown as a proposal you confirm each time (CLAUDE.md §3). ADD-LATER 72. |
| **Share the PDF straight into Mail or Messages** (no printing step) | Needs the app to make the PDF itself. That's a small add-on (e.g. `pdf-lib`), and the phone's share sheet. iPhone support for sharing files from an installed web app is patchy ([web.dev](https://web.dev/articles/web-share), [WebKit bug](https://bugs.webkit.org/show_bug.cgi?id=290847)), so it needs testing on Dave's iPhone. **New add-on = your OK.** |
| **Pay-now links (card, Apple Pay)** | Stripe or similar: a fee on every payment (check their current AU pricing), a new vendor, and money movement rules. Your OK, and caps first (CLAUDE.md §5). |
| **"Client opened it" tracking, client web link** | Means putting invoices on a public link. That's a privacy and security decision for you. |
| **Automatic reminder emails** | They're emails sent on your behalf: after the Gate, and only as approved proposals. |
| **Match payments to invoices from the bank** | BankSync, after the Gate (ADD-LATER 56). |
| **Quotes → invoices, credit notes, recurring invoices** | Useful but not urgent. Recurring would only ever be *suggested*, never made without your OK (CLAUDE.md §8). |

---

## 6. Questions for Dave (quick answers are fine)

1. **Open in Mail:** were you on the **iPhone app** when it failed? Which mail app do you use: Apple Mail, Gmail or Outlook?
2. **Clients:** do you mostly bill **people** (first/last name) or **organisations** (company plus a contact person)?
3. **Are you registered for GST?** If not, the app keeps titling them "Invoice", which is correct.
4. **Shifts:** are the shifts you invoice for already in the app as work blocks? If yes, "Bill my shifts" is the big win.
5. **Which F-1 items do you want?** All of them is fine; or pick, e.g. 1, 2, 3, 4, 5 now and the rest later.
6. **PayID:** do you want it on your invoices?

---

## Sources

- [Adalo forum: mailto not opening on mobile web app](https://forum.adalo.com/t/mailto-links-not-opening-on-mobile-web-app/19341)
- [Apple Developer forums: mailto in iOS 18.3.2](https://developer.apple.com/forums/thread/776831)
- [Apple community: Safari mailto on iOS](https://discussions.apple.com/thread/251661849)
- [web.dev: Web Share API](https://web.dev/articles/web-share)
- [WebKit bug 290847: downloads in installed web apps](https://bugs.webkit.org/show_bug.cgi?id=290847)
- [ATO: Tax invoices](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/tax-invoices)
- [ATO: Record keeping for small businesses](https://www.ato.gov.au/General/Other-languages/In-detail/Information-in-other-languages/Record-keeping-for-small-businesses/)
- [Xero: tax invoice requirements](https://www.xero.com/au/guides/tax-invoice-requirements/)
- [Lawpath: do you need an ABN to invoice](https://lawpath.com.au/blog/do-you-need-an-abn-to-invoice)
- [Stripe: freelancer invoicing in Australia](https://stripe.com/en-it/resources/more/freelancer-invoicing-in-australia-a-complete-guide-to-requirements-tax-and-best-practices)
- [Rounded: features](https://rounded.com.au/features), [invoicing](https://rounded.com.au/features/invoicing), [Aug 2024 update](https://rounded.com.au/blog/rounded-product-update-august-2024), [Hnry vs Xero](https://rounded.com.au/blog/hnry-vs-xero-for-sole-traders)
- [Capterra: Rounded](https://capterra.com/p/172907/Rounded/), [FreshBooks vs Zoho Invoice](https://www.capterra.com/compare/142390-163114/FreshBooks-vs-Zoho-Invoice)
- [G2: Invoice2go vs Zoho Invoice](https://www.g2.com/compare/invoice2go-from-bill-vs-zoho-invoice)
- [mobiletransaction.org: invoicing apps for small business in Australia](https://www.mobiletransaction.org/au/invoicing-apps-for-small-business-australia)
