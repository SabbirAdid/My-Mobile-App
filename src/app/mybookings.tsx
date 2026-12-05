import { View, Text, FlatList, Pressable, Alert, StyleSheet } from 'react-native';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db, auth } from '../firebase';

export default function MyBookings() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const q = query(collection(db, 'bookings'), where('userId', '==', uid));
    const unsub = onSnapshot(q, (snap) => {
      const list: any[] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setItems(list);
    });
    return unsub;
  }, []);

  const cancelBooking = (item: any) => {
    Alert.alert('বুকিং বাতিল', 'আপনি কি নিশ্চিত যে বুকিংটি বাতিল করতে চান?', [
      { text: 'না', style: 'cancel' },
      {
        text: 'হ্যাঁ, বাতিল করুন',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateDoc(doc(db, 'bookings', item.id), { status: 'cancelled' });
            if (item.slotId) {
              await deleteDoc(doc(db, 'slots', item.slotId)).catch(() => {});
            }
          } catch (e) {
            Alert.alert('এরর', 'বাতিল করা যায়নি, আবার চেষ্টা করুন');
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.back}>← ফিরে যান</Text>
      </Pressable>
      <Text style={styles.title}>আমার বুকিং</Text>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>এখনো কোনো বুকিং নেই</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.status}>{item.token ? 'টোকেন #' + item.token : ''}</Text>
            <Text style={styles.name}>{item.service}</Text>
            <Text style={styles.info}>{item.date}, {item.time}</Text>
            <Text style={styles.info}>৳{item.price}</Text>
            <Text style={styles.status}>
              অবস্থা: {item.status === 'confirmed' ? 'কনফার্মড' : item.status === 'cancelled' ? 'বাতিল' : 'অপেক্ষমাণ'}
            </Text>

            {item.status !== 'cancelled' && (
              <Pressable style={styles.cancelBtn} onPress={() => cancelBooking(item)}>
                <Text style={styles.cancelText}>বুকিং বাতিল করুন</Text>
              </Pressable>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  back: { fontSize: 16, color: '#1a3c6e', marginBottom: 20 },
  title: { fontSize: 26, fontWeight: 'bold', marginBottom: 16 },
  empty: { fontSize: 16, color: '#888', marginTop: 20 },
  card: { padding: 16, backgroundColor: '#f2f6fc', borderRadius: 12, marginBottom: 12 },
  name: { fontSize: 18, fontWeight: '600' },
  info: { fontSize: 14, color: '#555', marginTop: 4 },
  status: { fontSize: 14, color: '#1a3c6e', fontWeight: '600', marginTop: 6 },
  cancelBtn: { borderWidth: 1, borderColor: '#c62828', paddingVertical: 10, borderRadius: 10, marginTop: 12, alignItems: 'center' },
  cancelText: { color: '#c62828', fontWeight: '600' },
});