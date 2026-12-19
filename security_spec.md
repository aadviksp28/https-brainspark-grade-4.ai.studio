# BrainSpark Grade 4 Security Specification

## 1. Data Invariants
- A `UserProgress` document at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
- Every document in `worksheetQuizzes`, `missedQuestions`, and `flaggedQuestions` under `/users/{userId}` requires the parent `/users/{userId}` document to exist (Master Gate) and enforces `ownerId == userId == request.auth.uid`.
- `ownerId` and `createdAt` are immutable across all updates.
- All timestamps (`createdAt`, `updatedAt`) are verified against `request.time`.
- No base64 image blobs are stored in Firestore; worksheet scans are processed in-memory on the server and only compact structured question objects are saved.
- `questions` inside `WorksheetQuiz` is bounded to `1..10` items; `skillMastery` map is bounded to `<= 40` keys.

## 2. The Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user read**: Authenticated user `alice` reads `/users/bob`.
2. **Unverified email write**: User with `email_verified: false` creates `/users/alice`.
3. **Owner spoofing**: User `alice` writes `/users/alice` with `ownerId: "bob"`.
4. **Shadow field injection**: User `alice` creates `/users/alice` with extra field `isAdmin: true`.
5. **Invalid PIN format**: User `alice` writes `parentPin: "abcd"`.
6. **Negative XP poisoning**: User `alice` writes `xp: -500`.
7. **Spoofed timestamp**: User `alice` writes `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
8. **ID poisoning**: User `alice` creates `/users/alice/worksheetQuizzes/${"a".repeat(200)}`.
9. **Unbounded quiz array**: User `alice` saves a `WorksheetQuiz` with 25 questions (> 10 cap).
10. **Immutable field mutation**: User `alice` updates `ownerId` or `createdAt` on `/users/alice`.
11. **Invalid subject enum**: User `alice` logs a `MissedQuestion` with `subject: "chemistry"`.
12. **Blanket list scraping**: User `alice` lists `/users/bob/worksheetQuizzes`.
