// State Management
let memos = JSON.parse(localStorage.getItem('memos')) || [];
const defaultCategories = [
    '人工呼吸器', 'NHF', '酸素療法', '呼吸生理', '解剖', 'アブレーション', 
    'ペースメーカー', '吸引', '聴診', '心電図', '疾患', '透析', 
    '薬', '敗血症', 'レントゲン', '薬剤', 'CE機器', 'オペ室'
];
let customCategories = JSON.parse(localStorage.getItem('custom_categories')) || [];
let currentEditId = null;
let currentFiles = []; 
let viewerIndex = 0;
let viewerFiles = [];
let isDirty = false;

// DOM Elements
let tabBtns, tabContents, globalControls, memoTitleInput, memoPointsInput, 
    memoDateInput, memoCategorySelect, memoSummaryInput, memoContentInput, 
    fileInput, dropArea, filePreviewContainer, saveBtn, cancelEditBtn, 
    searchInput, sortSelect, memoListContainer, categoryViewContainer, 
    dateViewContainer, recentMemosContainer, homeSearchInput,
    viewerModal, viewerContent, viewerCloseBtn, prevBtn, nextBtn, viewerIndexDisplay,
    categoryModal, addCategoryBtn, confirmAddCategoryBtn, cancelAddCategoryBtn, newCategoryInput;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Assign DOM Elements
    tabBtns = document.querySelectorAll('.tab-btn');
    tabContents = document.querySelectorAll('.tab-content');
    globalControls = document.getElementById('global-controls');
    memoTitleInput = document.getElementById('memo-title');
    memoPointsInput = document.getElementById('memo-points');
    memoDateInput = document.getElementById('memo-date');
    memoCategorySelect = document.getElementById('memo-category');
    memoSummaryInput = document.getElementById('memo-summary');
    memoContentInput = document.getElementById('memo-content');
    fileInput = document.getElementById('file-input');
    dropArea = document.getElementById('drop-area');
    filePreviewContainer = document.getElementById('file-preview-container');
    saveBtn = document.getElementById('save-btn');
    cancelEditBtn = document.getElementById('cancel-edit-btn');
    searchInput = document.getElementById('search-input');
    sortSelect = document.getElementById('sort-select');
    memoListContainer = document.getElementById('memo-list');
    categoryViewContainer = document.getElementById('category-view');
    dateViewContainer = document.getElementById('date-view');
    recentMemosContainer = document.getElementById('recent-memos');
    homeSearchInput = document.getElementById('home-search-input');
    viewerModal = document.getElementById('viewer-modal');
    viewerContent = document.getElementById('viewer-content');
    viewerCloseBtn = document.getElementById('close-viewer');
    prevBtn = document.getElementById('prev-btn');
    nextBtn = document.getElementById('next-btn');
    viewerIndexDisplay = document.getElementById('viewer-index');
    categoryModal = document.getElementById('category-modal');
    addCategoryBtn = document.getElementById('add-category-btn');
    confirmAddCategoryBtn = document.getElementById('confirm-add-category');
    cancelAddCategoryBtn = document.getElementById('cancel-add-category');
    newCategoryInput = document.getElementById('new-category-name');

    // Attach Event Listeners
    setupEventListeners();
    
    const today = new Date().toISOString().split('T')[0];
    memoDateInput.value = today;
    updateCategoryOptions();
    restoreDraft();
    renderActiveTabContent();
});

function setupEventListeners() {
    addCategoryBtn.onclick = () => {
        categoryModal.classList.add('active');
        newCategoryInput.value = '';
        newCategoryInput.focus();
    };

    confirmAddCategoryBtn.onclick = () => {
        const newCat = newCategoryInput.value.trim();
        if (newCat && ![...defaultCategories, ...customCategories].includes(newCat)) {
            customCategories.push(newCat);
            localStorage.setItem('custom_categories', JSON.stringify(customCategories));
            updateCategoryOptions();
            memoCategorySelect.value = newCat;
        }
        categoryModal.classList.remove('active');
    };

    cancelAddCategoryBtn.onclick = () => categoryModal.classList.remove('active');

    tabBtns.forEach(btn => {
        btn.onclick = () => {
            const targetTab = btn.getAttribute('data-tab');
            const activeTab = document.querySelector('.tab-content.active');
            if (activeTab.id === 'create-tab' && targetTab !== 'create-tab' && isDirty) {
                if (!confirm('保存されていない変更があります。移動しますか？')) return;
            }
            tabBtns.forEach(b => b.classList.toggle('active', b === btn));
            tabContents.forEach(c => c.classList.toggle('active', c.id === targetTab));
            renderActiveTabContent();
        };
    });

    homeSearchInput.oninput = () => {
        searchInput.value = homeSearchInput.value;
        if (searchInput.value) {
            document.getElementById('tab-list').click();
            renderMemoList();
        }
    };

    dropArea.onclick = () => fileInput.click();
    fileInput.onchange = (e) => handleFiles(e.target.files);
    dropArea.ondragover = (e) => { e.preventDefault(); dropArea.classList.add('drag-over'); };
    dropArea.ondragleave = () => dropArea.classList.remove('drag-over');
    dropArea.ondrop = (e) => { e.preventDefault(); dropArea.classList.remove('drag-over'); handleFiles(e.dataTransfer.files); };

    saveBtn.onclick = handleSave;
    cancelEditBtn.onclick = handleCancel;
    
    searchInput.oninput = renderActiveTabContent;
    sortSelect.onchange = renderActiveTabContent;

    viewerCloseBtn.onclick = () => {
        viewerModal.classList.remove('active');
        viewerContent.innerHTML = '';
    };

    prevBtn.onclick = (e) => { e.stopPropagation(); viewerIndex = (viewerIndex - 1 + viewerFiles.length) % viewerFiles.length; updateViewer(); };
    nextBtn.onclick = (e) => { e.stopPropagation(); viewerIndex = (viewerIndex + 1) % viewerFiles.length; updateViewer(); };
    viewerModal.onclick = (e) => { if (e.target === viewerModal) viewerModal.classList.remove('active'); };

    [memoTitleInput, memoPointsInput, memoSummaryInput, memoContentInput, memoDateInput, memoCategorySelect].forEach(el => el.oninput = () => { isDirty = true; saveDraft(); });

    document.addEventListener('click', handleGlobalClick);
}

function handleGlobalClick(e) {
    const viewTrigger = e.target.closest('[data-action="view"]');
    if (viewTrigger) {
        e.stopPropagation();
        const card = viewTrigger.closest('.memo-card');
        const memoId = card.dataset.id;
        const index = parseInt(viewTrigger.dataset.index);
        openViewerFromCard(memoId, index);
        return;
    }

    const deleteBtn = e.target.closest('[data-action="delete"]');
    if (deleteBtn) {
        e.stopPropagation();
        deleteMemo(deleteBtn.dataset.id);
        return;
    }

    const editCard = e.target.closest('[data-action="edit"]');
    if (editCard) {
        loadMemoForEdit(editCard.dataset.id);
        return;
    }
}

// Category Management
function updateCategoryOptions() {
    const allCategories = [...defaultCategories, ...customCategories];
    memoCategorySelect.innerHTML = allCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
}

addCategoryBtn.onclick = () => {
    categoryModal.classList.add('active');
    newCategoryInput.value = '';
    newCategoryInput.focus();
};

confirmAddCategoryBtn.onclick = () => {
    const newCat = newCategoryInput.value.trim();
    if (newCat && ![...defaultCategories, ...customCategories].includes(newCat)) {
        customCategories.push(newCat);
        localStorage.setItem('custom_categories', JSON.stringify(customCategories));
        updateCategoryOptions();
        memoCategorySelect.value = newCat;
    }
    categoryModal.classList.remove('active');
};

cancelAddCategoryBtn.onclick = () => categoryModal.classList.remove('active');

// Tab Switching
tabBtns.forEach(btn => {
    btn.onclick = () => {
        const targetTab = btn.getAttribute('data-tab');
        const activeTab = document.querySelector('.tab-content.active');
        if (activeTab.id === 'create-tab' && targetTab !== 'create-tab' && isDirty) {
            if (!confirm('保存されていない変更があります。移動しますか？')) return;
        }
        tabBtns.forEach(b => b.classList.toggle('active', b === btn));
        tabContents.forEach(c => c.classList.toggle('active', c.id === targetTab));
        renderActiveTabContent();
    };
});

function renderActiveTabContent() {
    const activeTabId = document.querySelector('.tab-content.active').id;
    const contentArea = document.querySelector('.content-area');
    if (contentArea) contentArea.scrollTop = 0;

    if (activeTabId === 'create-tab' || activeTabId === 'home-tab') {
        globalControls.classList.add('hidden');
    } else {
        globalControls.classList.remove('hidden');
    }

    if (activeTabId === 'home-tab') renderRecentMemos();
    if (activeTabId === 'list-tab') renderMemoList();
    if (activeTabId === 'category-tab') renderCategoryView();
    if (activeTabId === 'date-tab') renderDateView();
    if (activeTabId !== 'create-tab' && !currentEditId) resetForm();
}

function renderRecentMemos() {
    const sorted = [...memos].sort((a, b) => new Date(b.updatedAt || b.date) - new Date(a.updatedAt || a.date));
    const recent = sorted.slice(0, 3);
    recentMemosContainer.innerHTML = recent.length ? recent.map(m => createMemoCard(m)).join('') : '<div class="empty-state">まだメモがありません</div>';
}

// File Handling
dropArea.onclick = () => fileInput.click();
fileInput.onchange = (e) => handleFiles(e.target.files);
dropArea.ondragover = (e) => { e.preventDefault(); dropArea.classList.add('drag-over'); };
dropArea.ondragleave = () => dropArea.classList.remove('drag-over');
dropArea.ondrop = (e) => { e.preventDefault(); dropArea.classList.remove('drag-over'); handleFiles(e.dataTransfer.files); };

async function handleFiles(files) {
    for (const file of Array.from(files)) {
        if (file.type.startsWith('image/')) {
            const compressed = await compressImage(file);
            currentFiles.push({ type: 'image', data: compressed });
        } else if (file.type === 'application/pdf') {
            const pdfData = await fileToDataURL(file);
            currentFiles.push({ type: 'pdf', data: pdfData, name: file.name });
        }
        isDirty = true; saveDraft(); renderFilePreviews();
    }
}

function fileToDataURL(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.readAsDataURL(file);
    });
}

function compressImage(file, maxWidth = 1000, quality = 0.7) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let { width, height } = img;
                if (width > maxWidth) { height = (maxWidth / width) * height; width = maxWidth; }
                canvas.width = width; canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
        };
    });
}

function renderFilePreviews() {
    filePreviewContainer.innerHTML = currentFiles.map((file, i) => {
        if (file.type === 'image') {
            return `<div class="preview-item"><img src="${file.data}"><button class="remove-img" onclick="removeFile(${i})">×</button></div>`;
        } else {
            return `<div class="preview-item pdf-preview"><span class="icon">📄</span><span>PDF</span><button class="remove-img" onclick="removeFile(${i})">×</button></div>`;
        }
    }).join('');
}

function removeFile(index) {
    currentFiles.splice(index, 1);
    isDirty = true; saveDraft(); renderFilePreviews();
}

// Viewer Logic
function openViewer(files, index) {
    viewerFiles = files;
    viewerIndex = index;
    viewerModal.classList.add('active');
    updateViewer();
}

function updateViewer() {
    const file = viewerFiles[viewerIndex];
    viewerContent.innerHTML = '';
    
    if (file.type === 'image' || typeof file === 'string') {
        const src = typeof file === 'string' ? file : file.data;
        const img = document.createElement('img');
        img.src = src;
        viewerContent.appendChild(img);
    } else if (file.type === 'pdf') {
        const iframe = document.createElement('iframe');
        iframe.src = file.data;
        viewerContent.appendChild(iframe);
    }
    
    viewerIndexDisplay.textContent = `${viewerIndex + 1} / ${viewerFiles.length}`;
    prevBtn.style.visibility = viewerFiles.length > 1 ? 'visible' : 'hidden';
    nextBtn.style.visibility = viewerFiles.length > 1 ? 'visible' : 'hidden';
}

viewerCloseBtn.onclick = () => {
    viewerModal.classList.remove('active');
    viewerContent.innerHTML = ''; // Clear content on close
};

prevBtn.onclick = (e) => { e.stopPropagation(); viewerIndex = (viewerIndex - 1 + viewerFiles.length) % viewerFiles.length; updateViewer(); };
nextBtn.onclick = (e) => { e.stopPropagation(); viewerIndex = (viewerIndex + 1) % viewerFiles.length; updateViewer(); };
viewerModal.onclick = (e) => { if (e.target === viewerModal) viewerModal.classList.remove('active'); };

// Expose to global scope for inline onclick
window.openViewerFromCard = openViewerFromCard;
window.loadMemoForEdit = loadMemoForEdit;
window.deleteMemo = deleteMemo;

function handleCancel() {
    if (isDirty && !confirm('編集を破棄しますか？')) return;
    resetForm();
    document.getElementById('tab-list').click();
}

function handleSave() {
    const title = memoTitleInput.value.trim();
    const points = memoPointsInput.value.trim();
    const summary = memoSummaryInput.value.trim();
    const content = memoContentInput.value.trim();
    if (!title && !content && !summary && !points && !currentFiles.length) return alert('入力してください');

    const memoData = {
        id: currentEditId || Date.now(),
        title: title || '無題',
        date: memoDateInput.value,
        category: memoCategorySelect.value,
        points: points,
        summary: summary,
        content: content,
        attachments: [...currentFiles],
        updatedAt: new Date().toISOString()
    };

    const index = memos.findIndex(m => String(m.id) === String(currentEditId));
    if (index !== -1) memos[index] = memoData;
    else memos.unshift(memoData);

    try {
        localStorage.setItem('memos', JSON.stringify(memos));
        clearDraft(); alert('保存しました'); resetForm();
        document.getElementById('tab-list').click();
    } catch (e) { console.error(e); alert('容量不足です。画像を減らすか、ブラウザのキャッシュを確認してください。'); }
}

// Rendering Logic
function getFilteredAndSortedMemos() {
    const filter = searchInput.value.toLowerCase();
    const mode = sortSelect.value;
    let filtered = memos.filter(m => 
        (m.title && m.title.toLowerCase().includes(filter)) || 
        (m.points && m.points.toLowerCase().includes(filter)) || // Added
        (m.summary && m.summary.toLowerCase().includes(filter)) || 
        (m.content && m.content.toLowerCase().includes(filter))
    );
    return filtered.sort((a, b) => {
        if (mode === 'newest') return new Date(b.date) - new Date(a.date);
        if (mode === 'oldest') return new Date(a.date) - new Date(b.date);
        if (mode === 'title') return a.title.localeCompare(b.title);
        if (mode === 'category') return a.category.localeCompare(b.category);
        return 0;
    });
}

function createMemoCard(memo) {
    const pointsHtml = memo.points ? `<div class="card-points" style="font-size: 0.8rem; color: #475569; background: #fffbeb; padding: 0.3rem 0.5rem; border-radius: 6px; border: 1px solid #fde68a;"><strong>要点:</strong> ${escapeHtml(memo.points)}</div>` : '';
    const summaryHtml = memo.summary ? `<div class="card-summary" style="font-weight: 600; font-size: 0.85rem; color: #1e293b; background: #f8fafc; padding: 0.4rem; border-radius: 4px; border-left: 3px solid var(--primary-color);">${escapeHtml(memo.summary)}</div>` : '';
    
    // Support both old 'images' and new 'attachments'
    const attachments = memo.attachments || (memo.images ? memo.images.map(img => ({ type: 'image', data: img })) : []);
    
    const attachmentHtml = attachments.length ? `
        <div class="memo-card-attachments">
            ${attachments.map((file, i) => {
                const src = (file.type === 'image' || typeof file === 'string') ? (typeof file === 'string' ? file : file.data) : '';
                const type = file.type || 'image';
                return `<div class="attachment-trigger" data-action="view" data-index="${i}" data-type="${type}" ${src ? `data-src="${src}"` : ''}>
                    ${type === 'image' ? `<img src="${src}" class="card-thumb">` : `<div class="card-pdf-thumb">PDF</div>`}
                </div>`;
            }).join('')}
        </div>
    ` : '';

    return `
        <div class="memo-card" data-action="edit" data-id="${memo.id}">
            <div class="card-top">
                <span class="card-title">${escapeHtml(memo.title)}</span>
                <span class="card-tag">${memo.category}</span>
            </div>
            <div class="card-date">${memo.date}</div>
            ${pointsHtml}
            ${summaryHtml}
            <div class="card-excerpt">${escapeHtml(memo.content)}</div>
            ${attachmentHtml}
            <div style="text-align:right; margin-top:4px;">
                <button class="danger-btn" data-action="delete" data-id="${memo.id}">削除</button>
            </div>
        </div>
    `;
}

function openViewerFromCard(memoId, index) {
    const memo = memos.find(m => String(m.id) === String(memoId));
    if (!memo) return;
    const attachments = memo.attachments || (memo.images ? memo.images.map(img => ({ type: 'image', data: img })) : []);
    openViewer(attachments, index);
}

function renderMemoList() {
    const sorted = getFilteredAndSortedMemos();
    memoListContainer.innerHTML = sorted.length ? sorted.map(m => createMemoCard(m)).join('') : '<div class="empty-state">ありません</div>';
}

function renderCategoryView() {
    const filtered = getFilteredAndSortedMemos();
    const groups = filtered.reduce((acc, m) => {
        acc[m.category] = acc[m.category] || [];
        acc[m.category].push(m);
        return acc;
    }, {});
    categoryViewContainer.innerHTML = Object.keys(groups).sort().map(cat => `
        <div class="group-section">
            <div class="group-header">${cat} (${groups[cat].length})</div>
            <div class="memo-grid">${groups[cat].map(m => createMemoCard(m)).join('')}</div>
        </div>
    `).join('') || '<div class="empty-state">一致するメモがありません</div>';
}

function renderDateView() {
    const filtered = getFilteredAndSortedMemos();
    const groups = filtered.reduce((acc, m) => {
        acc[m.date] = acc[m.date] || [];
        acc[m.date].push(m);
        return acc;
    }, {});
    dateViewContainer.innerHTML = Object.keys(groups).sort((a,b) => b.localeCompare(a)).map(date => `
        <div class="group-section">
            <div class="group-header">${date} (${groups[date].length})</div>
            <div class="memo-grid">${groups[date].map(m => createMemoCard(m)).join('')}</div>
        </div>
    `).join('') || '<div class="empty-state">一致するメモがありません</div>';
}

function loadMemoForEdit(id) {
    const memo = memos.find(m => String(m.id) === String(id));
    if (!memo) return;
    currentEditId = memo.id; memoTitleInput.value = memo.title; 
    memoPointsInput.value = memo.points || '';
    memoDateInput.value = memo.date;
    memoCategorySelect.value = memo.category; 
    memoSummaryInput.value = memo.summary || '';
    memoContentInput.value = memo.content;
    
    // Support both old 'images' and new 'attachments'
    if (memo.attachments) {
        currentFiles = [...memo.attachments];
    } else if (memo.images) {
        currentFiles = memo.images.map(img => ({ type: 'image', data: img }));
    } else {
        currentFiles = [];
    }
    
    renderFilePreviews();
    saveBtn.textContent = '更新する'; cancelEditBtn.classList.remove('hidden');
    isDirty = false; document.getElementById('tab-create').click();
}

function deleteMemo(id) {
    if (!confirm('削除しますか？')) return;
    memos = memos.filter(m => String(m.id) !== String(id));
    localStorage.setItem('memos', JSON.stringify(memos));
    renderActiveTabContent();
}

// Events
[memoTitleInput, memoPointsInput, memoSummaryInput, memoContentInput, memoDateInput, memoCategorySelect].forEach(el => el.oninput = () => { isDirty = true; saveDraft(); });
searchInput.oninput = renderActiveTabContent;
sortSelect.onchange = renderActiveTabContent;

function saveDraft() {
    localStorage.setItem('note_draft', JSON.stringify({
        title: memoTitleInput.value, 
        points: memoPointsInput.value,
        date: memoDateInput.value, 
        category: memoCategorySelect.value, 
        summary: memoSummaryInput.value,
        content: memoContentInput.value, 
        attachments: currentFiles, currentEditId
    }));
}

function restoreDraft() {
    const d = JSON.parse(localStorage.getItem('note_draft'));
    if (d && (d.title || d.points || d.summary || d.content || (d.attachments && d.attachments.length) || (d.images && d.images.length))) {
        memoTitleInput.value = d.title; 
        memoPointsInput.value = d.points || '';
        memoDateInput.value = d.date;
        memoCategorySelect.value = d.category; 
        memoSummaryInput.value = d.summary || '';
        memoContentInput.value = d.content;
        
        if (d.attachments) {
            currentFiles = d.attachments;
        } else if (d.images) {
            currentFiles = d.images.map(img => ({ type: 'image', data: img }));
        }
        
        currentEditId = d.currentEditId;
        if (currentEditId) { saveBtn.textContent = '更新する'; cancelEditBtn.classList.remove('hidden'); }
        renderFilePreviews(); isDirty = true;
    }
}

function clearDraft() { localStorage.removeItem('note_draft'); isDirty = false; }
function escapeHtml(s) { if(!s) return ''; const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
window.onbeforeunload = (e) => { if (isDirty) { e.preventDefault(); e.returnValue = ''; } };
