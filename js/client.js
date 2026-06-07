import { db, auth } from "./firebase-config.js";
import { protectRoute } from "./auth.js";
import { 
    collection, 
    getDocs, 
    addDoc, 
    query, 
    where, 
    onSnapshot,
    doc,
    getDoc,
    updateDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// 1. حماية الصفحة: عميل فقط!
protectRoute("client");

// متغيرات لحفظ البيانات المؤقتة أثناء فتح الـ Modal
let selectedCategoryName = "";
let selectedPricePerKg = 0;

// 🌟 متغيرات التحكم في الـ Pagination والـ Pie Chart والـ Filter للعميل (الجدول)
let clientRequestsArray = [];
let clientCurrentPage = 1;
const clientRowsPerPage = 5; // عدد الطلبات المعروضة في كل صفحة بالجدول
let clientPieChartInstance = null;

// 🌟 [جديد] متغيرات التحكم في الـ Pagination لكروت المخلفات (الأسعار)
let categoriesArray = [];
let categoriesCurrentPage = 1;
const categoriesPerPage = 6; // عرض 6 كروت كحد أقصى في الصفحة (صفين متناسقين × 3 كروت)

document.addEventListener("DOMContentLoaded", () => {
    // تشغيل الدوال الأساسية بمجرد تحميل الصفحة
    fetchCategories();
    setupModalCalculation();
    setupOrderSubmission();
    fetchMyRequests();
    setupLogoutButton(); 

    // مستمع حدث لتغيير الفلتر الديناميكي للجدول
    const categoryFilter = document.getElementById("categoryFilter");
    if (categoryFilter) {
        categoryFilter.addEventListener("change", () => {
            clientCurrentPage = 1; // إرجاع المستخدم للصفحة الأولى عند تغيير الفلتر
            displayPaginatedTable(); // إعادة بناء الجدول بالبيانات المفلترة
        });
    }
});

// ========================================================
// دالة تسجيل الخروج السريع والآمن للعميل
// ========================================================
function setupLogoutButton() {
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            signOut(auth)
                .then(() => {
                    window.location.href = "../auth.html";
                })
                .catch((err) => {
                    console.error("❌ خطأ أثناء تسجيل خروج العميل:", err);
                });
        });
    }
}

// ========================================================
// 2. جلب الأنواع والأسعار وتخزينها في مصفوفة لتشغيل الـ Pagination للكروت
// ========================================================
async function fetchCategories() {
    const categoriesContainer = document.getElementById("categoriesContainer");
    const categoryFilter = document.getElementById("categoryFilter");
    if (!categoriesContainer) return;

    try {
        const querySnapshot = await getDocs(collection(db, "categories"));
        categoriesArray = []; // تفريغ المصفوفة لتحديث البيانات لايف

        // تنظيف الفلتر وإعادة وضع الاختيار الافتراضي فقط
        if (categoryFilter) {
            categoryFilter.innerHTML = `<option value="all">كل الفئات</option>`;
        }

        if (querySnapshot.empty) {
            categoriesContainer.innerHTML = `<div class="col-12 text-center text-muted py-4">لا توجد مخلفات متاحة للبيع حالياً.</div>`;
            buildCategoriesPaginationControls(0);
            return;
        }

        querySnapshot.forEach((doc) => {
            const category = doc.data();
            categoriesArray.push(category); // حفظ الفئة في المصفوفة العامة للـ Pagination

            // حقن الفئة داخل قائمة الفلتر تلقائياً من الفايربيز
            if (categoryFilter && category.name) {
                const option = document.createElement("option");
                option.value = category.name;
                option.innerText = category.name;
                categoryFilter.appendChild(option);
            }
        });

        // 🌟 استدعاء دالة العرض المقسم للكروت بعد تجميع البيانات بنجاح
        displayPaginatedCategories();

    } catch (error) {
        console.error("Error fetching categories:", error);
    }
}

// ========================================================
// [جديد] دالة تقطيع مصفوفة الكروت وعرض 6 كروت فقط في الصفحة
// ========================================================
function displayPaginatedCategories() {
    const categoriesContainer = document.getElementById("categoriesContainer");
    if (!categoriesContainer) return;

    categoriesContainer.innerHTML = ""; // تفريغ الحاوية قبل الرسم الجديد

    // حساب مؤشرات البداية والنهاية للصفحة الحالية
    const startIndex = (categoriesCurrentPage - 1) * categoriesPerPage;
    const endIndex = startIndex + categoriesPerPage;
    const paginatedCategories = categoriesArray.slice(startIndex, endIndex);

    // رسم الكروت المقطعة (6 كروت كحد أقصى) لضمان تناسق الـ Grid
    paginatedCategories.forEach((category) => {
        const cardHTML = `
            <div class="col-md-6 col-xl-4">
                <div class="card card-product shadow-sm border p-3 h-100 d-flex flex-column justify-content-between bg-white">
                    <div>
                        <div class="d-flex align-items-center justify-content-between mb-2">
                            <h5 class="fw-bold text-dark mb-0">${category.name}</h5>
                            <span class="fs-4 text-success"><i class="bi bi-box-seam"></i></span>
                        </div>
                        <p class="text-muted small mb-3">ساهم في الحفاظ على البيئة وبع فائض الـ ${category.name} المتوفر لديك.</p>
                    </div>
                    <div class="d-flex align-items-center justify-content-between border-top pt-2">
                        <div>
                            <span class="text-secondary small d-block">سعر الكيلو</span>
                            <b class="text-success fs-5">${category.pricePerKg} ج.م</b>
                        </div>
                        <button class="btn btn-sm btn-success open-order-modal d-flex align-items-center gap-1 px-3 py-2 rounded-3" 
                                data-name="${category.name}" 
                                data-price="${category.pricePerKg}"
                                data-bs-toggle="modal" 
                                data-bs-target="#orderModal">
                            <i class="bi bg-transparent bi-plus-circle me-1"></i> طلب تجميع
                        </button>
                    </div>
                </div>
            </div>
        `;
        categoriesContainer.innerHTML += cardHTML;
    });

    // ربط أزرار الكروت المعروضة حالياً لفتح المودال وتمرير البيانات
    setupCardButtons();

    // بناء أزرار التحكم بالصفحات أسفل الكروت مباشرة
    buildCategoriesPaginationControls(categoriesArray.length);
}

// ========================================================
// [جديد] دالة إنشاء أزرار التنقل (السابق / التالي / الأرقام) للكروت
// ========================================================
function buildCategoriesPaginationControls(totalItems) {
    const paginationContainer = document.getElementById("categoriesPagination");
    if (!paginationContainer) return;

    paginationContainer.innerHTML = "";
    const totalPages = Math.ceil(totalItems / categoriesPerPage);

    // لو البيانات كلها صفحة واحدة أو أقل، لا داعي لعرض أزرار التنقل
    if (totalPages <= 1) return; 

    // زر السابق
    paginationContainer.innerHTML += `
        <li class="page-item ${categoriesCurrentPage === 1 ? 'disabled' : ''}">
            <button class="page-link btn btn-sm btn-outline-success px-3" data-page="${categoriesCurrentPage - 1}">السابق</button>
        </li>
    `;

    // طباعة أرقام الصفحات ديناميكياً
    for (let i = 1; i <= totalPages; i++) {
        paginationContainer.innerHTML += `
            <li class="page-item ${categoriesCurrentPage === i ? 'active' : ''}">
                <button class="page-link btn btn-sm ${categoriesCurrentPage === i ? 'btn-success text-white' : 'btn-outline-success'} px-3" data-page="${i}">${i}</button>
            </li>
        `;
    }

    // زر التالي
    paginationContainer.innerHTML += `
        <li class="page-item ${categoriesCurrentPage === totalPages ? 'disabled' : ''}">
            <button class="page-link btn btn-sm btn-outline-success px-3" data-page="${categoriesCurrentPage + 1}">التالي</button>
        </li>
    `;

    // ربط أحداث الضغط على الأزرار لتحديث كروت الصفحة فوراً
    paginationContainer.querySelectorAll(".page-link").forEach(button => {
        button.addEventListener("click", (e) => {
            const clickedPage = parseInt(e.target.getAttribute("data-page"));
            if (clickedPage >= 1 && clickedPage <= totalPages) {
                categoriesCurrentPage = clickedPage;
                displayPaginatedCategories();
                
                // سكرول سلس لأعلى الحاوية عند الانتقال للصفحة التالية
                document.getElementById("categoriesContainer").scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    });
}

// دالة لربط الزراير بعد ما الكروت تترسم في الـ HTML
function setupCardButtons() {
    const buttons = document.querySelectorAll(".open-order-modal");
    buttons.forEach(button => {
        button.addEventListener("click", (e) => {
            const targetBtn = e.currentTarget;
            selectedCategoryName = targetBtn.getAttribute("data-name");
            selectedPricePerKg = parseFloat(targetBtn.getAttribute("data-price"));

            document.getElementById("modalCategoryName").innerText = selectedCategoryName;
            document.getElementById("orderQuantity").value = "";
            document.getElementById("totalPriceDisplay").innerText = "0";
        });
    });
}

// ========================================================
// 3. الحسبة التلقائية جوه الـ Modal (الكمية × السعر)
// ========================================================
function setupModalCalculation() {
    const quantityInput = document.getElementById("orderQuantity");
    const totalPriceDisplay = document.getElementById("totalPriceDisplay");

    if (quantityInput) {
        quantityInput.addEventListener("input", (e) => {
            const quantity = parseFloat(e.target.value) || 0;
            if (quantity < 0) {
                e.target.value = 0;
                return;
            }
            const total = quantity * selectedPricePerKg;
            totalPriceDisplay.innerText = total.toFixed(2);
        });
    }
}

// ========================================================
// 4. إرسال الطلب وحفظه في الـ Firestore بالاسم الحقيقي للعميل
// ========================================================
function setupOrderSubmission() {
    const orderForm = document.getElementById("orderForm");
    if (!orderForm) return;

    orderForm.addEventListener("submit", async (e) => {
        e.preventDefault();

        const user = auth.currentUser;
        if (!user) return;

        const quantity = parseFloat(document.getElementById("orderQuantity").value);
        const location = document.getElementById("orderLocation").value;
        const phone = document.getElementById("orderPhone").value;
        const suggestedDate = document.getElementById("orderDate").value;
        const totalPrice = quantity * selectedPricePerKg;

        if (!quantity || !location || !phone || !suggestedDate) {
            alert("برجاء ملء جميع الخانات!");
            return;
        }

        try {
            let actualClientName = user.displayName || "عميل GreenBin";
            try {
                const userDoc = await getDoc(doc(db, "users", user.uid));
                if (userDoc.exists() && userDoc.data().name) {
                    actualClientName = userDoc.data().name; 
                }
            } catch (nameErr) {
                console.error("Error fetching actual user name, using fallback:", nameErr);
            }

            await addDoc(collection(db, "requests"), {
                clientId: user.uid,              
                userId: user.uid,                
                clientName: actualClientName,    
                categoryName: selectedCategoryName,
                pricePerKg: selectedPricePerKg,
                quantity: quantity,
                totalPrice: totalPrice,
                location: location,
                phone: phone,
                suggestedDate: suggestedDate,
                status: "Pending",               
                createdAt: new Date().toISOString()
            });

            const modalElement = document.getElementById("orderModal");
            if (modalElement) {
                let modal = bootstrap.Modal.getInstance(modalElement);
                if (!modal) modal = new bootstrap.Modal(modalElement);
                modal.hide();
                
                const closeBtn = modalElement.querySelector('[data-bs-dismiss="modal"]');
                if (closeBtn) closeBtn.click();
            }

            setTimeout(() => {
                document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
                document.body.style.overflow = 'auto';
                document.body.style.paddingRight = '0px';
                document.body.removeAttribute('aria-hidden');
            }, 50);

            alert("تم إرسال طلبك بنجاح! وسيتواصل معك المندوب.");

        } catch (error) {
            alert("حدث خطأ أثناء إرسال الطلب: " + error.message);
        }
    });
}

// ========================================================
// 5. جلب "تاريخ طلباتي" لايف للعميل الحالي + بناء الـ Pagination والـ Pie Chart للجدول
// ========================================================
function fetchMyRequests() {
    auth.onAuthStateChanged((user) => {
        if (user) {
            listenToLiveNotifications(user.uid);

            const q = query(collection(db, "requests"), where("clientId", "==", user.uid));
            
            onSnapshot(q, (querySnapshot) => {
                clientRequestsArray = [];
                const chartData = {};
                let totalWeight = 0;

                querySnapshot.forEach((doc) => {
                    const req = doc.data();
                    clientRequestsArray.push({ id: doc.id, ...req });

                    if (req.status === "Completed") {
                        const name = req.categoryName || "أخرى";
                        const qty = parseFloat(req.quantity) || 0;
                        chartData[name] = (chartData[name] || 0) + qty;
                        totalWeight += qty;
                    }
                });

                updateClientPieChart(chartData, totalWeight);

                // استدعاء عرض الجدول (يتعامل داخلياً مع الفلتر المختار حالياً والـ Pagination الخاص به)
                displayPaginatedTable();
            });
        }
    });
}

// ========================================================
// دالة تقطيع المصفوفة المفلترة وعرض أسطر الجدول للعميل
// ========================================================
function displayPaginatedTable() {
    const tableBody = document.getElementById("requestsTableBody");
    const categoryFilter = document.getElementById("categoryFilter");
    if (!tableBody) return;

    const selectedFilter = categoryFilter ? categoryFilter.value : "all";

    // تصفية بيانات الجدول بناءً على الفئة المختارة ديناميكياً
    const filteredRequests = clientRequestsArray.filter(req => {
        if (selectedFilter === "all") return true;
        return req.categoryName === selectedFilter;
    });

    const totalItems = filteredRequests.length;
    const totalPages = Math.ceil(totalItems / clientRowsPerPage);

    if (clientCurrentPage > totalPages && totalPages > 0) {
        clientCurrentPage = totalPages;
    }

    const startIndex = (clientCurrentPage - 1) * clientRowsPerPage;
    const endIndex = startIndex + clientRowsPerPage;
    
    const paginatedItems = filteredRequests.slice(startIndex, endIndex);

    tableBody.innerHTML = "";

    if (paginatedItems.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-4">لا توجد طلبات تطابق الفئة المختارة.</td></tr>`;
        buildPaginationControls(0);
        return;
    }

    paginatedItems.forEach((req) => {
        let statusBadge = "";
        if (req.status === "Pending") statusBadge = '<span class="badge bg-warning-subtle text-warning border border-warning rounded-pill px-3 py-1">قيد الانتظار</span>';
        else if (req.status === "Accepted") statusBadge = '<span class="badge bg-info-subtle text-info border border-info rounded-pill px-3 py-1">تم القبول</span>';
        else if (req.status === "Completed") statusBadge = '<span class="badge bg-success-subtle text-success border border-success rounded-pill px-3 py-1">تم الاستلام</span>';

        const rowHTML = `
            <tr>
                <td><span class="badge bg-light text-dark border px-2 py-1 fs-6">${req.categoryName}</span></td>
                <td><b class="text-dark">${req.quantity}</b> كيلو</td>
                <td class="text-success fw-bold">${req.totalPrice} جنيه</td>
                <td><span class="text-muted"><i class="bi bi-calendar-check me-1"></i>${req.suggestedDate}</span></td>
                <td>${statusBadge}</td>
            </tr>
        `;
        tableBody.innerHTML += rowHTML;
    });

    buildPaginationControls(totalItems);
}

// دالة بناء أزرار الانتقال والـ Pagination أسفل جدول الطلبات
function buildPaginationControls(totalItems) {
    const paginationContainer = document.getElementById("clientPagination");
    if (!paginationContainer) return;

    paginationContainer.innerHTML = "";
    const totalPages = Math.ceil(totalItems / clientRowsPerPage);

    if (totalPages <= 1) return; 

    // زر السابق
    paginationContainer.innerHTML += `
        <li class="page-item ${clientCurrentPage === 1 ? 'disabled' : ''}">
            <button class="page-link" data-page="${clientCurrentPage - 1}">السابق</button>
        </li>
    `;

    // أرقام الصفحات التتابعية للجدول
    for (let i = 1; i <= totalPages; i++) {
        paginationContainer.innerHTML += `
            <li class="page-item ${clientCurrentPage === i ? 'active' : ''}">
                <button class="page-link" data-page="${i}">${i}</button>
            </li>
        `;
    }

    // زر التالي
    paginationContainer.innerHTML += `
        <li class="page-item ${clientCurrentPage === totalPages ? 'disabled' : ''}">
            <button class="page-link" data-page="${clientCurrentPage + 1}">التالي</button>
        </li>
    `;

    // ربط أكشن الضغط على الأزرار لتحديث الجدول فوراً
    paginationContainer.querySelectorAll(".page-link").forEach(button => {
        button.addEventListener("click", (e) => {
            const clickedPage = parseInt(e.target.getAttribute("data-page"));
            if (clickedPage >= 1 && clickedPage <= totalPages) {
                clientCurrentPage = clickedPage;
                displayPaginatedTable();
            }
        });
    });
}

// ========================================================
// 🌟 دالة إنشاء ورسم الـ Pie Chart لمساهمات العميل الناجحة
// ========================================================
function updateClientPieChart(dataObj, totalWeight) {
    const canvasContext = document.getElementById("clientPieChart");
    if (!canvasContext) return;

    if (clientPieChartInstance) {
        clientPieChartInstance.destroy();
    }

    if (Object.keys(dataObj).length === 0) {
        clientPieChartInstance = new Chart(canvasContext, {
            type: 'doughnut',
            data: {
                labels: ['ابدأ ببيع أول شحنة لك!'],
                datasets: [{ data: [1], backgroundColor: ['#e2e8f0'], borderWidth: 0 }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom' }
                }
            }
        });
        return;
    }

    clientPieChartInstance = new Chart(canvasContext, {
        type: 'pie',
        data: {
            labels: Object.keys(dataObj),
            datasets: [{
                data: Object.values(dataObj),
                backgroundColor: ['#198754', '#0d6efd', '#ffc107', '#dc3545', '#6f42c1'],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
                title: { 
                    display: true, 
                    text: `مجموع ما تم تدويره: ${totalWeight} كيلو`, 
                    font: { size: 13, weight: 'bold' } 
                }
            }
        }
    });
}

// ========================================================
// 6. الاستماع للإشعارات اللحظية (Real-time Live Notifications)
// ========================================================
function listenToLiveNotifications(currentUserId) {
    const q = query(
        collection(db, "notifications"), 
        where("userId", "==", currentUserId), 
        where("status", "==", "unread")
    );
    
    onSnapshot(q, (snapshot) => {
        snapshot.forEach(async (docSnap) => {
            const notif = docSnap.data();
            const notifId = docSnap.id;

            const toastElement = document.getElementById('greenBinToast');
            const toastMessage = document.getElementById('toastMessage');
            
            if (toastElement && toastMessage) {
                toastMessage.innerText = notif.message;
                
                const bsToast = new bootstrap.Toast(toastElement);
                bsToast.show();

                try {
                    await updateDoc(doc(db, "notifications", notifId), { status: "read" });
                } catch (err) {
                    console.error("Error updating notification status:", err);
                }
            }
        });
    });
}