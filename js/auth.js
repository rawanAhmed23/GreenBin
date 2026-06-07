import { auth, db } from "./firebase-config.js";
import { 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword, 
    signOut, 
    onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// ==========================================
// 1. حارس الصفحات (Route Guard)
// ==========================================
export function protectRoute(requiredRole) {
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            // 💥 حذفنا الـ alert تماماً من هنا عشان الخروج يبقى صامت ومباشر
            window.location.href = "../auth.html";
            return;
        }

        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
            const userData = userDoc.data();
            if (userData.role !== requiredRole) {
                alert("غير مصرح لك بدخول هذه الصفحة!");
                window.location.href = "../index.html"; 
            }
        } else {
            window.location.href = "../auth.html";
        }
    });
}

// ==========================================
// 2. كود صفحة تسجيل الدخول والإنشاء (UI + Firebase)
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    
    // [أ] فورمة تسجيل الدخول (Login)
    const loginForm = document.getElementById("loginForm");
    if (loginForm) { 
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const email = document.getElementById("loginEmail").value;
            const pass = document.getElementById("loginPassword").value;

            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, pass);
                const user = userCredential.user;
                const userDoc = await getDoc(doc(db, "users", user.uid));
                
                if (userDoc.exists()) {
                    const userData = userDoc.data();
                    if (userData.role === "admin") {
                        window.location.href = "./admin/dashboard.html";
                    } else {
                        window.location.href = "./client/dashboard.html";
                    }
                }
            } catch (error) {
                alert("خطأ في تسجيل الدخول: " + error.message);
            }
        });
    }

    // [ب] فورمة حساب جديد للعميل (Sign Up)
    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
        registerForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const email = document.getElementById("regEmail").value;
            const pass = document.getElementById("regPassword").value;
            const name = document.getElementById("regName").value;
            const phone = document.getElementById("regPhone").value;

            try {
                const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
                const user = userCredential.user;

                // حفظ الداتا في الـ Firestore وتحديد الـ Role كـ client
                await setDoc(doc(db, "users", user.uid), {
                    uid: user.uid,
                    name: name,
                    email: email,
                    phone: phone,
                    role: "client",
                    createdAt: new Date().toISOString()
                });

                alert("تم إنشاء حسابك بنجاح!");
                window.location.href = "./client/dashboard.html";
            } catch (error) {
                alert("خطأ في إنشاء الحساب: " + error.message);
            }
        });
    }

    // [ج] زرار تسجيل الخروج (Logout)
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            try {
                await signOut(auth);
                // 💥 حذفنا الـ alert القديم هنا كمان وتوجيه مباشر لصفحة الدخول
                window.location.href = "../auth.html"; 
            } catch (error) {
                console.error("Error signing out:", error);
            }
        });
    }
});