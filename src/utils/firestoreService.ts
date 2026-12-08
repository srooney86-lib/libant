import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from '../lib/firebase';
import { UniversityDataset } from '../types/libant';

const UNIVERSITIES_COLLECTION = 'universities';

/** Firestore에 저장되는 대학 데이터 문서 구조 */
interface FirestoreUniversityDoc extends UniversityDataset {
  updatedAt?: unknown;
}

/**
 * Firestore에 저장된 모든 사용자 대학 데이터셋을 최신순으로 불러옵니다.
 * - Firebase가 미설정되었거나 아직 콘솔에서 Firestore DB가 생성되지 않은 경우
 *   에러를 throw하여 호출부에서 안전하게 상태 안내를 표시할 수 있게 합니다.
 */
export async function fetchSavedUniversities(): Promise<UniversityDataset[]> {
  if (!isFirebaseConfigured || !firestoreDb) {
    return [];
  }

  const colRef = collection(firestoreDb, UNIVERSITIES_COLLECTION);
  const q = query(colRef, orderBy('updatedAt', 'desc'));
  const snapshot = await getDocs(q);

  return snapshot.docs.map((docSnap) => {
    const data = docSnap.data() as FirestoreUniversityDoc;
    return {
      id: data.id || docSnap.id,
      universityName: data.universityName,
      universityType: data.universityType,
      primaryBottleneck: data.primaryBottleneck,
      secondaryBottleneck: data.secondaryBottleneck,
      reports: data.reports ?? [],
      source: data.source ?? 'manual',
    };
  });
}

/**
 * PDF 분석 또는 수치 직접 입력으로 생성된 대학 데이터셋을 Firestore에 저장(생성/덮어쓰기)합니다.
 *
 * @param dataset 저장할 대학 데이터셋
 */
export async function saveUniversityToFirestore(
  dataset: UniversityDataset
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) {
    throw new Error('Firebase 설정(.env.local)이 완료되지 않았습니다.');
  }

  // Firestore는 undefined 값을 허용하지 않으므로 직렬화 정제를 거칩니다.
  const sanitized = JSON.parse(JSON.stringify(dataset)) as UniversityDataset;
  const docRef = doc(firestoreDb, UNIVERSITIES_COLLECTION, sanitized.id);

  await setDoc(docRef, {
    ...sanitized,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Firestore에서 특정 대학 데이터셋을 삭제합니다.
 *
 * @param datasetId 삭제할 대학 데이터셋 ID
 */
export async function deleteUniversityFromFirestore(
  datasetId: string
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) {
    throw new Error('Firebase 설정(.env.local)이 완료되지 않았습니다.');
  }

  const docRef = doc(firestoreDb, UNIVERSITIES_COLLECTION, datasetId);
  await deleteDoc(docRef);
}
