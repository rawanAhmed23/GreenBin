import { db } from "./firebase-config.js";
import { protectRoute } from "./auth.js";
import { 
    collection, 
    onSnapshot, 
    doc, 
    addDoc, 
    deleteDoc, 
    updateDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

import { getAuth, signOut } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// 1. حماية الصفحة فوراً: لازم يكون المستخدم المسجل أدمن
protectRoute("admin");

const auth = getAuth();

let pieChartInstance = null;
let ganttChartInstance = null;

// 🌟 متغيرات التحكم في جدول طلبات التجميع
let allRequests = [];              
let currentPage = 1;              
const rowsPerPage = 5;            
let currentCategoryFilter = "all"; 
let currentStatusFilter = "all";   

// 🌟 [جديد] متغيرات التحكم الخاصة بجدول قائمة الأسعار والفئات
let allCategories = [];
let currentCategoryPage = 1;
const categoryRowsPerPage = 5; // عدد الفئات في كل صفحة (تقدري تغيريه حسب رغبتك)

document.addEventListener("DOMContentLoaded", () => {
    initAdminRequests();
    initAdminCategories();
    setupFilterListeners(); 
    setupLogoutButton();   
});

function setupLogoutButton() {
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", () => {
            signOut(auth)
                .then(() => {
                    window.location.href = "../auth.html";
                })
                .catch((err) => {
                    console.error("❌ خطأ أثناء تسجيل الخروج:", err);
                });
        });
    }
}

// =========================================================================
// 2. إدارة طلبات التجميع والإحصائيات والرسومات البيانية (Real-time)
// =========================================================================
function initAdminRequests() {
    const tableBody = document.getElementById("adminRequestsTableBody");
    if (!tableBody) return;
    
    onSnapshot(collection(db, "requests"), (snapshot) => {
        allRequests = []; 
        
        let totalPayouts = 0; 
        let totalWeight = 0;  
        let pendingCount = 0; 
        
        const pieData = {};      
        const ganttLabels = [];  
        const ganttDates = [];   
        const ganttQuantities = []; 

        snapshot.forEach((docSnap) => {
            const req = docSnap.data();
            const id = docSnap.id;

            allRequests.push({ id, ...req });

            if (req.status === "Completed") {
                totalPayouts += (req.totalPrice || 0);
                totalWeight += (req.quantity || 0);
            }
            if (req.status === "Pending") {
                pendingCount++;
            }

            const catName = req.categoryName || "أخرى";
            pieData[catName] = (pieData[catName] || 0) + (req.quantity || 0);

            ganttLabels.push(`${req.clientName} (${req.location || 'بدون عنوان'})`);
            ganttDates.push(req.suggestedDate || "غير محدد");
            ganttQuantities.push(req.quantity || 0); 
        });

        document.getElementById("totalPayouts").innerText = totalPayouts.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        document.getElementById("totalWeight").innerText = totalWeight.toLocaleString('en-US');
        document.getElementById("pendingCount").innerText = pendingCount;

        renderPieChart(pieData);
        renderGanttChart(ganttLabels, ganttQuantities, ganttDates);
        
        renderTableData();
    });
}

function renderTableData() {
    const tableBody = document.getElementById("adminRequestsTableBody");
    if (!tableBody) return;

    const filteredRequests = allRequests.filter(req => {
        const matchesCategory = (currentCategoryFilter === "all" || req.categoryName === currentCategoryFilter);
        const matchesStatus = (currentStatusFilter === "all" || req.status === currentStatusFilter);
        return matchesCategory && matchesStatus;
    });

    const totalPages = Math.ceil(filteredRequests.length / rowsPerPage);
    if (currentPage > totalPages && totalPages > 0) {
        currentPage = totalPages;
    }

    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    const paginatedRequests = filteredRequests.slice(startIndex, endIndex);

    tableBody.innerHTML = "";
    
    if (paginatedRequests.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="8" class="text-center text-muted py-4">لا توجد طلبات جارية تطابق الفلترة المحددة حالياً.</td></tr>`;
        renderPaginationControls(0);
        return;
    }

    paginatedRequests.forEach((req) => {
        const id = req.id;
        const catName = req.categoryName || "أخرى";

        let badgeClass = "bg-warning-subtle text-warning border border-warning";
        if (req.status === "Accepted") badgeClass = "bg-info-subtle text-info border border-info";
        if (req.status === "Completed") badgeClass = "bg-success-subtle text-success border border-success";

        const clientUID = req.userId || req.clientId || "";

        tableBody.innerHTML += `
            <tr>
                <td><b class="text-dark">${req.clientName}</b></td>
                <td><span class="text-muted"><i class="bi bi-telephone me-1"></i>${req.phone}</span></td>
                <td><span class="badge bg-secondary-subtle text-secondary border border-secondary px-2 py-1">${req.categoryName}</span> <b>${req.quantity}</b> كيلو</td>
                <td class="text-success fw-bold">${req.totalPrice} ج.م</td>
                <td><small class="text-wrap d-block" style="max-width: 180px;"><i class="bi bi-geo-alt-fill text-danger me-1"></i>${req.location}</small></td>
                <td><span class="text-dark fw-medium"><i class="bi bi-calendar-event me-1 text-primary"></i>${req.suggestedDate}</span></td>
                <td><span class="badge ${badgeClass} rounded-pill px-3 py-1">${req.status}</span></td>
                <td>
                    <div class="btn-group" role="group">
                        <button class="btn btn-sm btn-outline-info change-status-btn" 
                                data-id="${id}" 
                                data-status="Accepted" 
                                data-userid="${clientUID}"
                                data-category="${catName}"
                                title="قبول الشحنة وتكليف مندوب">
                            <i class="bi bi-check-circle"></i> قبول
                        </button>
                        <button class="btn btn-sm btn-success change-status-btn" 
                                data-id="${id}" 
                                data-status="Completed" 
                                data-userid="${clientUID}"
                                data-category="${catName}"
                                title="تم استلام الوزن ودفع الكاش للعميل">
                            <i class="bi bi-cash"></i> استلمت
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    setupStatusButtons();
    renderPaginationControls(filteredRequests.length);
}

function renderPaginationControls(totalItems) {
    const paginationContainer = document.getElementById("adminPagination");
    if (!paginationContainer) return;

    paginationContainer.innerHTML = "";
    const totalPages = Math.ceil(totalItems / rowsPerPage);

    if (totalPages <= 1) return;

    paginationContainer.innerHTML += `
        <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
            <button class="page-link" data-page="${currentPage - 1}">السابق</button>
        </li>
    `;

    for (let i = 1; i <= totalPages; i++) {
        paginationContainer.innerHTML += `
            <li class="page-item ${currentPage === i ? 'active' : ''}">
                <button class="page-link" data-page="${i}">${i}</button>
            </li>
        `;
    }

    paginationContainer.innerHTML += `
        <li class="page-item ${currentPage === totalPages ? 'disabled' : ''}">
            <button class="page-link" data-page="${currentPage + 1}">التالي</button>
        </li>
    `;

    paginationContainer.querySelectorAll(".page-link").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const targetPage = parseInt(e.target.getAttribute("data-page"));
            if (targetPage >= 1 && targetPage <= totalPages) {
                currentPage = targetPage;
                renderTableData(); 
            }
        });
    });
}

function setupFilterListeners() {
    const categoryFilterSelect = document.getElementById("categoryFilter");
    const statusFilterSelect = document.getElementById("statusFilter"); 

    if (categoryFilterSelect) {
        categoryFilterSelect.addEventListener("change", (e) => {
            currentCategoryFilter = e.target.value;
            currentPage = 1; 
            renderTableData();
        });
    }

    if (statusFilterSelect) {
        statusFilterSelect.addEventListener("change", (e) => {
            currentStatusFilter = e.target.value;
            currentPage = 1; 
            renderTableData();
        });
    }
}

function renderPieChart(dataObj) {
    const ctx = document.getElementById("pieChart");
    if (!ctx) return;
    if (pieChartInstance) pieChartInstance.destroy();

    pieChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(dataObj),
            datasets: [{
                data: Object.values(dataObj),
                backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'],
                borderWidth: 4,
                borderColor: '#ffffff',
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: { 
                    position: 'bottom',
                    labels: {
                        boxWidth: 12,
                        font: { family: 'Cairo', size: 12 }
                    }
                }
            }
        }
    });
}

function renderGanttChart(labels, quantities, dates) {
    const ctx = document.getElementById("ganttChart");
    if (!ctx) return;
    if (ganttChartInstance) ganttChartInstance.destroy();

    ganttChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'حجم المشتريات المتوقع (كيلو)',
                data: quantities,
                backgroundColor: 'rgba(25, 135, 84, 0.15)',
                borderColor: '#198754',
                borderWidth: 1.5,
                barThickness: 14,
                borderRadius: 20
            }]
        },
        options: {
            indexAxis: 'y', 
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#1e293b',
                    titleFont: { family: 'Cairo', size: 13 },
                    bodyFont: { family: 'Cairo', size: 13 },
                    padding: 10,
                    callbacks: {
                        label: (context) => ` الوزن المجدول: ${context.raw} كيلو جرام`,
                        afterLabel: (context) => ` تاريخ الزيارة المقترح: ${dates[context.dataIndex]}`
                    }
                }
            },
            scales: {
                x: { 
                    display: true,
                    grid: { color: '#f1f5f9' },
                    ticks: { font: { family: 'Cairo', size: 10 } },
                    title: { display: true, text: 'الوزن الإجمالي بالكيلو جرام', font: { family: 'Cairo', size: 11, weight: 'bold' } }
                },
                y: {
                    grid: { display: false },
                    ticks: { font: { family: 'Cairo', size: 11, weight: '500' } }
                }
            }
        }
    });
}

function setupStatusButtons() {
    document.querySelectorAll(".change-status-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            const id = e.currentTarget.getAttribute("data-id");
            const newStatus = e.currentTarget.getAttribute("data-status");
            const userId = e.currentTarget.getAttribute("data-userid");
            const categoryName = e.currentTarget.getAttribute("data-category");

            try {
                await updateDoc(doc(db, "requests", id), { status: newStatus });
                console.log(`✅ تم تحديث حالة الطلب إلى ${newStatus} بنجاح.`);

                if (userId) {
                    let notificationMessage = "";
                    if (newStatus === "Accepted") {
                        notificationMessage = `🎉 تم قبول طلبك لتجميع شحنة (${categoryName})! وسيتم توجيه المندوب إلى موقعك.`;
                    } else if (newStatus === "Completed") {
                        notificationMessage = `✅ تم استلام شحنة (${categoryName}) بنجاح وتحديث الحساب. شكراً لمساهمتك في GreenBin!`;
                    }

                    if (notificationMessage) {
                        await addDoc(collection(db, "notifications"), {
                            userId: userId,
                            message: notificationMessage,
                            status: "unread",
                            createdAt: new Date().toISOString()
                        });
                        console.log("🔔 تم زرع الإشعار بنجاح في الفايرستور للعميل:", userId);
                    }
                } else {
                    console.warn("⚠️ تحذير: لم يتم إرسال إشعار لعدم توفر الـ User UID في هذا الطلب.");
                }

            } catch (err) {
                console.error("❌ خطأ أثناء تحديث الحالة أو إرسال الإشعار:", err);
            }
        });
    });
}

// =========================================================================
// 3. لوجيك إدارة وتحديد الفئات وأسعار الكيلو + [تحديث الفلتر والـ Pagination لايف]
// =========================================================================
function initAdminCategories() {
    const form = document.getElementById("addCategoryForm");
    const tableBody = document.getElementById("adminCategoriesTableBody");
    if (!form || !tableBody) return;

    // أكشن إضافة نوع جديد وسعر كيلو مخصص
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("catName").value.trim();
        const pricePerKg = parseFloat(document.getElementById("catPrice").value);

        try {
            await addDoc(collection(db, "categories"), { name, pricePerKg, createdAt: new Date().toISOString() });
            form.reset();
            alert("تم حفظ ونشر الفئة والسعر بنجاح! ستظهر فوراً عند العملاء وفلتر الطلبات.");
        } catch (err) {
            alert("خطأ أثناء الإضافة: " + err.message);
        }
    });

    // استماع لحظي للفئات والأسعار الحالية
    onSnapshot(collection(db, "categories"), (snapshot) => {
        allCategories = []; // ريست للمصفوفة الشاملة للفئات مع كل تحديث لايف
        
        const categoryFilterSelect = document.getElementById("categoryFilter");
        if (categoryFilterSelect) {
            categoryFilterSelect.innerHTML = `<option value="all">كل الفئات</option>`; 
        }

        snapshot.forEach(docSnap => {
            const cat = docSnap.data();
            allCategories.push({ id: docSnap.id, ...cat });

            if (categoryFilterSelect) {
                categoryFilterSelect.innerHTML += `<option value="${cat.name}">${cat.name}</option>`;
            }
        });
        
        if (categoryFilterSelect) {
            categoryFilterSelect.value = currentCategoryFilter;
        }
        
        // استدعاء دالة البناء الذكية لجدول الفئات
        renderCategoriesTableData();
    });
}

// 🌟 [دالة جديدة]: بناء صفوف جدول الأسعار المقسم لصفحات وتفعيل نظام الـ Inline Editing
function renderCategoriesTableData() {
    const tableBody = document.getElementById("adminCategoriesTableBody");
    if (!tableBody) return;

    // معالجة صفحات جدول الأسعار
    const totalPages = Math.ceil(allCategories.length / categoryRowsPerPage);
    if (currentCategoryPage > totalPages && totalPages > 0) {
        currentCategoryPage = totalPages;
    }

    const startIndex = (currentCategoryPage - 1) * categoryRowsPerPage;
    const endIndex = startIndex + categoryRowsPerPage;
    const paginatedCategories = allCategories.slice(startIndex, endIndex);

    tableBody.innerHTML = "";

    if (paginatedCategories.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="3" class="text-center text-muted py-3">لا توجد فئات مسجلة حتى الآن. ضيفي أول فئة!</td></tr>`;
        renderCategoryPaginationControls(0);
        return;
    }

    paginatedCategories.forEach(cat => {
        tableBody.innerHTML += `
            <tr data-id="${cat.id}">
                <td><b class="text-dark fs-6">${cat.name}</b></td>
                <td>
                    <div class="price-view-mode">
                        <span class="text-success fw-bold fs-6">${cat.pricePerKg} جنيه مصري / للكيلو</span>
                    </div>
                    <div class="price-edit-mode d-none">
                        <div class="input-group input-group-sm" style="max-width: 160px;">
                            <input type="number" class="form-control edit-price-input" value="${cat.pricePerKg}" step="0.5" min="0">
                            <span class="input-group-text fs-7">ج.م</span>
                        </div>
                    </div>
                </td>
                <td>
                    <div class="action-view-mode">
                        <button class="btn btn-sm btn-outline-primary edit-cat-btn me-1">
                            <i class="bi bi-pencil-square"></i> تعديل السعر
                        </button>
                        <button class="btn btn-sm btn-outline-danger delete-cat-btn">
                            <i class="bi bi-trash3-fill"></i> حذف
                        </button>
                    </div>
                    <div class="action-edit-mode d-none">
                        <button class="btn btn-sm btn-success save-cat-btn me-1">
                            <i class="bi bi-check-lg"></i> حفظ
                        </button>
                        <button class="btn btn-sm btn-secondary cancel-cat-btn">
                            <i class="bi bi-x-lg"></i> إلغاء
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    // ربط الأحداث والأكشن للأزرار الديناميكية
    setupCategoryRowActions();
    renderCategoryPaginationControls(allCategories.length);
}

// 🌟 [دالة جديدة]: ربط أكشنز الحذف والتعديل المباشر (Inline Edit) لصفوف جدول الأسعار
function setupCategoryRowActions() {
    // 1. زرار التعديل (فتح الواجهة المباشرة للـ Input)
    document.querySelectorAll(".edit-cat-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const row = e.currentTarget.closest("tr");
            row.querySelector(".price-view-mode").classList.add("d-none");
            row.querySelector(".action-view-mode").classList.add("d-none");
            
            row.querySelector(".price-edit-mode").classList.remove("d-none");
            row.querySelector(".action-edit-mode").classList.remove("d-none");
        });
    });

    // 2. زرار الإلغاء (الرجوع لوضع العرض العادي)
    document.querySelectorAll(".cancel-cat-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const row = e.currentTarget.closest("tr");
            row.querySelector(".price-edit-mode").classList.add("d-none");
            row.querySelector(".action-edit-mode").classList.add("d-none");
            
            row.querySelector(".price-view-mode").classList.remove("d-none");
            row.querySelector(".action-view-mode").classList.remove("d-none");
        });
    });

    // 3. زرار حفظ السعر الجديد وتحديثه في الفايرستور لايف
    document.querySelectorAll(".save-cat-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            const row = e.currentTarget.closest("tr");
            const id = row.getAttribute("data-id");
            const newPrice = parseFloat(row.querySelector(".edit-price-input").value);

            if (isNaN(newPrice) || newPrice < 0) {
                alert("برجاء إدخال سعر صحيح ومقبول!");
                return;
            }

            try {
                // تحديث الحقل في مستند الفئة بفايرستور
                await updateDoc(doc(db, "categories", id), { pricePerKg: newPrice });
                console.log(`✅ تم تحديث السعر بنجاح للفئة ذات المعرف: ${id}`);
                // الـ onSnapshot هيتكفل بتحديث الجدول تلقائياً وإرجاع وضع العرض
            } catch (err) {
                alert("خطأ أثناء تحديث السعر: " + err.message);
            }
        });
    });

    // 4. زرار حذف الفئة بالكامل
    document.querySelectorAll(".delete-cat-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
            const row = e.currentTarget.closest("tr");
            const id = row.getAttribute("data-id");
            if (confirm("هل أنتي متأكدة من حذف هذه الفئة؟ هذا الإجراء سيخفيها فوراً من قائمة تدوير العميل.")) {
                await deleteDoc(doc(db, "categories", id));
            }
        });
    });
}

// 🌟 [دالة جديدة]: بناء أرقام ومفاتيح التحكم بالـ Pagination لجدول الأسعار
function renderCategoryPaginationControls(totalItems) {
    const paginationContainer = document.getElementById("adminCategoriesPagination");
    if (!paginationContainer) return;

    paginationContainer.innerHTML = "";
    const totalPages = Math.ceil(totalItems / categoryRowsPerPage);

    if (totalPages <= 1) return; // لو الداتا صغيرة ومحتاجة صفحة واحدة نلغي الشريط

    // زر السابق
    paginationContainer.innerHTML += `
        <li class="page-item ${currentCategoryPage === 1 ? 'disabled' : ''}">
            <button class="page-link" data-cpage="${currentCategoryPage - 1}">السابق</button>
        </li>
    `;

    // أرقام الصفحات
    for (let i = 1; i <= totalPages; i++) {
        paginationContainer.innerHTML += `
            <li class="page-item ${currentCategoryPage === i ? 'active' : ''}">
                <button class="page-link" data-cpage="${i}">${i}</button>
            </li>
        `;
    }

    // زر التالي
    paginationContainer.innerHTML += `
        <li class="page-item ${currentCategoryPage === totalPages ? 'disabled' : ''}">
            <button class="page-link" data-cpage="${currentCategoryPage + 1}">التالي</button>
        </li>
    `;

    // تفعيل مستمعي الضغط للـ Pagination
    paginationContainer.querySelectorAll(".page-link").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const targetPage = parseInt(e.target.getAttribute("data-cpage"));
            if (targetPage >= 1 && targetPage <= totalPages) {
                currentCategoryPage = targetPage;
                renderCategoriesTableData(); // إعادة رسم جدول الفئات للصفحة الجديدة
            }
        });
    });
}