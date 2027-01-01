"use client";

import { useMemo, useState } from "react";

type Note = {
  title: string;
  cat: string;
  body: string;
  links?: { label: string; url: string }[];
};

// Professional DJ knowledge base — expanded from the Technical Fundamentals
// Handbook. Rules are taught as guidelines; the final test is always the ears.
const NOTES: Note[] = [
  // ── Fundamentals ──────────────────────────────────────────────
  {
    title: "The two-part foundation: BPM + Key",
    cat: "Fundamentals",
    body: `Every clean transition solves two different problems:

• BPM — can the beats physically align? (rhythm)
• Key — can the melodies sit together? (harmony)

Similar BPM + compatible key = easiest start. Similar BPM + distant keys = rhythm works but melody clashes — shorten the overlap or pick another track. Different BPM + compatible key = harmony works but tempo movement shows.

A BPM match never guarantees a good transition — it only aligns pulses. The bass, chords and vocals still have to agree.`,
  },
  {
    title: "The BPM/key decision sequence",
    cat: "Fundamentals",
    body: `Before every blend, run this checklist:

1. BPM difference — is the tempo adjustment comfortable for this genre?
2. Key relationship — only matters if pitched material will overlap
3. Arrangement — will vocals, chords or basslines collide?
4. Preview the overlap section in headphones, not just the intros
5. Make the transition — then trust your ears over the software tags

Do not force a technically possible mix. A different track, a breakdown, or a shorter transition is always a valid answer.`,
  },
  {
    title: "Bars, beats and phrases — the clock of music",
    cat: "Fundamentals",
    body: `Electronic music runs on a grid you must internalize:

• 4 beats = 1 bar. Most club music is 4/4.
• 16 beats = 1 phrase (4 bars) — the standard "sentence"
• 32 beats = 2 phrases — most drops and breakdowns breathe in 32s

At 124 BPM: one beat ≈ 0.48s, 8 beats ≈ 3.9s, 16 beats ≈ 7.7s, 32 beats ≈ 15.5s — a 32-beat phrase passes fast.

Learn to count 1-2-3-4 aloud until phrase boundaries become automatic.`,
  },
  {
    title: "Phase vs tempo: the two halves of beatmatching",
    cat: "Fundamentals",
    body: `Beatmatching has two separate problems:

• Phase — are the beats aligned RIGHT NOW? Fixed by nudging the jog wheel
• Tempo — will they STAY aligned? Fixed by the pitch fader

Beats that line up then drift apart = tempo mismatch. Beats that never lined up = phase problem. Learn to diagnose which one you're hearing — it changes your correction completely.`,
  },
  {
    title: "Cue points and memory cues",
    cat: "Fundamentals",
    body: `Cue points are bookmarks inside a track:

• Memory cue — where the track "starts" for you (first beat of the intro)
• Hot cues — saved positions you jump to instantly: intro, build, drop, breakdown, out

Set hot cues at every phrase boundary and arrangement change. In a live gig you won't have time to hunt — one button press to the drop is the difference between smooth and scrambling.`,
  },
  {
    title: "Reading a track's energy and arrangement",
    cat: "Fundamentals",
    body: `Energy is created by how a track develops over time — BPM is only one ingredient. Listen for:

• Drum density — how many rhythmic elements are active?
• Low-end pressure — kick and bass weight
• Arrangement density — layers entering or leaving
• Dynamic contrast — how big is the breakdown-to-drop jump?
• Vocal character — does it invite singing or drive movement?

Mark where the track changes character. A DJ who knows when the drop arrives never covers it with a new track by accident.`,
  },

  // ── Beatmatching ──────────────────────────────────────────────
  {
    title: "Tempo control: the manual workflow",
    cat: "Beatmatching",
    body: `The reliable beatmatching sequence:

1. Load the incoming track, set a cue before its first useful beat
2. Outgoing track in the room, incoming in headphones
3. Estimate: is it faster or slower?
4. Pitch fader for the broad correction
5. Jog wheel to align the phase
6. Listen for drift over several bars — fix tempo, don't keep nudging
7. Start the transition on a phrase boundary

A 124→126 BPM change is ~1.6% — usually modest. Big changes make vocals and drums sound unnatural unless key lock/master tempo saves them.`,
  },
  {
    title: "The 4-on-the-floor anchor",
    cat: "Beatmatching",
    body: `Four-on-the-floor = a kick on every beat (count 1-2-3-4, kick on all four). House, techno, disco — the regular kick is your alignment anchor.

Aligned kicks = one strong pulse. Slightly off = a flam, double hit or wobbly low end. That wobble is your cue to nudge.

Not every track has this pattern — broken beats, shuffled rhythms, live drumming. Find the underlying pulse and confirm with snare, clap or hats instead.`,
  },
  {
    title: "Phrase structure: why mixes breathe",
    cat: "Beatmatching",
    body: `Tracks are built in repeating blocks — usually 8, 16 or 32 beats, but it varies by genre. Don't assume a fixed template.

Mix at phrase boundaries: begin the blend at the top of a phrase, not mid-sentence — that's why tracks "lock" and bad mixes feel rushed.

New layer, fill, crash or breakdown usually lands at a phrase end. Cue points should mark those moments.`,
  },
  {
    title: "BPM is not energy",
    cat: "Beatmatching",
    body: `Tempo describes beat speed; energy describes perceived intensity. A 128 BPM ambient track can feel slower than a 122 BPM banger with heavy kick, driving bass and a familiar hook.

Use BPM to manage the physical transition. Use arrangement and perceived energy to decide whether the next track raises, maintains or reduces intensity.

A set can rise in energy without steadily climbing BPM — sometimes a slight tempo decrease with the right groove is the best choice.`,
  },
  {
    title: "Beat grids can be wrong",
    cat: "Beatmatching",
    body: `Software BPM/key analysis is an estimate — it fails on live drummers, older recordings, tempo changes and odd meters.

If waveforms look aligned but sound wrong, suspect the grid. Fix beatgrids manually before the gig — beatmatching to a wrong grid is worse than beatmatching by ear.`,
  },
  {
    title: "Time signatures and feels beyond 4/4",
    cat: "Beatmatching",
    body: `Not all music is 4/4. Waltzes and afro/latin tracks run 3/4 or 6/8 — the bar math changes completely.

Half-time and double-time feels also shift where phrases land: a groove counted at 70 feels half-time but may run 140. Identify the pulse that makes musical sense for YOUR transition.

Syncopated kicks and broken beats need a different anchor — use the snare or clap to confirm alignment.`,
  },
  {
    title: "Sync: tool or crutch?",
    cat: "Beatmatching",
    body: `Sync locks tempo and phase instantly — a lifesaver for learning and for live recovery. But pitch-fader beatmatching by ear keeps your skills honest and impresses a room.

The pro approach: beatmatch manually as your default, use Sync when you must (requests, surprises, equipment issues). A DJ who never uses Sync but couldn't survive without it is still a hobbyist.`,
  },
  {
    title: "Pitch fader and tempo range",
    cat: "Beatmatching",
    body: `The pitch fader changes playback speed. A wider range (e.g. ±16%) allows bigger adjustments but makes small corrections harder to control; a narrow range gives finer control for tracks already close in tempo.

Key Lock / Master Tempo preserves pitch while changing tempo — useful, but extreme changes create artifacts. Compare with it on and off; don't assume one setting is always best.`,
  },

  // ── Harmonic ──────────────────────────────────────────────────
  {
    title: "The Camelot Wheel — harmonic mixing",
    cat: "Harmonic",
    body: `Every key maps to a Camelot code: 'A' = minor keys, 'B' = major keys.

• Same code — 8A into 8A: safest, usually stable
• Adjacent same letter — 8A into 7A or 9A: nearby, commonly compatible
• Same number, other letter — 8A into 8B: relative major/minor (same notes)
• Wheel moves like +7 — 8A into 3A: deliberate tonal shift, listen carefully

The wheel is a guide, not a guarantee — key tags can be wrong and arrangements decide whether harmony is even exposed.`,
  },
  {
    title: "Music theory in 60 seconds",
    cat: "Harmonic",
    body: `You don't need sheet music — just these ideas:

• Major keys sound bright, minor keys dark
• Relative major/minor share the same notes (8A ↔ 8B) — that's why they always mix
• Up a fifth (+7 on wheel) tends to lift; down releases
• Tension → resolution: a track ending on its root "lands" cleanly

That's ~90% of what harmonic mixing actually is.`,
  },
  {
    title: "Hearing key through the bassline",
    cat: "Harmonic",
    body: `The bassline often reveals the tonal centre — it repeats the root note. But the FIRST bass note isn't always the key (inversions, passing notes, modulations exist).

Listen where the bass is clear and melody isn't busy. Hum the note that feels like "home". Compare with a keyboard if you have one.

Low-volume A/B testing helps focus on harmony — but volume alone doesn't prove keys match; bass can mask clashes. Check the melodic elements too.`,
  },
  {
    title: "The +7 move — an option, not a rule",
    cat: "Harmonic",
    body: `Moving 7 positions on the wheel (8A → 3A, a fifth up) can create a sense of lift — but the effect depends on melody, chords, bass movement and context.

Treat it as a creative choice: try a short overlap first. If the new track feels brighter or more urgent, the move supports the moment. If it feels awkward, don't force it because the wheel suggested it.

Line the harmonic shift up with a build or drop — that's when it actually lands.`,
  },
  {
    title: "When rules break — and when they don't",
    cat: "Harmonic",
    body: `Strictly check key when melodies, chords or vocals will overlap for a while.

Melodic house, progressive and vocal tracks punish clashes instantly. Minimal techno and percussion-led tracks expose harmony less — a short drum-focused blend can work even with distant keys.

Shorter overlaps and drum-only sections reduce clash risk. And remember: intentional tension can be musical — a controlled "wrong" note can create excitement. The goal is a transition that sounds RIGHT, not mathematically safe.`,
  },
  {
    title: "Key detection can be wrong too",
    cat: "Harmonic",
    body: `Automated key detection confuses relative major/minor and struggles with tracks that modulate mid-song.

For peak-time records, verify by ear: hum each bassline's home note. If two "8A" tracks fight, a tag is lying — fix it in your crate before the gig.`,
  },

  // ── Transitions & technique ───────────────────────────────────
  {
    title: "Gain staging: levels before loudness",
    cat: "Transitions",
    body: `Trim/gain sets incoming level, channel fader controls blend amount, master sets overall output — different jobs, not interchangeable.

Before blending, compare PERCEIVED loudness by ear — a heavily mastered track sounds louder than a dynamic one at the same meter reading. Set trim for a healthy level, bring the fader up gradually, watch the master meter.

Headroom = space below clipping. If the master clips, turning down after the fact doesn't undo the distortion — fix it earlier in the chain.`,
  },
  {
    title: "EQ: solve the actual conflict",
    cat: "Transitions",
    body: `EQ bands: Low = kick/bass/sub. Mid = vocals/synths/body. High = hats/air/clarity.

Common technique — the low-frequency handover: reduce the incoming track's lows while introducing it, then swap low ends at a phrase boundary so two kicks never compete.

Avoid fixed rules like "always cut 200–400Hz" — that range holds warmth too. Cut only the frequency where you actually hear the fight, and return EQ to neutral after each transition.`,
  },
  {
    title: "Filters, echo and delay — with control",
    cat: "Transitions",
    body: `High-pass thins the outgoing track; low-pass darkens it into the exit. Filter sweeps signal "something is changing" without dropping energy.

Echo/delay repeats a sound — a final vocal word or stab becomes a tail covering the gap. Sync delay time to beats or bars so repeats sit inside the groove.

Effects should support structure, not hide timing mistakes — a good transition still works with effects off. Don't assume every echo needs 2–4 bars; match the tail to tempo and context.`,
  },
  {
    title: "Loop transitions and acapella layering",
    cat: "Transitions",
    body: `Loops are surgical tools:

• Loop outgoing drums while the incoming track builds — extends your blend window
• Loop a breakdown and layer an acapella — instant edit
• Exit loops "park" a track while you handle a request

Reverb can soften an ending but too much blurs rhythm. Flangers, phasers, slip-loops are creative extras — master clean transitions first.`,
  },
  {
    title: "Back-to-back and drop mixing",
    cat: "Transitions",
    body: `Back-to-back: two DJs trade tracks every phrase or drop — each brings the other in on their phrase. Needs trust and counting.

Drop mixing: swap exactly on the incoming track's drop — high risk, high reward. Only with tracks you know cold; a missed drop on a packed floor is unforgiving.

Build up to both slowly — start with clean phrase handoffs before attempting live drop swaps.`,
  },
  {
    title: "Emergency transitions and recovery",
    cat: "Transitions",
    body: `When things go wrong mid-gig:

• Track ends early → echo out, hit a hot cue, ride silence into the next track
• Wrong song loads → kill it fast — don't let the crowd hear it twice
• Beatgrid wrong → ignore sync, beatmatch by ear or cut on a phrase
• Deck/laptop fails → move everything to one source, keep music moving
• Track won't load/corrupt → skip immediately, never debug in front of a crowd

Rule one: never leave silence. A rough transition beats dead air every time.`,
  },
  {
    title: "Mixing across genres and time signatures",
    cat: "Transitions",
    body: `Genre-hopping is a pro skill: afro/latin 3/4 or 6/8, half-time techno, live-drummed tracks — each has a different pulse.

Identify the meter and the felt pulse first. When rhythms genuinely can't align, use arrangement instead: blend during a breakdown, use echo-outs, or let one track's drums carry while the other's melodic elements layer on top.`,
  },

  // ── Selection & library ───────────────────────────────────────
  {
    title: "Crate digging: tracks have roles",
    cat: "Selection",
    body: `A useful track isn't just a banger — it's a track that gives you options for entering, developing or leaving a section.

Ask of every track: clean intro? blendable outro? where does the hook enter? breakdown window? key fit? can it maintain/raise/reduce energy? does it add a new texture?

Build crates by FUNCTION: warm-up grooves, vocal records, percussion tools, peak-time, breakdowns, bridges, closers. Short notes like "clean 32-beat intro" or "mix out before breakdown" make tracks gig-ready.`,
  },
  {
    title: "Intro and outro shapes — the mixing surface",
    cat: "Selection",
    body: `The mixing surface is where another track can enter or leave without damage:

Drum-only intro → long clean blend. Filtered intro → short deliberate entry. Vocal intro → competing vocals, use EQ. Atmospheric intro → needs the beat established first. Immediate hook → short mixes only.

Outros: drums-only, loop, filter fade, echo tail = easy exits. Abrupt endings need a loop, echo or quick cut.

Tag tracks: "easy in", "easy out", "vocal intro", "needs careful phrasing".`,
  },
  {
    title: "Variety, repetition and the three-track idea",
    cat: "Selection",
    body: `Same BPM ≠ repetitive. Repetition is the problem only when tracks share energy, rhythm, texture, mood AND character for too long.

Create variety by: changing the groove at similar tempo, alternating vocal/instrumental, different percussion textures, familiar vs unfamiliar records, mood and density shifts.

Three same-BPM tracks work fine if each contributes something different. Choose records for their ROLE in the set, not because they share a number.`,
  },
  {
    title: "Library organization and backups",
    cat: "Selection",
    body: `A gig-ready library is findable in seconds:

• Organize by genre, BPM range, key, energy — your BPM folders already do part of this
• Crates per event type: warm-up, peak-time, requests, clean edits
• Tag intros/outros/drops and set cue points during prep, not mid-gig
• TWO backups: music folder AND software library database on separate drives
• Rekordbox/Serato/VDJ use different export formats — export to the right one

A dead laptop shouldn't mean starting your preparation over.`,
  },
  {
    title: "Audio formats: know what you're playing",
    cat: "Selection",
    body: `Formats matter:

• MP3 — lossy; 320kbps is decent, lower risks harshness on big systems
• WAV/AIFF — uncompressed, maximum fidelity, big files
• FLAC — lossless but compressed — best of both worlds
• AAC — lossy, streaming standard

Sample rate (44.1/48kHz) and bit depth (16/24-bit) affect headroom and clarity. Converting a bad MP3 to WAV does NOT restore lost quality — you can't unbake the cake.`,
  },
  {
    title: "Versions, edits and radio vs club",
    cat: "Selection",
    body: `One song exists as radio edit, club mix, extended mix, instrumental, acapella — different arrangements entirely.

Cue points set on a club mix may land wrong on the radio edit. Know which version you're playing.

Weddings, corporate and radio need clean edits; clubs want the dirtiest version. Prepare both BEFORE the gig — checking versions mid-set wastes precious transition time.`,
  },

  // ── Crowd & events ────────────────────────────────────────────
  {
    title: "Reading the crowd — patterns, not gestures",
    cat: "Crowd",
    body: `No single signal is truth — read patterns:

• Dancing intensity — are more people moving and staying?
• Engagement — singing along, reacting to drops?
• Room movement — arriving, leaving the floor, drifting to the bar?
• Requests — one person's taste or a shared preference?

Hands up and phone lights show excitement but aren't universal — some crowds dance quietly. Talking over music could mean it's too loud OR the selection isn't landing. Read several signals together.`,
  },
  {
    title: "Pocket tracks and recovering a weak pick",
    cat: "Crowd",
    body: `Keep 3–4 flexible "pocket tracks" ready: familiar records, groove tools, singalongs, percussion bridges, a genre-hop option. They're how you pivot when the room shifts.

If a track doesn't connect: don't panic. Find a clean exit point, transition deliberately, move toward something with clearer audience connection. Recovery should sound intentional, not like an apology.

Don't abandon your plan after every request — weigh the event brief, audience, current energy and fit.`,
  },
  {
    title: "The energy arc of a set",
    cat: "Crowd",
    body: `A set is a story: warm-up (low pressure, comfortable tempos) → build (rising intensity, stronger hooks) → peak (biggest records) → breather (contrast that makes the next peak hit harder) → closing (satisfying resolution).

Energy can rise, fall and rise again. A breather isn't weakness — it's what makes peaks powerful.

BUT: no fixed timing rules. A short festival slot may need fast energy; a long warm-up needs restraint. Match the arc to the event, duration and crowd in front of you.`,
  },
  {
    title: "Handling requests like a pro",
    cat: "Crowd",
    body: `Requests are part of the job:

• Accept what fits current energy; queue or decline politely what doesn't
• Don't have it or it clashes? Say so or play something adjacent — never fake a bad blend
• Weddings/private events: requests ARE the job — their song matters more than your taste
• Acknowledge, decide, move on — one bad request shouldn't kill your flow`,
  },
  {
    title: "Event types change the job",
    cat: "Crowd",
    body: `Same skills, different job:

• Nightclub — continuous peak energy, requests, seamless transitions
• Wedding — processional, first dance, cultural songs, announcements, strict timing
• Corporate — background-appropriate music, brand-safe, schedule-driven
• Festival/outdoor — stage coordination, sound checks, high energy
• Private party — requests, age-appropriate, crowd interaction
• Radio — clean edits, talk-overs, timing discipline

Prep for the event type first, the music second.`,
  },

  // ── Equipment & sound ─────────────────────────────────────────
  {
    title: "Know the booth before you play",
    cat: "Equipment",
    body: `Every venue's setup differs — CDJs, controllers, turntables, different mixers. Before the gig:

• Confirm what equipment you'll get (ask the organizer)
• Practice on the actual setup if possible — jog wheels, layouts, functions vary
• Locate channel EQs, filters, crossfader curve and booth/headphone cues instantly

A controller you know deeply beats club gear you've never touched. Arrive early when you can.`,
  },
  {
    title: "Mixer channels and the crossfader",
    cat: "Equipment",
    body: `The channel strip is your instrument:

• Trim/gain — incoming level (set FIRST, before EQ)
• EQ — low/mid/high per channel
• Filter — sweep FX where supported
• Channel fader — per-deck volume
• Crossfader — deck-to-deck transition; its curve (cut vs smooth) changes blend feel

Learn one mixer deeply — every other mixer becomes readable in minutes.`,
  },
  {
    title: "Headphones and the split-focus skill",
    cat: "Equipment",
    body: `One ear on the cued track, one ear on the room/master — this split focus is THE core DJ skill.

• Beatmatch in headphones until locked, then verify in the room
• Keep headphone volume moderate — you're already inside loud sound
• Use the booth monitor if available to hear what the crowd hears
• Cue with confidence — hesitating on the cue point is audible to the room`,
  },
  {
    title: "USB drives: your instrument's memory",
    cat: "Equipment",
    body: `Your music lives on USB — treat it like gear:

• USB 3.0 drives from reputable brands (SanDisk, Samsung, Kingston)
• Format per your software's spec (usually exFAT)
• ALWAYS a second backup drive with the same library
• Export to the right format for your software (rekordbox/Serato/VDJ differ)
• Label clearly: MAIN, BACKUP, WARMUP SETS`,
  },

  // ── Sound engineering ─────────────────────────────────────────
  {
    title: "Sound engineering basics",
    cat: "Sound",
    body: `You don't need to be an engineer, but understand the chain:

• Gain staging — clean levels at every stage, headroom before the master
• Clipping — signal past 0dB = harsh digital distortion; turning down the channel AFTER clipping doesn't fix it, reduce earlier
• Frequencies — bass (energy/weight), mids (presence/vocals), highs (air/clarity)
• Connections — XLR (balanced, pro), RCA (unbalanced), TRS, USB

Clean moderate signal beats loud distorted signal every time.`,
  },
  {
    title: "Feedback and soundcheck discipline",
    cat: "Sound",
    body: `Mic feedback = the mic hears its own amplified sound in a loop — that terrible squeal.

• Mic close to your mouth, aimed away from speakers and monitors
• During soundcheck, raise mic gain slowly to just-before-feedback, then back off
• Announce only when mic is live and music is controlled
• Watch master levels during the set — a sudden loudness jump at a drop surprises the room AND the sound engineer`,
  },
  {
    title: "Loudness vs meters: trust your ears",
    cat: "Sound",
    body: `Perceived loudness ≠ meter position. A dense mastered track can sit louder than a dynamic one at the same reading.

Use meters to prevent overload — never to judge musical balance. Watch for the drop: intros and drops of the SAME track can have very different loudness. Recheck levels when the incoming track hits its drop.

If it sounds too loud but meters are fine, the problem is arrangement density — not a number you can fix with a knob.`,
  },

  // ── Software ──────────────────────────────────────────────────
  {
    title: "DJ software landscape",
    cat: "Software",
    body: `The main platforms:

• Rekordbox — club standard (most CDJs run it)
• Serato DJ Pro — controllers and turntables
• Traktor Pro — strong effects suite
• VirtualDJ — free/cheap, huge controller support
• Engine DJ — Denon ecosystem

Same job everywhere: crates, waveforms, beatgrids, hot cues. Learn one deeply and the rest are a weekend of adjustment.`,
  },
  {
    title: "Waveforms, beatgrids and cue discipline",
    cat: "Software",
    body: `The waveform is your map; the beatgrid is your timing.

• Beatgrid lines should sit exactly on the kicks — verify on every track you'll play
• Waveform colors = frequency: red lows, green mids, blue highs — read arrangement at a glance
• Memory cues + hot cues live on the waveform — set them during prep
• Export USB in your software's format and test it loads before the gig

Time fixing grids at home = time not fumbling live.`,
  },
  {
    title: "Recording sets and library backups",
    cat: "Software",
    body: `Record every gig — it's your portfolio, learning material and proof of work.

Back up BOTH: the music files AND the software's crate/playlist/cue database. A laptop crash shouldn't erase months of cue-point work.

Keep a recovery kit: backup USB, offline installer, license files.`,
  },

  // ── Mic & announcements ───────────────────────────────────────
  {
    title: "Microphone technique",
    cat: "Mic & MC",
    body: `Speaking over a PA is a skill:

• Mic close to your mouth — quality comes from proximity, not volume
• Speak slightly slower and clearer than normal — the PA handles loudness
• Announce during breakdowns or between tracks — never over a peak
• Clip lapel mics securely — a mic falling mid-introduction is unprofessional
• If using wireless, check battery before the event — dead mic mid-speech is a classic gig-killer`,
  },
  {
    title: "Announcements and introductions",
    cat: "Mic & MC",
    body: `At events you'll speak more than you mix:

• Introduce performers and celebrants — get names right, rehearse hard names
• Keep announcements short — the crowd came for music
• Coordinate with MC/event organizer — who speaks when
• Weddings: processional, first dance, parent dances — timing is everything
• Know when NOT to speak — silence before a big drop is powerful`,
  },

  // ── Gig preparation ───────────────────────────────────────────
  {
    title: "The pre-gig checklist",
    cat: "Gig Prep",
    body: `MUSIC: event type confirmed, audience expected, playlists + backups ready, BPM/keys/grids verified, all files play, clean edits prepared

EQUIPMENT: controller/decks tested, headphones + mic work, two backup drives, cables and adapters packed, laptop + charger

VENUE: arrival + set times confirmed, booth setup known, power/connections checked, event schedule clear

A checklist turns "hope it works" into "it will work".`,
  },
  {
    title: "Troubleshooting on the fly",
    cat: "Gig Prep",
    body: `Things will break. Have answers:

• Laptop freezes → switch to backup drive/software
• USB not reading → another port, another drive, re-seat it
• No sound → channel assignment, trim, crossfader side, master level
• Power cut → battery backup if available; know if booth has UPS
• Corrupt track → skip it — never debug files in front of a crowd

The best DJs aren't the ones who never fail — they're the ones who recover invisibly.`,
  },
  {
    title: "Professional conduct",
    cat: "Gig Prep",
    body: `Your reputation is your business:

• Arrive early, dress for the event
• Confirm details in writing — set times, payment, music direction
• Stick to the agreed schedule — over-running is unprofessional
• No explicit music where it doesn't belong
• Protect your hearing — you can't DJ if you go deaf
• Follow up after the gig: thank them, ask for feedback`,
  },

  // ── Health & business ─────────────────────────────────────────
  {
    title: "Hearing protection",
    cat: "Health",
    body: `DJs face hours of amplified sound — hearing damage is cumulative and permanent.

• Musician's earplugs (flat-response, not foam) — cut volume without muffling
• Moderate headphone monitoring levels
• Quiet breaks during long sets
• Position away from direct speaker blast where possible

The WHO recommends hearing protection at entertainment venues. Your ears are your career — protect them like the instruments they are.`,
  },
  {
    title: "DJ business basics",
    cat: "Business",
    body: `The mixing is half the job:

• Price by event type, duration and experience — charge for prep time too
• Deposits are standard — never play for free "for exposure"
• Contracts protect both sides: timing, payment, cancellation, music direction
• Portfolio = recorded sets, photos, testimonials from every gig
• Network with promoters, venues and DJs — most bookings come from relationships`,
  },
  {
    title: "Copyright and licensing",
    cat: "Business",
    body: `Owning a file does NOT grant public-performance rights.

• Performance rights are separate from owning the recording
• In Uganda, UPRS (uprs.go.ug) licenses public music use — venues, mobile DJs, establishments
• Ask the organizer who handles event licensing — often the venue's job, but confirm in writing
• Never distribute your library — sharing tracks is infringement
• Source legitimately: Beatport, Bandcamp, licensed DJ pools`,
  },
  {
    title: "MP3 Juice — free track source",
    cat: "Sources",
    body: `A free source for finding and downloading tracks to build your library.

• Search by song name or artist, then pick the version you want
• Download clean MP3s, then upload to your library here for BPM/key analysis
• Always verify BPM and key after upload — analysis is an estimate
• Check the file plays correctly before gig day`,
    links: [{ label: "v1.mp3juice.sc", url: "https://v1.mp3juice.sc/" }],
  },
];

const CATEGORIES = ["All", ...Array.from(new Set(NOTES.map((n) => n.cat)))];

// Per-category accent colors for tags and card edges.
const CAT_COLORS: Record<string, { chip: string; card: string; dot: string }> = {
  Fundamentals: {
    chip: "bg-sky-500/15 text-sky-400",
    card: "border-sky-500/25",
    dot: "bg-sky-400",
  },
  Beatmatching: {
    chip: "bg-emerald-500/15 text-emerald-400",
    card: "border-emerald-500/25",
    dot: "bg-emerald-400",
  },
  Harmonic: {
    chip: "bg-violet-500/15 text-violet-400",
    card: "border-violet-500/25",
    dot: "bg-violet-400",
  },
  Transitions: {
    chip: "bg-amber-500/15 text-amber-400",
    card: "border-amber-500/25",
    dot: "bg-amber-400",
  },
  Selection: {
    chip: "bg-cyan-500/15 text-cyan-400",
    card: "border-cyan-500/25",
    dot: "bg-cyan-400",
  },
  Crowd: {
    chip: "bg-rose-500/15 text-rose-400",
    card: "border-rose-500/25",
    dot: "bg-rose-400",
  },
  Equipment: {
    chip: "bg-orange-500/15 text-orange-400",
    card: "border-orange-500/25",
    dot: "bg-orange-400",
  },
  Sound: {
    chip: "bg-fuchsia-500/15 text-fuchsia-400",
    card: "border-fuchsia-500/25",
    dot: "bg-fuchsia-400",
  },
  Software: {
    chip: "bg-blue-500/15 text-blue-400",
    card: "border-blue-500/25",
    dot: "bg-blue-400",
  },
  "Mic & MC": {
    chip: "bg-lime-500/15 text-lime-400",
    card: "border-lime-500/25",
    dot: "bg-lime-400",
  },
  "Gig Prep": {
    chip: "bg-teal-500/15 text-teal-400",
    card: "border-teal-500/25",
    dot: "bg-teal-400",
  },
  Health: {
    chip: "bg-red-500/15 text-red-400",
    card: "border-red-500/25",
    dot: "bg-red-400",
  },
  Business: {
    chip: "bg-yellow-500/15 text-yellow-400",
    card: "border-yellow-500/25",
    dot: "bg-yellow-400",
  },
  Sources: {
    chip: "bg-indigo-500/15 text-indigo-400",
    card: "border-indigo-500/25",
    dot: "bg-indigo-400",
  },
};

const FALLBACK_COLOR = {
  chip: "bg-primary/10 text-primary",
  card: "border-border/60",
  dot: "bg-primary",
};

export default function NotesContent() {
  const [cat, setCat] = useState("All");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const catCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of NOTES) m.set(n.cat, (m.get(n.cat) ?? 0) + 1);
    return m;
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NOTES.filter((n) => {
      if (cat !== "All" && n.cat !== cat) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.cat.toLowerCase().includes(q)
      );
    });
  }, [cat, query]);

  const toggleExpanded = (title: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  return (
    <main className="flex h-full w-full flex-col overflow-y-auto panel-scroll scrollbar-thin">
      <div className="w-full flex-1 px-4 py-6 sm:px-8">
        {/* Header */}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-bold">DJ Handbook</h2>
              <p className="text-xs text-muted-foreground">
                {NOTES.length} guides · fundamentals to festival mainstage
              </p>
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search guides…"
              className="w-full rounded-xl border border-border/50 bg-muted/40 py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 outline-none transition-all focus:border-primary/60 focus:bg-muted/70"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* Category tabs */}
        <div className="scrollbar-hide mb-5 flex gap-1.5 overflow-x-auto pb-1">
          <button
            onClick={() => setCat("All")}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              cat === "All"
                ? "bg-primary text-primary-foreground"
                : "border border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
            }`}
          >
            All <span className="ml-1 opacity-60">{NOTES.length}</span>
          </button>
          {CATEGORIES.filter((c) => c !== "All").map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                cat === c
                  ? "bg-primary text-primary-foreground"
                  : "border border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              {c} <span className="ml-1 opacity-60">{catCounts.get(c) ?? 0}</span>
            </button>
          ))}
        </div>

        {visible.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm font-semibold text-foreground">No guides found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try a different search or category.
            </p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {visible.map((note) => {
            const colors = CAT_COLORS[note.cat] ?? FALLBACK_COLOR;
            const isOpen = expanded.has(note.title);
            const isLong = note.body.length > 320;
            return (
            <article
              key={note.title}
              className={`flex flex-col rounded-2xl border bg-card/60 p-5 transition-colors hover:bg-card ${colors.card}`}
            >
              <div className="mb-2 flex items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${colors.chip}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${colors.dot}`} />
                  {note.cat}
                </span>
                <h3 className="text-sm font-bold text-foreground">{note.title}</h3>
              </div>
              <p
                className={`whitespace-pre-wrap text-sm leading-relaxed text-foreground/90 ${
                  !isOpen && isLong ? "line-clamp-6" : ""
                }`}
              >
                {note.body}
              </p>
              {(isLong || (note.links && note.links.length > 0)) && (
                <div className="mt-auto pt-3">
                  {isLong && (
                    <button
                      onClick={() => toggleExpanded(note.title)}
                      className="mb-2 text-xs font-semibold text-primary transition-colors hover:text-primary/80"
                    >
                      {isOpen ? "Show less" : "Read more"}
                    </button>
                  )}
                  {note.links && note.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {note.links.map((l) => (
                        <a
                          key={l.url}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-400 transition-colors hover:bg-indigo-500/20"
                        >
                          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                          </svg>
                          {l.label}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
