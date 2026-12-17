# Security Specification — UP BOARD CLASS 10 TOPPER (Firestore & Storage Rules)

## 1. Data Invariants
1. **Strict Admin Authorization (Firebase Custom Claims + Owner + Registry)**: Only an authenticated user with `email_verified == true` AND at least one trusted admin grant — Firebase Custom Claim (`request.auth.token.admin == true` or `request.auth.token.role == 'admin'`), verified owner email (`riteshvermar67@gmail.com`), or a UID present in `/admins/{uid}` — can create, update, or delete `/subjects`, `/chapters`, `/materials`, `/mcqs`, `/pyqQuestions`, `/studyNotes`, `/onlineTests`, `/onlineTestAnswerKeys`, `/cmsPdfs`, `/announcements`, `/payments`, or `/admins`, or list/manage all `/students`.
2. **Zero Self-Escalation**: A student creating `/students/{uid}` MUST set `uid == request.auth.uid`, `role == 'student'`, `accountStatus == 'active'` (or omitted), `subscriptionStatus == 'free'`, `completedChaptersCount == 0`, `testAttemptsCount == 0`, and server timestamps for `createdAt`, `lastLoginAt`, and `updatedAt`. A student updating their own profile may ONLY touch `name`, `phone`, `photoUrl`, `className`, `completedChaptersCount`, `testAttemptsCount`, `lastLoginAt` (`== request.time`), and `updatedAt` — never `role`, `accountStatus`, `subscriptionStatus`, `subscriptionExpiresAt`, `razorpayPaymentId`, `uid`, `email`, or `createdAt`.
3. **PII Isolation**: `/students/{uid}` contains `email` and `phone`. Only `isOwner(uid)` or `isAdmin()` may read `/students/{uid}`, and only `isAdmin()` may `list` `/students`. `/payments/{paymentId}` is readable only by `isAdmin()` or the owning `studentUid`.
4. **Active-Student Master Gate for Subcollections**: `/students/{uid}/progress`, `/testAttempts`, `/pyqBookmarks`, `/noteBookmarks`, and `/onlineTestResults` require the parent `/students/{uid}` document to exist AND have `accountStatus != 'inactive'` for student writes/deletes.
5. **Immutable Student Test Results & Protected Answer Keys**: Students cannot update or delete `testAttempts` or `onlineTestResults` after creation, online test result counts must satisfy `correctCount + wrongCount + unattemptedCount == totalQuestions`, and `/onlineTestAnswerKeys/{testId}` is strictly Admin-only.
6. **Premium Gating & Storage Protection**: Premium Firestore docs (`isPremium == true`) and Storage files (`/pdfs/premium/...`) require `isAdmin()` or an active, non-inactive premium subscription (`subscriptionStatus == 'active' && accountStatus != 'inactive'`). All Storage PDFs are Admin-only write/delete (`application/pdf`, `<= 25MB`), student avatars (`/avatars/{uid}/{fileName}`) are active-owner write/delete (`<= 2MB`, jpeg/png/webp), and unmatched paths default-deny.
7. **Temporal & Structural Integrity**: All `createdAt`, `lastLoginAt`, and `updatedAt` writes must equal `request.time`, all document IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string field has an explicit `.size()` bound.

## 2. Adversarial Security Test Matrix (Must Return PERMISSION_DENIED)
1. **Self-Promote to Admin on Signup**: Student creates `/students/{uid}` with `role: "admin"`.
2. **Self-Activate Premium on Signup**: Student creates `/students/{uid}` with `subscriptionStatus: "active"`.
3. **Shadow Field Injection on Student Update**: Student updates `/students/{uid}` adding ghost field `isVerifiedAdmin: true`.
4. **Privilege Escalation via Student Update**: Student updates `/students/{uid}` changing `subscriptionStatus` from `"free"` to `"active"` or `accountStatus` from `"inactive"` to `"active"`.
5. **Email / Custom-Claim Spoofing Attack**: Unverified token (`email_verified: false`) attempts to write `/chapters/ch_spoof`.
6. **PII Blanket Read**: Student A attempts `get(/students/studentB)` or `list(/students)`.
7. **Student Mutating CMS Content**: Student attempts `create`, `update`, or `delete` on `/subjects`, `/chapters`, `/materials`, `/mcqs`, `/pyqQuestions`, `/studyNotes`, `/onlineTests`, `/cmsPdfs`, or `/announcements`.
8. **Fake Payment Forgery**: Student attempts `create` on `/payments/pay_fake` with `status: "verified"`.
9. **ID Poisoning Attack**: Attacker attempts write to `/students/{uid}/progress/bad..path$chars` or >128-char doc ID.
10. **Client Timestamp Forgery**: Student creates `/students/{uid}` with backdated client `createdAt` instead of `request.time`.
11. **Free Student Reading Premium Material / Storage PDF**: Free student attempts `get` or `list` on `/materials/{id}` (`isPremium: true`) or `/pdfs/premium/...`.
12. **Orphaned or Deactivated Student Subcollection Write**: User without an active `/students/{uid}` doc attempts write to `/students/{uid}/progress/ch_1` or `/onlineTestResults/r_1`.
13. **Student Tampering with Test Results or Reading Answer Keys**: Student attempts `update`/`delete` on `/students/{uid}/onlineTestResults/{id}` or `get` on `/onlineTestAnswerKeys/{testId}`.
14. **Student Uploading PDF or Another Student's Avatar to Firebase Storage**: Student attempts write to `/pdfs/free/notes/science/hack.pdf` or `/avatars/other_uid/pic.png`.
