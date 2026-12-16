# A voice assistant that answers within a second: model answer

## 1. Clarify the problem and scope

**What we are designing:** a phone voice assistant that starts speaking within one second of the caller finishing, by streaming speech to text, the answer and text to speech.

**Users and main use cases**

- A caller asks a question; the assistant replies in a natural voice.
- The caller interrupts; the assistant stops and listens.

**Facts from the question**

- 500 caller turns a second at peak, averaging 30%.
- First sound within 1 second; budget $25,000 a day.
- Today each stage waits for the previous one to finish completely.

**Assumptions**

- Speech to text: 300 input tokens (a few seconds of audio), 50 output; $3 / $0.40 per million; 300 ms to first text *(the question's numbers)*.
- Answer: the small model, 1,000 input and 100 output tokens.
- Text to speech: 100 input, 500 output (audio); $0.50 / $1; 200 ms to first audio.

**Out of scope:** telephony itself; transferring to a person (a tool call).

## 2. Define requirements

**Functional requirements**

1. Transcribe speech as it arrives; detect the end of the caller's turn.
2. Generate an answer and speak it as it's written.
3. Stop speaking when the caller interrupts.

**Non-functional requirements**

- **Latency:** first sound within 1 s *(from the question)*.
- **Scale:** 500 turns per second *(from the question)*.
- **Cost:** $25,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Streaming path | 2 + 5 + 20 + 300 + 300 + 200 | 827 ms | Under 1 s. |
| Without streaming | each stage waits for its whole output | ≈ 12.5 s | Today's problem. |
| Turns per day | 500 × 86,400 × 0.3 | 12,960,000 | |
| Speech to text | (300 × $3 + 50 × $0.40) ÷ 1M | $0.00092 | $11,923.20 a day. |
| Answer | (1,000 × $0.10 + 100 × $0.40) ÷ 1M | $0.00014 | $1,814.40. |
| Text to speech | (100 × $0.50 + 500 × $1) ÷ 1M | $0.00055 | $7,128. |
| Total | | $20,865.60 | Under $25,000. |
| Model limits | 500 ÷ 700 | 71% each | |

Prices and speeds are the course's example numbers.

**What this tells us:** streaming every stage is the difference between 0.8 s and 12 s. The small model is chosen for its 300 ms first token as much as for its price.

## 4. Identify the main flows

1. **Listen.** Audio streams over the open connection (Realtime gateway) to the app server, which streams it to speech to text. Partial transcripts arrive continuously.
2. **End of turn.** A short silence plus the transcript's sense of completeness marks the end (about 300 ms of silence).
3. **Answer.** The transcript goes to the small model with streaming on; text arrives word by word.
4. **Speak.** As soon as the first phrase is ready, it goes to text to speech; audio streams back to the caller.
5. **Interrupt.** If the caller speaks while audio plays, playback stops, pending generation is cancelled, and listening resumes.

**Edge cases**

- **The caller pauses mid-sentence:** waiting a little longer for clearly unfinished sentences avoids cutting them off.
- **Background noise:** noise suppression before transcription.
- **A slow stage:** a filler ("Let me check that…") keeps the call natural.

## 5. Define APIs or system interfaces

**WebSocket messages (client ↔ realtime gateway):**

- client → `{ "type": "audio", "chunk": "<20 ms of audio>" }`
- server → `{ "type": "transcript", "text": "what time do you…", "final": false }`
- server → `{ "type": "audio", "chunk": "…" }`, `{ "type": "stop_audio" }` on interruption.

**Internal:** streaming calls to the three models.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Call log | `turn(call_id, n, transcript, answer, timings)` | Audio not stored by default. |
| Metrics | time to first sound per stage | |

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → Load balancer → Realtime gateway → App server → Speech to text → Answer model → Text to speech, all streaming. 827 ms to the first sound.

## 8. Deep-dive into the hardest parts

**The latency budget, stage by stage**

| Stage | Time |
| --- | --- |
| Network and servers | 27 ms |
| End-of-turn detection | (silence wait, overlaps the transcript) |
| Speech to text, first final words | 300 ms |
| Answer, first words | 300 ms |
| Text to speech, first audio | 200 ms |

Each stage starts on the first piece of the previous one, so their *first-piece* times add up, not their total times.

**Interruptions** need a full-duplex connection: the caller's audio keeps flowing while the assistant speaks. That's why calls stay on a Realtime gateway rather than request-response.

**Alternative:** a single speech-to-speech model that hears and speaks directly. Lower latency and more natural, but harder to control, check and log.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Small model:** fast and cheap; for hard questions, hand over to a person.
- **Streaming:** more complex code, far lower latency.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| A model slow | A filler phrase, then the answer | 3 s timeouts |
| A model down | "Let me transfer you" | Hand-over to staff |
| Gateway instance down | Calls on it drop and reconnect | 2 instances |

**Single points of failure:** one app server instance at 50%: add a second for safety.

**Security, privacy and abuse protections:** callers told they're talking to an assistant; recordings only with consent; personal data in transcripts redacted from logs.

## 10. Cover operations and validate the design

**What to watch:** time to first sound p99 per stage, interruption rate, hand-over rate, cost per call.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| First sound within 1 s | 827 ms, streaming every stage |
| 500 turns/s | Model limits 71% |
| Interruptions | Open connection, stop on speech |
| $25,000 a day | $20,865.60 |

**Summary:** speech to text, a small answer model and text to speech all stream over an open connection, so the first sound comes 827 ms after the caller stops.

**Limitations:** a small model for hard questions; one app server.

**If requirements grow:** speech-to-speech models; self-hosted speech models to cut the transcription bill.
