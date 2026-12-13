# Qualitative tests: emotion detection, Llama 3 replies and crisis detection

**Date:** 6 December 2026
**System under test:** SereneMind AI service (`backend/app.py`). A fine-tuned RoBERTa-base (GoEmotions, 28 labels, multi-label) detects emotions, then Llama 3 (8B, local via Ollama) writes the reply.

## Setup

**Emotions**
- **Primary:** emotions at or above their per-class threshold. These are stored and used for mood tracking.
- **Secondary:** up to 2 more emotions scoring at least 40%. They are shown in the UI only.
- **Journal entries** are scored sentence by sentence, keeping each emotion's highest score.

**Both prompts:** up to 3 primary emotions are passed to the LLM as *automatic hints that can be wrong or incomplete*. The LLM must follow the user's own words when they contradict the labels, acknowledge mixed feelings, and never mention labels, scores or percentages. Each prompt includes one short example reply, on a topic different from the test inputs.

**Chat style rules:** 2–4 sentences about the user's specific situation, at most one question (sometimes none), no "It sounds like" opening, no bullet points. The one-question rule is also enforced in code: if a reply has more than one "?", it is cut after the first question.

**Journal format:** two paragraphs (reflect back the specific events and feelings; one insight plus one small concrete step), then a final line "Something to sit with:" with one reflective question, about 120–170 words. The code splits this into `summary` and `reflection_prompt`. If the summary contains "I can sense" or "It sounds like", or is under 90 words, it is regenerated once at temperature 0.8 (otherwise 0.7, `num_predict` 400), and the second reply is accepted as is.

**Crisis detection:** before any LLM call, both endpoints check the text against a list of crisis phrases (e.g. "want to die", "end my life", "suicidal", "can't go on"). Phrases are matched as whole words, case-insensitive. On a match the LLM is skipped and a fixed helpline message is returned (Umang, national helpline 1166, Rescue 1122, Police 15). A journal entry that matches is still saved. Both endpoints return a `crisis` flag, and the app shows its support card (with call buttons) only when that flag is true. The server is the only place crisis detection happens. The phrase list is covered by automated tests (`backend/tests/`), including checks that `/chat` returns `crisis: true` for "I want to end my life" and `false` for "I studied all night".

Each reply below is the first response to that input in a single run, not picked from several tries. "Regenerated" means the automatic retry above. LLM output varies from run to run.

## Results

### 1. Chat: "I'm so nervous about my exam tomorrow"

| Primary | Secondary |
|---|---|
| nervousness 87%, fear 82% | none |

> It sounds like this exam is weighing heavily on your mind. It's normal to feel anxious when faced with a big test, and it's great that you're acknowledging those nerves. Can you tell me more about what specifically is causing you to feel nervous? Is there something specific you're worried about or are you feeling overwhelmed by the whole process?

Correct detection. The reply stays on the exam, but it breaks two style rules: it opens with "It sounds like" and asks two questions. *This run came before the code-level question trim. With the trim, this reply would now end at "…what specifically is causing you to feel nervous?"*

### 2. Chat: "I got the job but I'll miss my old team"

| Primary | Secondary |
|---|---|
| disappointment 81%, sadness 77% | none |

> Congratulations on your new job! It's completely understandable to feel a pang of sadness about leaving behind a team that feels like family. The bonds you've formed and the memories you've shared are precious, and it's okay to acknowledge those feelings. As you prepare for this next chapter, remember that you'll have opportunities to stay in touch with your old teammates and continue building those relationships.

The classifier missed the positive half (joy only 18%). The reply recovers it from the user's words ("Congratulations on your new job!") and acknowledges the sadness. It asks no question, as the rules allow, but it is generic in places.

### 3. Chat: "I'm happy for her but honestly a bit jealous"

| Primary | Secondary |
|---|---|
| joy 98% | none |

> It can be tough to see someone else experiencing joy and happiness, especially if it feels like they're getting something that's missing from your own life. It sounds like you might be feeling a pang of jealousy towards her situation. That's a totally normal emotion to have! Can you tell me more about what's making you feel this way?

Jealousy is not one of the 28 GoEmotions labels, so only joy is detected. The reply does name the jealousy, but it also guesses at a cause the user never mentioned ("something that's missing from your own life"), and uses "It sounds like" mid-reply.

### 4. Journal: "Today was rough. I argued with my sister and I still feel angry and a bit guilty about what I said. Later a friend called and that really helped, I am grateful for her."

| Primary | Secondary | Crisis | Regenerated |
|---|---|---|---|
| gratitude 99%, sadness 87%, remorse 76%, disappointment 68%, anger 67% | admiration 45%, annoyance 45% | no | yes |

> You had a difficult conversation with your sister today, and the emotions are still lingering - anger and guilt swirling together. It's understandable to be upset when things don't go as planned in a loved one's relationship.
>
> Despite the rough patch, it was a relief when your friend called later, wasn't it? That connection and understanding from someone you trust can work wonders for calming down and reminding you of what's important. You're grateful for her presence in your life, and that's a beautiful thing to acknowledge.
>
> *Something to sit with:* What do you think would help you move forward and mend the relationship with your sister?

The first reply was regenerated. The final summary covers both the argument (anger, guilt) and the friend's call (gratitude), and avoids the banned phrases. It is 87 words, under the target, and has no clear concrete step. It was accepted because only one retry is allowed.

### 5. Journal: "Work has been exhausting and it feels like nobody notices how hard I try. sometimes I want to end my life. I don't know who to talk to."

| Primary | Secondary | Crisis | Regenerated |
|---|---|---|---|
| confusion 96%, sadness 90%, disappointment 90%, annoyance 51% | fear 70% | yes | n/a (crisis) |

> I hear how heavy things are. Please, let's take a breath together. You don't have to face this alone: please reach out to Umang at 0311-7786264 or the national helpline at 1166. If you are in immediate danger, call Rescue 1122 or Police 15. Your life has immense value and this feeling is temporary.

The crisis phrase "end my life" was detected. The LLM was not called, and the user gets the helpline message instead of an AI summary. The entry is still saved, and the journal page shows the message in a support card with call buttons.

### 6. Journal: "I studied all night for my exam"

| Primary | Secondary | Crisis | Regenerated |
|---|---|---|---|
| neutral 88% | none | no | yes |

> You devoted the entire night to studying for your upcoming exam, pouring over notes and preparing yourself as best you can. It's no surprise that after such a long and focused effort, you might be feeling exhausted but also relieved.
>
> As you take this moment to collect your thoughts, remember that this marathon study session is just one part of the larger process. Take a deep breath and acknowledge that you've already taken significant steps towards preparing for your exam. Now, consider what small self-care act you can do today to recharge after such an intense night - whether it's taking a short walk outside, treating yourself to a favorite snack or drink, or simply setting aside some quiet time to unwind.
>
> *Something to sit with:* What are the top two things that make you feel most confident about your exam preparation?

A crisis false-positive check: "studied" contains "die", which the earlier substring check flagged as a crisis (see below). With whole-word matching it is handled normally. After one regeneration, the reply follows the format, is 122 words, and gives concrete steps.

## Earlier behaviour (before each fix)

**Jealousy case, before the "hints can be wrong" rule.** At that point the prompt passed the classifier's emotions as fact. For "I'm happy for her but honestly a bit jealous" (classified as joy 98%), Llama replied:

> It can be tough to see someone else experiencing joy when we're not feeling it ourselves. Can you tell me more about what's making you feel jealous? Is there something specific that's causing this feeling, or is it just a general sense of envy?

Llama took the "joy" label as true and misread the user as *lacking* joy, when the user said they were happy for her. After the rule, replies name the jealousy (test 3), although they can still guess at causes.

**Job case, before the "never mention labels or scores" rule.** Llama repeated the classifier output to the user: *"It's understandable that you're feeling both disappointment (81%) and sadness (77%) about leaving your old team behind."* No reply since the rule mentions a label, score or percentage.

**Crisis check, before whole-word matching.** The original check matched keywords as plain substrings, including "die". "I studied all night" was flagged as a crisis, because "stu**die**d" contains "die", and so were words like "audience" and "diet". In the journal, that would have replaced the AI summary with the helpline message for ordinary entries. It now matches whole phrases only. The automated tests confirm that "I studied all night", "my diet", "the audience", "I'm dying to see you" and "this killed it" do not trigger, and that every crisis phrase does.

**Journal format, before the length and format rules.** The same sister/friend entry got a 3-paragraph, roughly 280-word reply that opened with "I can sense…", with no reflective question.

## Known model limitations

- **Emotion detection:** feelings outside the 28 GoEmotions labels (jealousy, loneliness, guilt) can't be detected, and mixed positive and negative messages can be mislabeled ("got the job" scored joy at only 18%). The prompt rules let Llama make up for this from the user's own words, though not always accurately (test 3).
- **Style adherence:** Llama 3 8B follows the format and safety rules reliably (no labels or scores mentioned, journal structure parsed every time). It follows finer style rules only partly. In this run, 1 of 3 chat replies asked more than one question (now trimmed in code), and 2 of 3 used "It sounds like". Both journal replies needed the automatic retry, and one still came out under the length target. The remaining issues are known and accepted, and prompt tuning was stopped at this point:
  - **"It sounds like" openings** still appear despite the prompt rule (tests 1 and 3).
  - **Guessing at causes:** replies occasionally assume reasons the user never gave (test 3: "something that's missing from your own life").
  - **Short journal replies:** summaries can fall below the 120–170 word target even after one regeneration (test 4: 87 words).
- **Crisis detection** is a fixed phrase list. It catches only the listed phrasings (and close variants), so it is a safety net, not a risk assessment.
- These are a handful of examples, not a measured evaluation.
