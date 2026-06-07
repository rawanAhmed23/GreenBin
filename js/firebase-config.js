// استيراد المكتبات من الـ CDN لتشتغل في المتصفح مباشرة
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-analytics.js";

// إعدادات مشروع GreenBin الخاص بكِ
const firebaseConfig = {
  apiKey: "AIzaSyD-DvGHq1t9bWu2LNPz2OMtdwYtrNIMzMI",
  authDomain: "greenbin-27138.firebaseapp.com",
  projectId: "greenbin-27138",
  storageBucket: "greenbin-27138.firebasestorage.app",
  messagingSenderId: "132778285785",
  appId: "1:132778285785:web:e4589a397ab5a44fdafcc8",
  measurementId: "G-MYRT293RC9"
};

// تشغيل Firebase
const app = initializeApp(firebaseConfig);

// تصدير الأدوات (Exports) عشان الملفات التانية تقدر تستخدمها
export const auth = getAuth(app);
export const db = getFirestore(app);
export const analytics = getAnalytics(app);