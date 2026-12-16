# Transcribe and summarize meetings: model answer

## 1. Clarify the problem and scope

**What we are designing:** a pipeline that turns meeting recordings into a transcript and a one-page summary.

**Users and main use cases**

- A meeting ends; its recording uploads, and a few minutes later the participants get the transcript and summary.
- A participant searches or corrects the transcript.

**Facts from the question**

- About one hour of audio arrives every second at peak (one recording a second), averaging 30%.
- An hour of audio ≈ 60,000 input tokens at $5 per million for speech to text; the transcript is ≈ 10,000 tokens.
- The summary model reads the transcript and writes a summary.
- Upload must be answered within 300 ms; budget $9,000 a day.

**Assumptions**

- Summary input 12,000 tokens (transcript + instructions), output 800 *(assumption)*.
- Transcribing an hour takes a few minutes (the question).

**Out of scope:** live captions; translation.

## 2. Define requirements

**Functional requirements**

1. Accept the recording and confirm at once.
2. Transcribe it with speaker labels.
3. Summarize it: decisions, action items, owners.
4. Notify participants when ready.

**Non-functional requirements**

- **Scale:** 1 recording per second at peak *(from the question)*.
- **Latency:** upload answered within 300 ms *(from the question)*; results within about 10 minutes *(assumption)*.
- **Cost:** $9,000 a day *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Recordings per day | 1 × 86,400 × 0.3 | 25,920 | |
| Speech to text per recording | (60,000 × $5 + 10,000 × $0.40) ÷ 1M | $0.304 | |
| Speech to text per day | 25,920 × $0.304 | $7,879.68 | 95% of the cost. |
| Summary per recording | (12,000 × $1 + 800 × $4) ÷ 1M | $0.0152 | |
| Summary per day | 25,920 × $0.0152 | $393.98 | |
| Total | | $8,273.66 | Under $9,000. |
| Upload path | 2 + 20 + 50 (store) + 5 (queue) + 10 (record) | 87 ms | |
| Workers | 1 job/s ÷ 10 | 10% busy | Jobs are mostly waiting on the model. |

Prices are the course's example numbers. Latency is the canvas's estimate.

**What this tells us:** transcription is almost the whole bill; the summary is cheap. Cost savings must come from audio: removing silence, or a cheaper speech model.

## 4. Identify the main flows

1. **Upload.** The client uploads the audio to object storage (a signed URL), then the app server records the meeting and queues a job. 87 ms.
2. **Transcribe.** A worker splits the audio into 10-minute pieces at silences, sends each to the speech-to-text model, and joins the results with timestamps and speaker labels.
3. **Summarize.** The worker sends the transcript to the summary model with instructions for decisions, action items and owners.
4. **Save and notify.** Transcript and summary are saved; participants are notified.

**Edge cases**

- **Recording longer than the model accepts:** split into pieces; overlap 5 seconds so words at the cut aren't lost.
- **A piece fails:** retried with backoff; after 3 tries, the job goes to the dead-letter queue and users are told.
- **Silent or empty recording:** detected before transcription and skipped (saves money).

## 5. Define APIs or system interfaces

```http
POST /api/meetings/m_51/recording
{ "fileUrl": "…", "durationSeconds": 3540 }
202 Accepted
{ "status": "processing" }

GET /api/meetings/m_51/notes
200 OK
{ "status": "ready", "summary": "…", "actionItems": [ { "owner": "Sam", "task": "…" } ], "transcriptUrl": "…" }
```

**Queue message:** `{ "meetingId": "m_51", "fileUrl": "…" }`

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | recordings, transcripts | Recordings deleted after 30 days *(assumption)*. |
| SQL database | `meetings(id, owner, participants, status)`, `notes(meeting_id, summary, action_items)` | |
| Queue | recording jobs | Dead-letter queue for failures. |

## 7. Draw the high-level design

{{diagram}}

**Upload path:** Client → Load balancer → App server → Object storage, Recording jobs queue, SQL database. 87 ms.

**Background:** Worker → Speech-to-text model → Summary model → SQL database.

## 8. Deep-dive into the hardest parts

**Long recordings**

Speech models accept limited audio per call. Splitting at silences (not every 10 minutes exactly) avoids cutting words; a small overlap catches anything at the edges, and duplicated words are removed when joining.

**Speaker labels**

Speaker identification (diarization) labels voices as Speaker 1, 2, 3. Matching them to names uses the meeting's participant list and who was speaking in the call software, when available.

**Reducing cost**

- **Remove silence** before sending: meetings often have 10–20% silence.
- **A cheaper speech model** if its accuracy is acceptable on a test set.
- **Batch mode** for recordings nobody needs urgently: half price, answered within hours.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Background processing:** results take minutes, uploads are instant.
- **Splitting audio:** handles long meetings, adds joining work.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Speech model down | Notes arrive later | Retries with backoff, queue |
| Worker crashes | Job retried | Queue redelivery |
| Bad transcript | Mistakes in notes | Users can correct the transcript |

**Single points of failure:** one worker (10% busy) and one queue: failures delay notes but don't lose recordings.

**Security, privacy and abuse protections:** recordings are personal data: only participants can access them; everyone is told the meeting is recorded; recordings deleted after 30 days; provider must not keep or train on the audio.

## 10. Cover operations and validate the design

**What to watch:** time from upload to notes, cost per hour of audio, dead-letter count, users' transcript corrections.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Upload within 300 ms | 87 ms |
| Transcript and summary | Speech-to-text then summary model in the background |
| $9,000 a day | $8,273.66 |

**Summary:** recordings are stored and queued; workers transcribe them in pieces and summarize the transcript: $8,274 a day, 95% of it transcription.

**Limitations:** results take minutes; speaker names depend on call data.

**If requirements grow:** remove silence and use batch mode for cost; live captions with a streaming speech model.
