document.addEventListener('DOMContentLoaded', () => {
    // UI Sections
    const landingSection = document.getElementById('landing-section');
    const howSection = document.getElementById('how-section');
    const scannerSection = document.getElementById('scanner-section');
    const loadingSection = document.getElementById('loading-section');
    const resultsSection = document.getElementById('results-section');
    
    // Navigation
    const navHome = document.getElementById('nav-home');
    const navHow = document.getElementById('nav-how');
    const logoLink = document.getElementById('logo-link');
    const btnStart = document.getElementById('btn-start');
    const btnStartFromHow = document.getElementById('btn-start-from-how');
    const btnSearchAgain = document.getElementById('btn-search-again');
    
    // Upload Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const previewImage = document.getElementById('preview-image');
    
    // Results
    const resultsGrid = document.getElementById('results-grid');
    const resultsCount = document.getElementById('results-count');
    
    // Error
    const errorToast = document.getElementById('error-toast');
    const toastMsg = document.getElementById('toast-msg');

    // ─── Navigation Logic ─────────────────────────────────────────────────────
    function hideAllSections() {
        [landingSection, howSection, scannerSection, loadingSection, resultsSection].forEach(sec => {
            sec.classList.add('hidden');
        });
        [navHome, navHow].forEach(nav => nav.classList.remove('active'));
    }

    function goHome(e) {
        if(e) e.preventDefault();
        hideAllSections();
        landingSection.classList.remove('hidden');
        navHome.classList.add('active');
        // Clear previous input
        fileInput.value = '';
    }

    function goHow(e) {
        if(e) e.preventDefault();
        hideAllSections();
        howSection.classList.remove('hidden');
        navHow.classList.add('active');
    }

    function goScanner(e) {
        if(e) e.preventDefault();
        hideAllSections();
        scannerSection.classList.remove('hidden');
    }

    // Attach Nav Listeners
    navHome.addEventListener('click', goHome);
    logoLink.addEventListener('click', goHome);
    navHow.addEventListener('click', goHow);
    
    // CTA Buttons
    btnStart.addEventListener('click', goScanner);
    btnStartFromHow.addEventListener('click', goScanner);
    btnSearchAgain.addEventListener('click', goScanner);

    // ─── Upload Logic ─────────────────────────────────────────────────────────
    
    dropZone.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    // ─── Search Workflow ──────────────────────────────────────────────────────

    function showToast(message) {
        toastMsg.textContent = message;
        errorToast.classList.remove('hidden');
        setTimeout(() => {
            errorToast.classList.add('hidden');
        }, 5000);
    }

    function handleFile(file) {
        if (!file.type.match('image.*')) {
            showToast('Please upload an image file (JPG, PNG, WEBP)');
            return;
        }

        // Show preview in loading state
        const reader = new FileReader();
        reader.onload = (e) => {
            previewImage.src = e.target.result;
            
            // Switch to loading
            hideAllSections();
            loadingSection.classList.remove('hidden');
            
            // Trigger upload & search
            uploadAndSearch(file);
        };
        reader.readAsDataURL(file);
    }

    async function uploadAndSearch(file) {
        const formData = new FormData();
        formData.append('image', file);

        try {
            const response = await fetch('/api/search', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to search for items');
            }

            renderResults(data);

        } catch (error) {
            console.error(error);
            showToast(error.message);
            // Go back to scanner on error
            goScanner();
        }
    }

    function renderResults(data) {
        hideAllSections();
        resultsSection.classList.remove('hidden');
        
        resultsGrid.innerHTML = '';
        
        const allItems = [...(data.shoppingResults || []), ...(data.visualMatches || [])];
        const uniqueItems = Array.from(new Map(allItems.map(item => [item.link, item])).values());
        
        resultsCount.textContent = uniqueItems.length;

        if (uniqueItems.length === 0) {
            resultsGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">No similar fashion items found. Try another angle or clearer photo.</p>';
            return;
        }

        uniqueItems.forEach((item, index) => {
            const card = document.createElement('a');
            card.href = item.link;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            card.className = 'product-card';
            card.style.animationDelay = `${index * 0.05}s`;

            const imgUrl = item.thumbnail || 'https://via.placeholder.com/300x400?text=No+Image';
            
            let priceText = null;
            if (item.price) {
                if (typeof item.price === 'object') {
                    const val = item.price.value || item.price.extracted_value;
                    const curr = item.price.currency || '';
                    if (val) priceText = curr ? `${curr}${val}` : val;
                } else if (typeof item.price === 'string' || typeof item.price === 'number') {
                    priceText = item.price;
                }
            }

            const priceHtml = priceText 
                ? `<div class="price">${priceText}</div>` 
                : `<div class="price" style="font-size: 1rem; color: var(--text-muted)">View Site</div>`;

            // Using wrapper with scale-down to prevent blurry stretching
            card.innerHTML = `
                <div class="card-image-wrapper">
                    <img src="${imgUrl}" alt="${item.title}" class="card-image" loading="lazy" onerror="this.src='https://via.placeholder.com/300x400?text=Error'">
                </div>
                <div class="card-content">
                    <h3 class="card-title">${item.title}</h3>
                    <div class="card-footer">
                        ${priceHtml}
                        <div class="source">${item.source || 'Store'}</div>
                    </div>
                </div>
            `;

            resultsGrid.appendChild(card);
        });
    }
});
