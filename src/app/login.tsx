import { View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../firebase';

const DOMAIN = '@sabbirduplex.app';

const toEmail = (id: string) => {
  const v = id.trim().toLowerCase();
  return v.includes('@') ? v : v + DOMAIN;
};

export default function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('lastLogin').then((saved) => {
      if (saved) setPhone(saved);
    });
  }, []);

  const login = async () => {
    try {
      await signInWithEmailAndPassword(auth, toEmail(phone), password);
      await AsyncStorage.setItem('lastLogin', phone.trim());
      router.replace('/');
    } catch (e) {
      Alert.alert('এরর', 'ফোন নম্বর বা পাসওয়ার্ড ভুল');
    }
  };

  const signup = async () => {
    if (name.trim().length < 2) {
      Alert.alert('দুঃখিত', 'আপনার নাম লিখুন');
      return;
    }
    if (!/^01\d{9}$/.test(phone.trim())) {
      Alert.alert('দুঃখিত', 'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)');
      return;
    }
    if (password.length < 6) {
      Alert.alert('দুঃখিত', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন');
      return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, toEmail(phone), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await AsyncStorage.setItem('lastLogin', phone.trim());
      router.replace('/');
    } catch (e: any) {
      if (e?.code === 'auth/email-already-in-use') {
        Alert.alert('এরর', 'এই নম্বরে আগে থেকেই অ্যাকাউন্ট আছে, লগইন করুন');
      } else {
        Alert.alert('এরর', 'অ্যাকাউন্ট খোলা যায়নি, আবার চেষ্টা করুন');
      }
    }
  };

  const isSignup = mode === 'signup';

  return (
    <View style={styles.container}>
      <Text style={styles.hotel}>সাব্বির ডুপ্লেক্স</Text>
      <Text style={styles.sub}>{isSignup ? 'নতুন অ্যাকাউন্ট খুলুন' : 'লগইন করুন'}</Text>

      {isSignup && (
        <TextInput
          style={styles.input}
          placeholder="আপনার নাম"
          value={name}
          onChangeText={setName}
        />
      )}

      <TextInput
        style={styles.input}
        placeholder={isSignup ? 'মোবাইল নম্বর (01XXXXXXXXX)' : 'মোবাইল নম্বর'}
        autoCapitalize="none"
        value={phone}
        onChangeText={setPhone}
      />

      <View style={styles.passwordBox}>
        <TextInput
          style={styles.passwordInput}
          placeholder="পাসওয়ার্ড"
          autoCapitalize="none"
          secureTextEntry={!showPassword}
          value={password}
          onChangeText={setPassword}
        />
        <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10}>
          <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={24} color="#666" />
        </Pressable>
      </View>

      <Pressable style={styles.button} onPress={isSignup ? signup : login}>
        <Text style={styles.buttonText}>{isSignup ? 'অ্যাকাউন্ট খুলুন' : 'লগইন'}</Text>
      </Pressable>

      <Pressable style={styles.buttonOutline} onPress={() => setMode(isSignup ? 'login' : 'signup')}>
        <Text style={styles.outlineText}>
          {isSignup ? 'আগে থেকেই অ্যাকাউন্ট আছে? লগইন করুন' : 'নতুন অ্যাকাউন্ট খুলুন'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#fff' },
  hotel: { fontSize: 30, fontWeight: 'bold', color: '#1a3c6e', textAlign: 'center' },
  sub: { fontSize: 16, color: '#888', textAlign: 'center', marginBottom: 30 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 14, fontSize: 16, marginBottom: 14 },
  passwordBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  passwordInput: { flex: 1, paddingVertical: 14, fontSize: 16 },
  button: { backgroundColor: '#1a3c6e', padding: 16, borderRadius: 12, marginTop: 6 },
  buttonText: { color: '#fff', textAlign: 'center', fontSize: 18, fontWeight: '600' },
  buttonOutline: { padding: 16, borderRadius: 12, marginTop: 12, borderWidth: 1, borderColor: '#1a3c6e' },
  outlineText: { color: '#1a3c6e', textAlign: 'center', fontSize: 15, fontWeight: '600' },
});