import {
  View, Text, Pressable, ScrollView, Alert, StyleSheet, TextInput, Linking, Animated, Dimensions,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  collection, doc, query, where, onSnapshot, runTransaction, serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase';

// ===== এই দুই লাইন আপনি বদলাতে পারবেন =====
const PAY_NUMBER = '01731744401'; // বিকাশ ও নগদ নম্বর (১১ অঙ্ক), দুবার মিলিয়ে নিন
const DISCOUNT_PERCENT = 20;
// ============================================

const SCREEN_W = Dimensions.get('window').width;

const months = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
const times = ['10:00 AM', '12:00 PM', '02:00 PM', '04:00 PM', '06:00 PM', '08:00 PM'];

type DateOpt = { label: string; key: string };
type Method = '' | 'bkash' | 'nagad';

const normalize = (s: string) => s.replace(/\s+/g, '').toLowerCase();

export default function Booking() {
  const { name, price } = useLocalSearchParams();
  const serviceName = String(name);
  const original = Number(price);

  const [sel, setSel] = useState<DateOpt | null>(null);
  const [time, setTime] = useState('');
  const [taken, setTaken] = useState<string[]>([]);
  const myEmail = auth.currentUser?.email ?? '';
  const initPhone = myEmail.endsWith('@sabbirduplex.app') ? myEmail.split('@')[0] : '';
  const [phone, setPhone] = useState(initPhone);

  const [couponInput, setCouponInput] = useState('');
  const [couponApplied, setCouponApplied] = useState(false);
  const [method, setMethod] = useState<Method>('');
  const [sender, setSender] = useState(initPhone);
  const [trxId, setTrxId] = useState('');
  const [busy, setBusy] = useState(false);

  const slide = useRef(new Animated.Value(SCREEN_W)).current;

  const discount = couponApplied ? Math.round((original * DISCOUNT_PERCENT) / 100) : 0;
  const finalPrice = original - discount;

  const dates: DateOpt[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key =
      d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
    return { label: d.getDate() + ' ' + months[d.getMonth()], key };
  });

  useEffect(() => {
    const q = query(collection(db, 'slots'), where('service', '==', serviceName));
    const unsub = onSnapshot(q, (snap) => {
      setTaken(snap.docs.map((d) => d.data().dateKey + '|' + d.data().time));
    });
    return unsub;
  }, [serviceName]);

  const isTaken = (t: string) => !!sel && taken.includes(sel.key + '|' + t);

  const applyCoupon = () => {
    const myName = auth.currentUser?.displayName ?? '';
    if (!myName) {
      Alert.alert('দুঃখিত', 'আপনার অ্যাকাউন্টে নাম নেই, তাই কুপন কাজ করবে না');
      return;
    }
    if (normalize(couponInput) === normalize(myName) + '123') {
      setCouponApplied(true);
      Alert.alert('অভিনন্দন', DISCOUNT_PERCENT + '% ছাড় যোগ হয়েছে');
    } else {
      setCouponApplied(false);
      Alert.alert('দুঃখিত', 'কুপন সঠিক নয়');
    }
  };

  const openPayApp = async (m: 'bkash' | 'nagad') => {
    const scheme = m === 'bkash' ? 'bkash://' : 'nagad://';
    const store =
      m === 'bkash'
        ? 'https://play.google.com/store/apps/details?id=com.bKash.customerapp'
        : 'https://play.google.com/store/apps/details?id=com.konasl.nagad';
    try {
      await Linking.openURL(scheme);
    } catch (e) {
      Linking.openURL(store).catch(() => Alert.alert('এরর', 'অ্যাপ খোলা যায়নি'));
    }
  };

  const dialUssd = (m: 'bkash' | 'nagad') => {
    const code = m === 'bkash' ? '*247%23' : '*167%23';
    Linking.openURL('tel:' + code).catch(() => Alert.alert('এরর', 'ডায়াল করা যায়নি'));
  };

  const trxClean = trxId.trim().toUpperCase();
  const phoneOk = /^01\d{9}$/.test(phone.trim());
  const senderOk = /^01\d{9}$/.test(sender.trim());
  const trxOk = /^[A-Z0-9]{8,14}$/.test(trxClean);
  const canConfirm = !!sel && !!time && phoneOk && !!method && senderOk && trxOk;

  const missing = !sel
    ? 'তারিখ'
    : !time
    ? 'সময়'
    : !phoneOk
    ? 'মোবাইল নম্বর (১১ অঙ্ক)'
    : !method
    ? 'পেমেন্টের মাধ্যম'
    : !senderOk
    ? 'প্রেরকের নম্বর (১১ অঙ্ক)'
    : !trxOk
    ? 'ট্রানজেকশন আইডি (৮-১৪ অক্ষর)'
    : '';

  useEffect(() => {
    Animated.spring(slide, {
      toValue: canConfirm ? 0 : SCREEN_W,
      friction: 7,
      tension: 70,
      useNativeDriver: true,
    }).start();
  }, [canConfirm]);

  const slideOpacity = slide.interpolate({
    inputRange: [0, SCREEN_W],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const confirm = async () => {
    if (!canConfirm || !sel || busy) return;
    setBusy(true);
    try {
      const counterRef = doc(db, 'counters', 'bookings');
      const bookingRef = doc(collection(db, 'bookings'));
      const slotId = [serviceName, sel.key, time].join('_').replace(/[\s:\/]/g, '-');
      const slotRef = doc(db, 'slots', slotId);
      const trxRef = doc(db, 'payments', trxClean);
      const uid = auth.currentUser?.uid ?? '';

      const token = await runTransaction(db, async (tx) => {
        const trxSnap = await tx.get(trxRef);
        if (trxSnap.exists()) throw new Error('TRX_USED');
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists()) throw new Error('SLOT_TAKEN');
        const snap = await tx.get(counterRef);
        const next = (snap.exists() ? snap.data().last : 0) + 1;

        tx.set(counterRef, { last: next });
        tx.set(trxRef, { userId: uid, bookingId: bookingRef.id, createdAt: serverTimestamp() });
        tx.set(slotRef, {
          service: serviceName,
          dateKey: sel.key,
          time,
          userId: uid,
          bookingId: bookingRef.id,
        });
        tx.set(bookingRef, {
          token: next,
          service: serviceName,
          price: finalPrice,
          originalPrice: original,
          discount,
          coupon: couponApplied ? couponInput.trim() : '',
          payMethod: method,
          trxId: trxClean,
          senderPhone: sender.trim(),
          date: sel.label,
          time,
          slotId,
          status: 'pending',
          phone: phone.trim(),
          userId: uid,
          userEmail: auth.currentUser?.email ?? '',
          userName: auth.currentUser?.displayName ?? '',
          createdAt: serverTimestamp(),
        });
        return next;
      });

      Alert.alert(
        'বুকিং জমা হয়েছে',
        'টোকেন নম্বর: ' + token + '\n' + serviceName + '\n' + sel.label + ', ' + time +
          '\nপরিশোধ: ৳' + finalPrice + '\n\nপেমেন্ট যাচাইয়ের পর বুকিং কনফার্ম হবে।',
        [{ text: 'ঠিক আছে', onPress: () => router.back() }]
      );
    } catch (e: any) {
      if (e?.message === 'SLOT_TAKEN') {
        Alert.alert('দুঃখিত', 'এই সময়টি অন্য কেউ নিয়ে নিয়েছে, অন্য সময় বাছাই করুন');
        setTime('');
      } else if (e?.message === 'TRX_USED') {
        Alert.alert('দুঃখিত', 'এই ট্রানজেকশন আইডি আগেই ব্যবহার করা হয়েছে');
      } else {
        Alert.alert('এরর', 'বুকিং সেভ হয়নি, আবার চেষ্টা করুন');
      }
    } finally {
      setBusy(false);
    }
  };

  const methodName = method === 'bkash' ? 'বিকাশ' : 'নগদ';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 220 }}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.back()}>
        <Text style={styles.back}>← ফিরে যান</Text>
      </Pressable>

      <Text style={styles.title}>{serviceName}</Text>
      <Text style={styles.price}>৳{original}</Text>

      <Text style={styles.label}>তারিখ বাছাই করুন</Text>
      <View style={styles.row}>
        {dates.map((d) => (
          <Pressable
            key={d.key}
            onPress={() => { setSel(d); setTime(''); }}
            style={[styles.chip, sel?.key === d.key && styles.active]}
          >
            <Text style={sel?.key === d.key && styles.activeText}>{d.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>সময় বাছাই করুন</Text>
      <View style={styles.row}>
        {times.map((t) => {
          const off = isTaken(t);
          return (
            <Pressable
              key={t}
              disabled={off}
              onPress={() => setTime(t)}
              style={[styles.chip, time === t && styles.active, off && styles.taken]}
            >
              <Text style={[time === t && styles.activeText, off && styles.takenText]}>{t}</Text>
            </Pressable>
          );
        })}
      </View>
      {!sel && <Text style={styles.hint}>আগে তারিখ বাছাই করুন</Text>}

      <Text style={styles.label}>মোবাইল নম্বর</Text>
      <TextInput
        style={styles.input}
        placeholder="01XXXXXXXXX"
        keyboardType="phone-pad"
        maxLength={11}
        value={phone}
        onChangeText={setPhone}
      />

      <Text style={styles.sectionTitle}>পেমেন্ট</Text>

      <Text style={styles.label}>কুপন (থাকলে)</Text>
      <View style={styles.couponRow}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          placeholder="কুপন কোড লিখুন"
          autoCapitalize="none"
          value={couponInput}
          onChangeText={(t) => { setCouponInput(t); setCouponApplied(false); }}
        />
        <Pressable style={styles.applyBtn} onPress={applyCoupon}>
          <Text style={styles.applyText}>প্রয়োগ</Text>
        </Pressable>
      </View>

      <View style={styles.summary}>
        <Text style={styles.sumLine}>মূল দাম: ৳{original}</Text>
        {couponApplied && <Text style={styles.sumDiscount}>কুপন ছাড় ({DISCOUNT_PERCENT}%): −৳{discount}</Text>}
        <Text style={styles.sumTotal}>পরিশোধযোগ্য: ৳{finalPrice}</Text>
      </View>

      <Text style={styles.label}>পেমেন্টের মাধ্যম</Text>
      <View style={styles.row}>
        <Pressable onPress={() => setMethod('bkash')} style={[styles.chip, method === 'bkash' && styles.active]}>
          <Text style={method === 'bkash' && styles.activeText}>বিকাশ</Text>
        </Pressable>
        <Pressable onPress={() => setMethod('nagad')} style={[styles.chip, method === 'nagad' && styles.active]}>
          <Text style={method === 'nagad' && styles.activeText}>নগদ</Text>
        </Pressable>
      </View>
      {!method && <Text style={styles.hint}>মাধ্যম বাছাই করলে পেমেন্টের ঘরগুলো আসবে</Text>}

      {!!method && (
        <View style={styles.payBox}>
          <Text style={styles.step}>১. {methodName} অ্যাপ খুলুন</Text>
          <View style={styles.row}>
            <Pressable style={styles.payBtn} onPress={() => openPayApp(method as 'bkash' | 'nagad')}>
              <Text style={styles.payBtnText}>{methodName} অ্যাপ খুলুন</Text>
            </Pressable>
            <Pressable style={styles.payBtnOutline} onPress={() => dialUssd(method as 'bkash' | 'nagad')}>
              <Text style={styles.payBtnOutlineText}>ডায়াল ({method === 'bkash' ? '*247#' : '*167#'})</Text>
            </Pressable>
          </View>

          <Text style={styles.step}>২. Send Money করুন এই নম্বরে:</Text>
          <Text selectable style={styles.payNumber}>{PAY_NUMBER}</Text>
          <Text style={styles.step}>টাকার পরিমাণ: ৳{finalPrice} (ঠিক এই অঙ্ক পাঠান)</Text>

          <Text style={styles.step}>৩. পাঠানো শেষে নিচের ঘরগুলো পূরণ করুন:</Text>
          <TextInput
            style={styles.input}
            placeholder="যে নম্বর থেকে টাকা পাঠিয়েছেন"
            keyboardType="phone-pad"
            maxLength={11}
            value={sender}
            onChangeText={setSender}
          />
          <TextInput
            style={[styles.input, { marginTop: 10 }]}
            placeholder="ট্রানজেকশন আইডি (TrxID)"
            autoCapitalize="characters"
            maxLength={14}
            value={trxId}
            onChangeText={setTrxId}
          />

          {!canConfirm && <Text style={styles.missing}>বাকি আছে: {missing}</Text>}

          <View style={styles.slideWrap}>
            <Animated.View style={{ transform: [{ translateX: slide }], opacity: slideOpacity }}>
              <Pressable
                style={styles.confirmBtn}
                disabled={!canConfirm || busy}
                onPress={confirm}
              >
                <Text style={styles.confirmText}>{busy ? 'অপেক্ষা করুন...' : 'বুকিং কনফার্ম করুন'}</Text>
              </Pressable>
            </Animated.View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, paddingTop: 60, backgroundColor: '#fff' },
  back: { fontSize: 16, color: '#1a3c6e', marginBottom: 20 },
  title: { fontSize: 26, fontWeight: 'bold' },
  price: { fontSize: 20, color: '#1a3c6e', marginBottom: 20 },
  label: { fontSize: 18, fontWeight: '600', marginTop: 16, marginBottom: 10 },
  sectionTitle: { fontSize: 22, fontWeight: 'bold', color: '#1a3c6e', marginTop: 30 },
  hint: { fontSize: 13, color: '#888', marginTop: 8 },
  missing: { fontSize: 14, color: '#c62828', marginTop: 12, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { paddingVertical: 10, paddingHorizontal: 14, backgroundColor: '#f2f6fc', borderRadius: 10 },
  active: { backgroundColor: '#1a3c6e' },
  activeText: { color: '#fff' },
  taken: { backgroundColor: '#e0e0e0' },
  takenText: { color: '#999', textDecorationLine: 'line-through' },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 14, fontSize: 16 },
  couponRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  applyBtn: { backgroundColor: '#1a3c6e', paddingVertical: 14, paddingHorizontal: 18, borderRadius: 10 },
  applyText: { color: '#fff', fontWeight: '600' },
  summary: { backgroundColor: '#f2f6fc', borderRadius: 12, padding: 14, marginTop: 16 },
  sumLine: { fontSize: 15, color: '#555' },
  sumDiscount: { fontSize: 15, color: '#2e7d32', marginTop: 4 },
  sumTotal: { fontSize: 20, fontWeight: 'bold', color: '#1a3c6e', marginTop: 8 },
  payBox: { borderWidth: 1, borderColor: '#d5e0f2', borderRadius: 12, padding: 14, marginTop: 14 },
  step: { fontSize: 15, fontWeight: '600', marginTop: 12, marginBottom: 8 },
  payBtn: { backgroundColor: '#e2136e', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
  payBtnText: { color: '#fff', fontWeight: '600' },
  payBtnOutline: { borderWidth: 1, borderColor: '#1a3c6e', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
  payBtnOutlineText: { color: '#1a3c6e', fontWeight: '600' },
  payNumber: { fontSize: 24, fontWeight: 'bold', letterSpacing: 1, color: '#1a3c6e' },
  slideWrap: { overflow: 'hidden', marginTop: 16, minHeight: 56 },
  confirmBtn: { backgroundColor: '#1a3c6e', padding: 16, borderRadius: 12 },
  confirmText: { color: '#fff', textAlign: 'center', fontSize: 18, fontWeight: '600' },
});