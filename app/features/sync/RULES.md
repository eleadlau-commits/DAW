# Firestore rules for Briktion

Paste these in Firebase console → Firestore Database → Rules, then Publish. (The app's Settings → Shared songs → Copy Firestore rules copies the same text.)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null && request.auth.token.email != null
        && request.auth.token.email_verified == true;
    }
    function me() { return request.auth.token.email.lower(); }
    function memberOf(roomId) {
      return me() in get(/databases/$(database)/documents/rooms/$(roomId)).data.members;
    }
    match /rooms/{roomId} {
      allow read: if signedIn() && me() in resource.data.members;
      allow create: if signedIn() && request.resource.data.owner == me()
        && me() in request.resource.data.members;
      allow update: if signedIn() && me() in resource.data.members
        && request.resource.data.owner == resource.data.owner;
      allow delete: if signedIn() && resource.data.owner == me();
      match /{rest=**} {
        allow read, write: if signedIn() && memberOf(roomId);
      }
    }
  }
}
```

What they do: only signed-in people with a verified email count; a song can be read or changed only by the emails in its `members`; only its `owner` can delete it or hand it over.
