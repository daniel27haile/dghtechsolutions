You're ready for the Medium level when you can tick every item below.

- Every Easy question shows as passed, most of them without opening the solution.
- You wrote the ten-step write-up for at least three questions and compared it with the model answer.
- You can explain tokens, and what makes input and output grow.
- You can work out cost per call and cost per day by hand, using the day's average rather than the peak.
- You can explain time to first token, writing time, and what streaming changes for the user.
- You keep API keys on the server and in a secrets manager, never in a browser or app.
- You put a timeout on every model call and can say what the user sees when it fails.
- You can explain prompt injection, and why you limit what the model's output can do instead of trusting it.

Self-test: on a blank canvas, design a "Summarize this article" button for a news site (5 requests/s at peak, averaging 20%; 2,000 input tokens; a 150-token summary; first words within 1 second; $250 a day). Work out the cost by hand first, then check it against the Analysis tab.
