import { View, Text, FlatList, Pressable, StyleSheet } from 'react-native';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';

const ADMIN_EMAIL = 'mehtajmedia65@gmail.com';

const services = [
  { id: '1', name: 'সুইমিং', desc: 'সুইমিং পুলে গোসল', price: 1000 },
  { id: '2', name: 'ইনডোর খেলা', desc: 'ইনডোর ফুটবল ও ব্যাডমিন্টন', price: 2000 },
  { id: '3', name: 'চাইনিজ ফুড', desc: 'চাইনিজ খাবারের আয়োজন', price: 3500 },
  { id: '4', name: 'ফুল প্যাকেজ', desc: 'সবকিছু একসাথে', price: 5000 },
];

export default function Services() {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.replace('/login');
        return;
      }
      setEmail(user.email ?? null);
      setReady(true);
    });
    return unsub;
  }, []);

  const isAdmin = email === ADMIN_EMAIL;

  return (
    <View style={styles.container}>
      <Text style={styles.hotel}>সাব্বির ডুপ্লেক্স</Text>
      <Text style={styles.sub}>৫-স্টার হোটেল</Text>

      {ready && (
        <View style={styles.row}>
          {!isAdmin && (
            <Pressable style={styles.smallBtn} onPress={() => router.push('/mybookings')}>
              <Text style={styles.smallBtnText}>অর্ডারটি কনফার্ম হয়েছে কিনা জানতে ক্লিক করুন</Text>
            </Pressable>
          )}
          <Pressable style={styles.smallBtnOutline} onPress={() => signOut(auth)}>
            <Text style={styles.smallBtnOutlineText}>লগআউট</Text>
          </Pressable>
          {isAdmin && (
            <Pressable style={styles.smallBtn} onPress={() => router.push('/admin')}>
              <Text style={styles.smallBtnText}>অ্যাডমিন</Text>
            </Pressable>
          )}
        </View>
      )}

      <Text style={styles.title}>আমাদের সার্ভিস</Text>

      <FlatList
        data={services}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() =>
              router.push({ pathname: '/booking', params: { name: item.name, price: item.price } })
            }
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.desc}>{item.desc}</Text>
            </View>
            <Text style={styles.price}>৳{item.price}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  hotel: { fontSize: 28, fontWeight: 'bold', color: '#1a3c6e' },
  sub: { fontSize: 14, color: '#888', marginBottom: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  smallBtn: { backgroundColor: '#1a3c6e', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10 },
  smallBtnText: { color: '#fff', fontWeight: '600' },
  smallBtnOutline: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: '#1a3c6e' },
  smallBtnOutlineText: { color: '#1a3c6e', fontWeight: '600' },
  title: { fontSize: 20, fontWeight: '600', marginBottom: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f2f6fc',
    borderRadius: 12,
    marginBottom: 12,
  },
  name: { fontSize: 18, fontWeight: '600' },
  desc: { fontSize: 13, color: '#666', marginTop: 4 },
  price: { fontSize: 18, fontWeight: 'bold', color: '#1a3c6e' },
});