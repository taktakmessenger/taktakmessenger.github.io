# TakTak — Reglas Seguras de Firebase (`firestore.rules` y `storage.rules`)

Estas reglas corrigen los fallos de las plantillas de ejemplo y protegen las colecciones sensibles de **Billetera TTC**, **Moderación** y **Administración**:

- **`posts`**: al crear un video, exige `request.resource.data.ownerId == request.auth.uid` (nadie puede publicar a nombre de otro usuario).
- **`wallets` y `transactions`**: el usuario solo puede leer su propio saldo; **nadie puede modificar saldos desde el cliente** (solo tu backend con Firebase Admin SDK).
- **`reports` y `admin_alerts`**: cualquier usuario autenticado puede crear un reporte, pero solo administradores (`request.auth.token.admin == true`) pueden leer o resolver alertas y moderación.
- **`storage.rules`**: valida que cada usuario escriba solo en su propia carpeta, con tipo MIME permitido y límite de tamaño (`50 MB` para videos, `5 MB` para avatares).

---

## 1. `firestore.rules`

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    function isAdmin() {
      return isSignedIn() && request.auth.token.admin == true;
    }

    // Perfiles públicos (escritura solo por el dueño)
    match /users/{userId} {
      allow read: if true;
      allow create, update: if isOwner(userId)
        && !request.resource.data.keys().hasAny(['role', 'admin', 'ttcBalance']);
      allow delete: if isAdmin();
    }

    // Publicaciones de video
    match /posts/{postId} {
      allow read: if true;
      allow create: if isSignedIn()
        && request.resource.data.ownerId == request.auth.uid
        && request.resource.data.keys().hasAll(['videoUrl', 'ownerId', 'createdAt'])
        && request.resource.data.videoUrl is string;
      allow update, delete: if (isSignedIn() && resource.data.ownerId == request.auth.uid) || isAdmin();
    }

    // Billetera TTC: lectura solo del dueño; escritura bloqueada en cliente (solo Admin SDK)
    match /wallets/{userId} {
      allow read: if isOwner(userId) || isAdmin();
      allow write: if false;
    }

    match /transactions/{txId} {
      allow read: if (isSignedIn() && resource.data.userId == request.auth.uid) || isAdmin();
      allow write: if false;
    }

    // Reportes de moderación y nodos sospechosos
    match /reports/{reportId} {
      allow create: if isSignedIn()
        && request.resource.data.reporterId == request.auth.uid;
      allow read, update, delete: if isAdmin();
    }

    match /admin_alerts/{alertId} {
      allow read, write: if isAdmin();
    }
  }
}
```

---

## 2. `storage.rules`

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {

    // Videos subidos por creadores (máx. 50 MB)
    match /videos/{userId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null
        && request.auth.uid == userId
        && request.resource.contentType.matches('video/(mp4|webm|quicktime)')
        && request.resource.size < 50 * 1024 * 1024;
    }

    // Avatares de perfil (máx. 5 MB)
    match /avatars/{userId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null
        && request.auth.uid == userId
        && request.resource.contentType.matches('image/(jpeg|png|webp)')
        && request.resource.size < 5 * 1024 * 1024;
    }
  }
}
```
