import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { Auth, getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyB9TeLWwjE9vLwd2wlvAfLhyJHYVZZJZOc",
  authDomain: "sabbir-duplex.firebaseapp.com",
  projectId: "sabbir-duplex",
  storageBucket: "sabbir-duplex.firebasestorage.app",
  messagingSenderId: "742634514210",
  appId: "1:742634514210:web:5a1326a8c85f84dfba677b"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (e) {
  authInstance = getAuth(app);
}
export const auth = authInstance;