import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

// Firebase 웹 앱 설정값 (환경변수 없이 직접 연결)
const firebaseConfig = {
  apiKey: 'AIzaSyDsSv28G-to70WgSLFdGnREQr4Fu-VxAcI',
  authDomain: 'gnu-animal-archive.firebaseapp.com',
  projectId: 'gnu-animal-archive',
  storageBucket: 'gnu-animal-archive.firebasestorage.app',
  messagingSenderId: '1063478313479',
  appId: '1:1063478313479:web:e6b766feca9fdf81e5e0a2',
  measurementId: 'G-MHNY7N9KSD',
}

// Firebase 앱 초기화
const app = initializeApp(firebaseConfig)

// Google 로그인(Authentication) 및 Firestore 데이터베이스 인스턴스 내보내기
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })
export const db = getFirestore(app)
