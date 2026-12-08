// The Firestore security rules Briktion needs (also in RULES.md). Only people listed in a room's
// members can read or change it, only verified emails count, and only the owner can delete it.
export const RULES = `rules_version = '2';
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
`;
