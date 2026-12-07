# Meridian Labs · Slack + standup export · Harbor Ops Rollout

*Fictional data. Exported today. Timestamps are `[D-n HH:MM]` = n days ago, local time; `D0` = today. The export was taken at 10:00 on D0.*

Channels: `#harbor-ops` (project-wide) · `#harbor-data` (pipeline and modelling) · `#random` · then the async standup notes.

---

## #harbor-ops

- **[D-9 09:05] Ana Ríos** (o01): Kicking off Harbor Ops Rollout officially 🚢 Two phases: **Phase 1 "Data foundation"** (get the shipment data in and trustworthy) and **Phase 2 "Operator app"** (the berth planning app the operators will actually use). Project-wide stuff here, pipeline chatter in #harbor-data please.
- **[D-9 09:20] Lucas Weber** (o02): I'll set up the project workspace: repo, environments, access requests.
- **[D-8 16:40] Lucas Weber** (o03): Project workspace is set up, all access requests approved. Shout if something's missing.
- **[D-7 10:02] Ana Ríos** (o04): Customer call this afternoon on the data contract. Will report back.
- **[D-7 10:15] Amara Okafor** (o05): Can I listen in?
- **[D-7 10:16] Ana Ríos** (o06): Sure, invite sent.
- **[D-6 15:30] Ana Ríos** (o07): Data contract agreed with the customer 🎉 Signed copy: https://drive.example.com/harbor/data-contract-v3
- **[D-6 15:33] Kenji Sato** (o08): nice, that unblocks the feed mapping
- **[D-5 11:00] Lucas Weber** (o09): Heads up: arrival times are off by an hour for some ports. Time zone bug in the arrival times, I'm on it.
- **[D-3 09:40] Ana Ríos** (o10): Starting to draft the Phase 2 plan together with the customer. First pass by end of week.
- **[D-2 14:05] Amara Okafor** (o11): Did Lucas's time zone fix go in? Arrival times on my mockups look right now.
- **[D-2 14:20] Kenji Sato** (o12): I think he merged it?
- **[D-2 14:31] Ana Ríos** (o13): Actually no, that's still in progress as far as I know. Nothing merged on his side. Your mockups use the sample file, which has none of the affected ports.
- **[D-1 17:10] Ana Ríos** (o14): Phase 2 plan draft is with the customer for comments. I'm still working through it with them; once it's settled I'll run the Phase 2 kickoff.
- **[D-1 17:12] Amara Okafor** (o15): Count me in for the kickoff, I'll bring the berth screen flows.
- **[D0 08:50] Ana Ríos** (o16): @Lucas can you ping me when you're back online? Want to know where the time zone thing stands.

## #harbor-data

- **[D-7 09:30] Kenji Sato** (d01): Starting on ingesting the shipment feed.
- **[D-6 11:15] Amara Okafor** (d02): Starting the data model for vessels and berths.
- **[D-6 18:02] Kenji Sato** (d03): feed mapping done now that the contract is in, first full load running tonight
- **[D-5 10:12] Kenji Sato** (d04): Shipment feed ingest is done ✅ daily load is running. Data quality checks are up next for me.
- **[D-4 09:05] Kenji Sato** (d05): Starting the data quality checks on the feed (nulls, duplicate shipment IDs, unknown berth codes).
- **[D-4 11:30] Amara Okafor** (d06): Vessels and berths model is done.
- **[D-4 11:48] Kenji Sato** (d07): the berth table still has the duplicate berths though?
- **[D-4 12:02] Amara Okafor** (d08): ah right, actually that's still in progress. Need to merge the duplicate berths first.
- **[D-4 16:45] Amara Okafor** (d09): OK, now really done: modelling vessels and berths finished, duplicates merged.
- **[D-3 10:00] Amara Okafor** (d10): Moving over to Phase 2: designing the berth planning screen. Sketches in the shared drive.
- **[D-2 17:20] Kenji Sato** (d11): Data quality checks are built and run on every load. 3 rules fail on old data, expected.
- **[D-1 09:15] Kenji Sato** (d12): Starting the backfill of 2025 shipments, the last Phase 1 piece on my side. Will take a couple of days.
- **[D-1 15:00] Amara Okafor** (d13): After the screen design I want to run a usability test with two operators. @Ana can you ask the customer for two names?
- **[D-1 15:04] Ana Ríos** (d14): Will ask on my next call.
- **[D0 09:00] Kenji Sato** (d15): Backfill is ~40% through. Once it's done I'll expose a shipments API for the operator app so Amara's screen has real data.
- **[D0 09:05] Amara Okafor** (d16): 🙌

## #random

- **[D-8 12:30] Amara Okafor** (r01): lunch? the noodle place reopened
- **[D-8 12:31] Kenji Sato** (r02): in
- **[D-6 08:55] Lucas Weber** (r03): anyone have a spare laptop charger at the office?
- **[D-5 08:40] Lucas Weber** (r04): found one, never mind
- **[D-3 13:10] Ana Ríos** (r05): Piece on winter port congestion if anyone's curious: https://news.example.org/ports-winter
- **[D-2 12:45] Kenji Sato** (r06): lunch run, anyone?
- **[D-2 12:46] Amara Okafor** (r07): can't, design review
- **[D-1 18:30] Amara Okafor** (r08): office plants watered, you're welcome
- **[D0 08:30] Kenji Sato** (r09): coffee machine on floor 2 is broken again

## Standup notes (async doc, one line each)

| Day | Ana Ríos | Kenji Sato | Amara Okafor | Lucas Weber |
|---|---|---|---|---|
| D-8 (s08) | prep for data contract call | reading the feed docs | onboarding, domain reading | workspace, done today |
| D-7 (s07) | data contract call | shipment feed ingest | out (dentist) | access tickets, small fixes |
| D-6 (s06) | contract agreed! | feed ingest, mapping | vessel/berth model | triaging open bugs |
| D-5 (s05) | thinking about Phase 2 | ingest done, DQ next | model | time zone bug in arrival times |
| D-4 (s04) | customer emails | data quality checks | model done (after the duplicate fix) | *(no update)* |
| D-3 (s03) | drafting Phase 2 plan w/ customer | DQ checks | berth planning screen | *(no update)* |
| D-2 (s02) | Phase 2 plan | DQ checks done | screen design | *(no update)* |
| D-1 (s01) | plan draft out to customer; kickoff after | started 2025 backfill | screen; usability test after | *(no update)* |
| D0 (s00) | still on Phase 2 plan with customer | backfill; then shipments API | screen design | *(no update)* |

---

## FACILITATOR ONLY: answer key (cut or fold this section before handing out)

Correct answers equal the C-07 seed (SPEC §6 GC-01, GC-02, GC-03). Accept clear paraphrases of the titles.

**Q1. What did Kenji finish in Phase 1?** (GC-01)
- Ingest shipment feed, done 5 days ago: d04, s05 (start d01; d03 is mapping only, not done)
- Build data quality checks, done 2 days ago: d11, s02 (start d05)
- Wrong if it includes "Backfill 2025 shipments" (still running: d12, d15).

**Q2. What is everyone working on right now?** (GC-02)
- Ana: Draft Phase 2 plan with customer: o10, o14, s00
- Amara: Design berth planning screen: d10, s00
- Kenji: Backfill 2025 shipments: d12, d15, s00
- Lucas: Fix time zone bug in arrival times: o09, s05, correction o13 (still in progress).
- Q2 is correct with these 4 items and their owners. *(Bonus, not scored; record in Notes:)* Lucas's last update was 5 days ago (o09, s05; standup *no update* D-4 to D0), so his status is stale.

**Q3. What is planned next for Phase 2, and by whom?** (GC-03)
- Ana: Run Phase 2 kickoff: o14, s01
- Amara: Usability test with two operators: d13, s01
- Kenji: Expose shipments API for operator app: d15, s00
- Lucas: nothing planned (no message names a next item for him).

Traps: Done items mentioned in passing (Agree data contract with customer: o07; Model vessels and berths: d09; Set up project workspace: o03) are not "now". Amara's d06 "done" was corrected in d08 and only true at d09. Kenji's o12 guess about Lucas's fix was corrected in o13.
