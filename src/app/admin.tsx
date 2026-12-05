import {
  View, Text, FlatList, Pressable, Alert, Linking, StyleSheet, Animated, PanResponder, Dimensions,
} from 'react-native';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { collection, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';

const W = Dimensions.get('window').width;

function SwipeCard({ children, onDelete }: { children: ReactNode; onDelete: () => Promise<boolean> }) {
  const x = useRef(new Animated.Value(0)).current;
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;

  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        x.setValue(Math.max(0, g.dx));
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx > 110) {
          Alert.alert(
            'বুকিং মুছবেন?',
            'এই বুকিংটি স্থায়ীভাবে মুছে যাবে।',
            [
              { text: 'না', style: 'cancel', onPress: back },
              {
                text: 'হ্যাঁ, মুছুন',
                style: 'destructive',
                onPress: () => {
                  Animated.timing(x, { toValue: W, duration: 200, useNativeDriver: true }).start(async () => {
                    const ok = await onDeleteRef.current();
                    if (!ok) back();
                  });
                },
              },
            ],
            { cancelable: true, onDismiss: back }
          );
        } else {
          back();
        }
      },
      onPanResponderTerminate: back,
    })
  ).current;

  const bgOpacity = x.interpolate({ inputRange: [0, 30], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <View style={styles.swipeWrap}>
      <Animated.View style={[styles.swipeBg, { opacity: bgOpacity }]}>
        <Text style={styles.swipeBgText}>মুছে ফেলুন</Text>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

export default function Admin() {
  const [items, setItems] = useState<any[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'bookings'), (snap) => {
      const list: any[] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setItems(list);
    });
    return unsub;
  }, []);

  const setStatus = async (item: any, status: string) => {
    await updateDoc(doc(db, 'bookings', item.id), { status });
    if (status === 'cancelled' && item.slotId) {
      await deleteDoc(doc(db, 'slots', item.slotId)).catch(() => {});
    }
  };

  const removeBooking = async (item: any): Promise<boolean> => {
    try {
      await deleteDoc(doc(db, 'bookings', item.id));
      // বাতিল হওয়া বুকিংয়ের স্লট আগেই খালি হয়েছে, তাই শুধু সক্রিয় বুকিংয়ের স্লট খালি করা হয়
      if (item.slotId && item.status !== 'cancelled') {
        await deleteDoc(doc(db, 'slots', item.slotId)).catch(() => {});
      }
      return true;
    } catch (e) {
      Alert.alert('এরর', 'মুছে ফেলা যায়নি, আবার চেষ্টা করুন');
      return false;
    }
  };

  const notify = (item: any) => {
    if (!item.phone) {
      Alert.alert('দুঃখিত', 'এই বুকিংয়ে ফোন নম্বর নেই');
      return;
    }
    const number = '88' + item.phone;
    const tokenText = item.token ? ' (টোকেন #' + item.token + ')' : '';
    const who = item.userName ? item.userName : 'গ্রাহক';
    const details =
      '\n\nসার্ভিস: ' + item.service +
      '\nতারিখ: ' + item.date + ', ' + item.time +
      '\nপরিশোধিত: ৳' + item.price;

    const message =
      item.status === 'confirmed'
        ? 'প্রিয় ' + who + ',\nসাব্বির ডুপ্লেক্স থেকে জানাচ্ছি, আপনার পেমেন্ট পেয়েছি এবং বুকিং' + tokenText +
          ' কনফার্ম হয়েছে।' + details + '\n\nধন্যবাদ।'
        : 'প্রিয় ' + who + ',\nদুঃখিত, আপনার বুকিং' + tokenText +
          ' বাতিল করা হয়েছে।' + details + '\n\nআবার বুকিং করতে অ্যাপে ঢুকুন। ধন্যবাদ।';

    Linking.openURL('https://wa.me/' + number + '?text=' + encodeURIComponent(message)).catch(() =>
      Alert.alert('এরর', 'হোয়াটসঅ্যাপ খোলা যায়নি')
    );
  };

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()}>
        <Text style={styles.back}>← ফিরে যান</Text>
      </Pressable>
      <Text style={styles.title}>সব বুকিং (অ্যাডমিন)</Text>
      <Text style={styles.tip}>মুছতে কার্ডটি ডান দিকে টেনে ছেড়ে দিন</Text>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 140 }}
        ListEmptyComponent={<Text style={styles.empty}>কোনো বুকিং নেই</Text>}
        renderItem={({ item }) => (
          <SwipeCard onDelete={() => removeBooking(item)}>
            <View style={styles.card}>
              <Text style={styles.status}>{item.token ? 'টোকেন #' + item.token : ''}</Text>
              <Text style={styles.name}>{item.service}</Text>
              <Text style={styles.info}>নাম: {item.userName || item.userEmail || 'নেই'}</Text>
              <Text style={styles.info}>{item.date}, {item.time}</Text>
              <Text style={styles.info}>ফোন: {item.phone ?? 'নেই'}</Text>

              {item.trxId ? (
                <View style={styles.payBox}>
                  <Text style={styles.payTitle}>
                    পেমেন্ট: {item.payMethod === 'bkash' ? 'বিকাশ' : item.payMethod === 'nagad' ? 'নগদ' : '-'}
                  </Text>
                  <Text style={styles.info}>পাওয়ার কথা: ৳{item.price}</Text>
                  {item.discount > 0 && (
                    <Text style={styles.info}>
                      (মূল ৳{item.originalPrice}, কুপন "{item.coupon}" এ ছাড় ৳{item.discount})
                    </Text>
                  )}
                  <Text selectable style={styles.info}>TrxID: {item.trxId}</Text>
                  <Text selectable style={styles.info}>প্রেরকের নম্বর: {item.senderPhone}</Text>
                </View>
              ) : (
                <Text style={styles.info}>৳{item.price}</Text>
              )}

              <Text style={styles.status}>
                অবস্থা:{' '}
                {item.status === 'confirmed'
                  ? 'কনফার্মড'
                  : item.status === 'cancelled'
                  ? 'বাতিল'
                  : 'পেমেন্ট যাচাই বাকি'}
              </Text>

              {item.status !== 'cancelled' && (
                <View style={styles.row}>
                  {item.status !== 'confirmed' && (
                    <Pressable style={styles.confirmBtn} onPress={() => setStatus(item, 'confirmed')}>
                      <Text style={styles.btnText}>কনফার্ম</Text>
                    </Pressable>
                  )}
                  <Pressable style={styles.cancelBtn} onPress={() => setStatus(item, 'cancelled')}>
                    <Text style={styles.btnText}>বাতিল</Text>
                  </Pressable>
                </View>
              )}

              {(item.status === 'confirmed' || item.status === 'cancelled') && (
                <Pressable style={styles.waBtn} onPress={() => notify(item)}>
                  <Text style={styles.btnText}>হোয়াটসঅ্যাপে জানান</Text>
                </Pressable>
              )}
            </View>
          </SwipeCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  back: { fontSize: 16, color: '#1a3c6e', marginBottom: 20 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 4 },
  tip: { fontSize: 13, color: '#888', marginBottom: 14 },
  empty: { fontSize: 16, color: '#888', marginTop: 20 },
  swipeWrap: { marginBottom: 12 },
  swipeBg: {
    position: 'absolute',
    top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: '#c62828',
    borderRadius: 12,
    justifyContent: 'center',
    paddingLeft: 20,
  },
  swipeBgText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  card: { padding: 16, backgroundColor: '#f2f6fc', borderRadius: 12 },
  name: { fontSize: 18, fontWeight: '600' },
  info: { fontSize: 14, color: '#555', marginTop: 4 },
  status: { fontSize: 14, color: '#1a3c6e', fontWeight: '600', marginTop: 6 },
  payBox: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginTop: 8 },
  payTitle: { fontSize: 15, fontWeight: '700', color: '#1a3c6e' },
  row: { flexDirection: 'row', gap: 10, marginTop: 12 },
  confirmBtn: { backgroundColor: '#2e7d32', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  cancelBtn: { backgroundColor: '#c62828', paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10 },
  waBtn: { backgroundColor: '#25D366', paddingVertical: 12, borderRadius: 10, marginTop: 12, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '600' },
});