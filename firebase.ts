import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDXc2QwhWEvTSFToN0EsKcQ2ET7w3cfXa8",
  authDomain: "case-mind.firebaseapp.com",
  projectId: "case-mind",
  storageBucket: "case-mind.firebasestorage.app",
  messagingSenderId: "141768957031",
  appId: "1:141768957031:web:10753db45994d77f1108c2"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();