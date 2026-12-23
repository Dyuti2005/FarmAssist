import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

let firebaseAuth;

function getConfiguredAuth() {
    if (firebaseAuth) return firebaseAuth;

    const config = {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID
    };
    const missingConfig = Object.entries(config)
        .filter(([, value]) => !value || value.startsWith('replace_with') || value.includes('your-firebase-project-id'))
        .map(([key]) => key);

    if (missingConfig.length) {
        throw new Error(`Google sign-in is not configured. Missing: ${missingConfig.join(', ')}`);
    }

    const app = getApps().length ? getApp() : initializeApp(config);
    firebaseAuth = getAuth(app);
    return firebaseAuth;
}

export function signInWithGoogle() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(getConfiguredAuth(), provider);
}

export async function clearAuthSession() {
    try {
        if (getApps().length) {
            const app = getApp();
            await signOut(getAuth(app));
        }
    } finally {
        localStorage.removeItem('fc_auth');
        localStorage.removeItem('fc_token');
        localStorage.removeItem('fc_role');
    }
}
