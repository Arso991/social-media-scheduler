# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Shopkeepers and small businesses in French-speaking countries (West Africa in particular) who run their own social media, without a marketing team. They mostly use a smartphone, sometimes on a limited or costly connection. Their job: keep their pages alive and selling, with little time and little writing confidence.

## Product Purpose
Calenpost writes, schedules and publishes social media posts automatically. The user describes what they want to say; the AI drafts it in French; the post goes out on its own at the planned time. Success: a merchant keeps a regular presence on their networks for weeks without thinking about it every day.

## Positioning
Automation first, for French-speaking small businesses: AI writing in French by default, themed campaigns planned and written in one go, and publication that happens without the user, at no cost to start.

## Operating Context
- Networks: LinkedIn (direct API), Facebook, Instagram, X through Zernio; Meta direct after app review.
- Flows: compose with AI or by hand → schedule → automatic publication; themed campaigns arrive as drafts in a calendar to review and validate; month calendar with drag and drop.
- Free images: stock photos (Pixabay) and AI images (Cloudflare Workers AI) on shared daily quotas.

## Capabilities and Constraints
- Interface in French only for now; every string goes through i18n so other languages can follow.
- Zero budget at launch: free tiers everywhere; AI quotas are shared by all users.
- Undecided: pricing of paid plans (Pro, Agence), Mobile Money payment.

## Brand Commitments
- Name: Calenpost.
- Keep the original interface (light azure blue accent since 2026-12-17, previously red; slate greys, left sidebar, Outfit/Urbanist). A full redesign ("departure board" world) was tried and rejected by the user on 2026-12-16: improve within this style, do not replace it.
- Logo: a light blue (`#3E97EA`) calendar page whose dark loop arrow leaves through the side (scheduling, automation, publishing), in `client/public/logo.svg`.

## Evidence on Hand
No customers, testimonials, figures or press yet. Do not invent any. Legal pages exist (privacy, terms, data deletion) with publisher details still to fill in.

## Product Principles
1. The post goes out without the user: automation is the core promise, every screen should make the next automatic step obvious.
2. Phone first: everything must be doable with one thumb on a small screen and a slow connection.
3. Plain French, no marketing jargon: the user is a shopkeeper, not a community manager.
4. Nothing published without consent: AI drafts until the user validates.
5. Free must stay usable: degrade gracefully when a quota is reached.

## Accessibility & Inclusion
Mobile, low-end Android devices and slow networks are the norm: light pages, large touch targets, readable contrast in sunlight.
