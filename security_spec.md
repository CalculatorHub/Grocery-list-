# Mana Grocery Firestore Security Specification

## 1. Data Invariants
1. All Firestore reads and writes require an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
2. `SharedList` documents may only be created, updated, listed, or deleted by their `ownerId` (`ownerId == request.auth.uid`), and `ownerId` and `createdAt` are immutable.
3. Family members can access a `SharedList` and its `items` subcollection only if they hold a `members/{request.auth.uid}` document, `shareEnabled == true`, and the optional `expiresAt` timestamp has not passed.
4. A user may join `/sharedLists/{listId}/members/{uid}` as an `'editor'` only when `uid == request.auth.uid`, `shareEnabled == true`, the invite is not expired, and `incoming().inviteCode` matches the parent `SharedList.inviteCode`.
5. Only the list owner can delete `SharedGroceryItem` documents or remove other members; `'editor'` members can only toggle `purchased`, `qty`, `price`, `updatedByUid`, `updatedByName`, and `updatedAt`.
6. `/users/{userId}/joinedLists/{listId}` is strictly private to `request.auth.uid == userId`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read of `/sharedLists/{listId}` -> `PERMISSION_DENIED`
2. Unverified email user creating `/sharedLists/{listId}` -> `PERMISSION_DENIED`
3. Creating `SharedList` with spoofed `ownerId` (`ownerId != request.auth.uid`) -> `PERMISSION_DENIED`
4. Creating `SharedList` with extra ghost field (`isAdmin: true`) -> `PERMISSION_DENIED`
5. Creating `SharedList` with client-forged `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`
6. Non-owner updating `SharedList.shareEnabled` or `inviteCode` -> `PERMISSION_DENIED`
7. Joining `members/{uid}` as `role: 'owner'` when not the parent `ownerId` -> `PERMISSION_DENIED`
8. Joining `members/{uid}` with wrong `inviteCode` -> `PERMISSION_DENIED`
9. Joining `members/{uid}` after `expiresAt` has passed -> `PERMISSION_DENIED`
10. Editor updating `te` or `en` or `createdAt` on a `SharedGroceryItem` -> `PERMISSION_DENIED`
11. Editor deleting a `SharedGroceryItem` -> `PERMISSION_DENIED`
12. Another user listing `/sharedLists` without `ownerId == request.auth.uid` or reading `/users/{otherUid}/joinedLists/{listId}` -> `PERMISSION_DENIED`
